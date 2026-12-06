import { describe, expect, it } from 'vitest';
import { newData } from '../../src/config/medications';
import { followups, nextFollowup } from '../../src/domain/followups';
import type { Data, Slot } from '../../src/domain/model';
import { recordDose, removeRecord, updatePrescription, updateStock, updateVisit } from '../../src/services/records';
import { activeSession, doneRecords, phaseAt, tasksForDay, taskStatus } from '../../src/services/scheduleEngine';
import { exportBackup, parseBackup, readData, writeData } from '../../src/services/storageService';
import { availability, dayDifference, earliestLabel, localDay, parseLocalInput } from '../../src/services/timeEngine';

const at = (local: string) => new Date(local).getTime();
const ids = (data: Data, day: string, slot: Slot) =>
  tasksForDay(data, day).filter((task) => task.slot === slot).map((task) => task.medication.id);
const morning = { day: '2026-12-07', slot: 'morning' } as const;

describe('医嘱和疗程', () => {
  it.each([
    ['2026-12-05', 0, [], [], 0],
    ['2026-12-06', 17, [1, 2, 3, 4], [1, 2, 3, 4, 5], 1],
    ['2026-12-12', 17, [1, 2, 3, 4], [1, 2, 3, 4, 5], 1],
    ['2026-12-13', 13, [1, 3, 4], [1, 3, 4, 7], 2],
    ['2026-12-19', 13, [1, 3, 4], [1, 3, 4, 7], 2],
    ['2026-12-20', 12, [3, 4, 8], [3, 4, 8], 3],
    ['2027-01-02', 12, [3, 4, 8], [3, 4, 8], 3],
    ['2027-01-03', 12, [3, 4, 8], [3, 4, 8], 3],
  ])('%s 生成正确的用药和阶段', (day, total, early, late, phase) => {
    const data = newData();
    expect(tasksForDay(data, day)).toHaveLength(total);
    expect(ids(data, day, 'morning')).toEqual(early);
    expect(ids(data, day, 'bedtime')).toEqual(late);
    expect(phaseAt(data, day, 'morning')).toBe(phase);
  });

  it('8 号药只在确认的停药日停止', () => {
    const data = newData();
    const rx = structuredClone(data.base);
    rx.meds[7].end = { kind: 'date', date: '2027-01-05', confirmed: true };
    const next = updatePrescription(data, rx, '医生确认', at('2026-12-22T08:00:00'));
    expect(ids(next, '2027-01-04', 'bedtime')).toEqual([3, 4, 8]);
    expect(ids(next, '2027-01-05', 'morning')).toEqual([3, 4]);
    expect(phaseAt(next, '2027-01-05', 'morning')).toBe(4);
  });

  it('3 号用完启用 6 号，已经滴完的时段只保留原记录', () => {
    const data = recordDose(newData(), { ...morning, medId: 3 }, { kind: 'live' }, at('2026-12-07T08:09:00'));
    const next = updateStock(data, 3, true, at('2026-12-07T08:10:00'));
    expect(ids(next, morning.day, 'morning')).toEqual([1, 2, 3, 4]);
    expect(ids(next, morning.day, 'noon')).toEqual([1, 2, 4, 6]);
    expect(ids(next, '2026-12-06', 'morning')).toEqual([1, 2, 3, 4]);
    const current = doneRecords(next)[0];
    const edited = recordDose(next, { ...morning, medId: 3 }, {
      kind: 'backfill', at: at('2026-12-07T08:08:00'), correctId: current.id,
    }, at('2026-12-08T10:00:00'));
    expect(doneRecords(edited)[0].localTime).toBe('08:08:00');
    expect(ids(edited, morning.day, 'morning')).toEqual([1, 2, 3, 4]);
  });

  it('4 号和 6 号用完后停用，撤回用完状态后仅更新相应时段', () => {
    let data = updateStock(newData(), 3, true, at('2026-12-07T08:10:00'));
    data = updateStock(data, 4, true, at('2026-12-07T12:00:00'));
    data = updateStock(data, 6, true, at('2026-12-07T12:01:00'));
    expect(ids(data, morning.day, 'morning')).toEqual([1, 2, 4, 6]);
    expect(ids(data, morning.day, 'noon')).toEqual([1, 2]);
    data = updateStock(data, 6, false, at('2026-12-07T18:01:00'));
    expect(ids(data, morning.day, 'noon')).toEqual([1, 2]);
    expect(ids(data, morning.day, 'evening')).toEqual([1, 2, 6]);
  });

  it('版本更新保留同日早些时段和已执行任务的药名及时间', () => {
    const data = recordDose(newData(), { ...morning, medId: 1 }, { kind: 'live' }, at('2026-12-07T08:00:00'));
    const rx = structuredClone(data.base);
    rx.meds[0].name = '调整后的药品名称';
    rx.meds[0].slots = ['bedtime'];
    rx.times.noon = '13:00';
    const next = updatePrescription(data, rx, '复查调整', at('2026-12-07T12:00:00'));
    const original = tasksForDay(next, morning.day).find((task) => task.slot === 'morning' && task.medication.id === 1);
    const bedtime = tasksForDay(next, morning.day).find((task) => task.slot === 'bedtime' && task.medication.id === 1);
    expect(original?.medication.name).toBe(data.base.meds[0].name);
    expect(original?.record).toEqual(data.records[0]);
    expect(bedtime?.medication.name).toBe(rx.meds[0].name);
    expect(ids(next, morning.day, 'noon')).toEqual([2, 3, 4]);
    const earlyUnrecorded = tasksForDay(next, morning.day).find((task) => task.slot === 'morning' && task.medication.id === 2)!;
    expect(taskStatus(next, earlyUnrecorded, at('2026-12-07T12:15:00'))).toBe('missed');
    expect(ids(next, '2026-12-06', 'noon')).toEqual([1, 2, 3, 4]);
  });

  it('手术或开始日期改变时，固定医嘱日期不自动推算', () => {
    const data = newData();
    const rx = { ...data.base, courseStart: '2026-12-09' };
    const update = updatePrescription(data, rx, '', at('2026-12-05T14:00:00'));
    expect(tasksForDay(update, '2026-12-08')).toHaveLength(0);
    expect(ids(update, '2026-12-13', 'bedtime')).toEqual([1, 3, 4, 7]);
  });
});

describe('实际时间和打卡', () => {
  it('按每次新记录重算，可选择任意药物，撤销后恢复上一间隔', () => {
    let data = recordDose(newData(), { ...morning, medId: 1 }, { kind: 'live' }, at('2026-12-07T08:00:00'));
    expect(availability(doneRecords(data), 2, 10, at('2026-12-07T08:09:59')).nextAvailableAt).toBe(at('2026-12-07T08:10:00'));
    expect(() => recordDose(data, { ...morning, medId: 4 }, { kind: 'live' }, at('2026-12-07T08:09:59'))).toThrow('尚未达到');
    data = recordDose(data, { ...morning, medId: 2 }, { kind: 'live' }, at('2026-12-07T08:13:35'));
    expect(availability(doneRecords(data), 3, 10, at('2026-12-07T08:23:34')).ready).toBe(false);
    expect(availability(doneRecords(data), 3, 10, at('2026-12-07T08:23:35')).ready).toBe(true);
    expect(earliestLabel(at('2026-12-07T08:23:35'), at('2026-12-07T08:13:35'))).toBe('08:24');
    expect(earliestLabel(at('2026-12-07T08:23:35'), at('2026-12-07T08:23:40'))).toBe('现在');
    expect(() => recordDose(data, { ...morning, medId: 2 }, { kind: 'live' }, at('2026-12-07T08:30:00'))).toThrow('已经记录');
    const undone = removeRecord(data, data.records[1].id);
    expect(availability(doneRecords(undone), 4, 10, at('2026-12-07T08:23:35')).nextAvailableAt).toBe(at('2026-12-07T08:10:00'));
  });

  it('跨午夜保留原睡前任务日期，间隔跨日计算到实际次日', () => {
    const late = { day: '2026-12-12', slot: 'bedtime' } as const;
    const now = at('2026-12-13T00:09:12');
    let data = recordDose(newData(), { ...late, medId: 5 }, { kind: 'live' }, at('2026-12-12T23:59:26'));
    expect(activeSession(data, now)).toEqual(late);
    expect(availability(doneRecords(data), 1, 10, now).ready).toBe(false);
    expect(earliestLabel(at('2026-12-13T00:09:26'), at('2026-12-12T23:59:26'))).toBe('12月13日 00:10');
    data = recordDose(data, { ...late, medId: 1 }, { kind: 'live' }, at('2026-12-13T00:10:00'));
    expect(doneRecords(data).at(-1)).toMatchObject({ day: late.day, localDay: '2026-12-13' });
    expect(activeSession(data, at('2026-12-13T08:00:00'))).toEqual({ day: '2026-12-13', slot: 'morning' });
  });

  it('过时段标记漏滴，拒绝现场打卡，允许保存真实补录', () => {
    const now = at('2026-12-07T12:10:00');
    const data = newData();
    const earlyTask = tasksForDay(data, morning.day)[0];
    expect(taskStatus(data, earlyTask, now)).toBe('missed');
    expect(() => recordDose(data, { ...morning, medId: 1 }, { kind: 'live' }, now)).toThrow('时段已结束');
    const missed = recordDose(data, { ...morning, medId: 1 }, { kind: 'missed' }, now);
    const added = recordDose(missed, { ...morning, medId: 1 }, { kind: 'backfill', at: at('2026-12-07T08:12:04') }, now);
    expect(doneRecords(added)[0]).toMatchObject({ method: 'backfill', localTime: '08:12:04' });
    expect(added.records).toHaveLength(1);
  });

  it('拒绝无效时间，设备时间回拨时暂停现场记录', () => {
    const data = recordDose(newData(), { ...morning, medId: 1 }, { kind: 'live' }, at('2026-12-07T09:00:00'));
    expect(parseLocalInput('2026-02-30T08:00')).toBeNaN();
    const now = at('2026-12-07T08:50:00');
    expect(availability(doneRecords(data), 2, 10, now).clockMismatch).toBe(true);
    expect(() => recordDose(data, { ...morning, medId: 2 }, { kind: 'live' }, now)).toThrow('系统时间');
    expect(() => recordDose(data, { ...morning, medId: 2 }, { kind: 'backfill', at: at('2026-12-08T08:30:00') }, now)).toThrow('不能晚于现在');
    expect(dayDifference('2026-12-05', '2027-01-05')).toBe(31);
    expect(localDay(now)).toBe(morning.day);
  });
});

describe('本地备份与复查', () => {
  it('写入后可重建状态，存储失败明确报错，导入拒绝损坏或重复数据', () => {
    const memory = new Map<string, string>();
    const data = recordDose(newData(), { ...morning, medId: 1 }, { kind: 'live' }, at('2026-12-07T08:00:00'));
    writeData({ setItem: (key, value) => { memory.set(key, value); } }, data);
    const restored = readData({ getItem: (key) => memory.get(key) ?? null });
    expect(restored).toEqual(data);
    expect(parseBackup(exportBackup(data))).toEqual(data);
    expect(() => parseBackup(exportBackup({ ...data, records: [...data.records, ...data.records] }))).toThrow('无效');
    expect(() => parseBackup('{"version":99}')).toThrow('无效');
    expect(() => writeData({ setItem: () => { throw new Error('quota'); } }, data)).toThrow('无法保存');
  });

  it('准确生成预计日期并优先使用预约日期', () => {
    const data = newData();
    expect(followups(data.base.surgery, data).map((item) => item.estimated)).toEqual([
      '2026-12-06', '2026-12-12', '2027-01-05', '2027-03-05', '2027-06-05', '2027-12-05',
    ]);
    const updated = updateVisit(data, 'week', {
      appointment: '2026-12-14', completedOn: null, savedOn: null, result: '', instructions: '',
    }, at('2026-12-07T08:00:00'));
    expect(nextFollowup(data.base.surgery, updated, morning.day)?.date).toBe('2026-12-14');
  });
});

