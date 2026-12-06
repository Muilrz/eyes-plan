import { taskKey, type Data, type DoseRecord, type MedId, type Prescription, type Slot, type Visit, type VisitId } from '../domain/model';
import { activeSession, doneRecords, prescriptionAt, stockAt, tasksForDay, taskStatus } from './scheduleEngine';
import { allowedRecordDay, availability, localClock, localDay } from './timeEngine';

type Target = { day: string; slot: Slot; medId: MedId };
type Entry = { kind: 'live' } | { kind: 'backfill'; at: number; correctId?: string } | { kind: 'missed' };

export function recordDose(data: Data, target: Target, entry: Entry, now = Date.now()): Data {
  const key = taskKey(target.day, target.slot, target.medId);
  const task = tasksForDay(data, target.day).find((item) => item.key === key);
  if (!task) throw new Error('这个用药任务已变更，请重新选择。');
  const updating = entry.kind === 'backfill' && entry.correctId;
  if (updating && updating !== task.record?.id) throw new Error('这条记录已变更，请重新打开后更正。');
  if (task.record && !updating && (task.record.status !== 'missed' || entry.kind !== 'backfill')) {
    throw new Error('这个时段的药物已经记录。请先撤销原记录。');
  }
  const base = { day: target.day, slot: target.slot, medId: target.medId, id: crypto.randomUUID(), medication: task.medication, createdAt: now };
  let record: DoseRecord;
  if (entry.kind === 'missed') {
    if (target.day > localDay(now)) throw new Error('未来日期不能标记为漏滴。');
    record = { ...base, status: 'missed' };
  } else {
    const at = entry.kind === 'live' ? now : entry.at;
    const morning = prescriptionAt(data, target.day, target.slot).times.morning;
    if (!Number.isFinite(at) || at < 0 || at > now || !allowedRecordDay(target.day, target.slot, at, morning)) {
      throw new Error('请填写对应时段的真实用药日期和时间，时间不能晚于现在。');
    }
    if (entry.kind === 'live') {
      if (taskStatus(data, task, now) === 'missed') throw new Error('这个时段已结束。请到历史记录补录实际用药时间。');
      const current = activeSession(data, now);
      const interval = prescriptionAt(data, current.day, current.slot).interval;
      const state = availability(doneRecords(data), target.medId, interval, now);
      if (state.clockMismatch) throw new Error('有记录晚于设备当前时间。请检查系统时间，或在历史记录中更正。');
      if (!state.ready) throw new Error('尚未达到用药间隔。');
    }
    record = {
      ...base, status: 'done', at, localDay: localDay(at), localTime: localClock(at, true),
      offset: new Date(at).getTimezoneOffset(), method: entry.kind,
    };
  }
  return { ...data, records: [...data.records.filter((item) => item.id !== task.record?.id), record] };
}

export function removeRecord(data: Data, id: string): Data {
  return { ...data, records: data.records.filter((record) => record.id !== id) };
}

export function updateStock(data: Data, medId: MedId, empty: boolean, now = Date.now()): Data {
  const effective = activeSession(data, now);
  const med = prescriptionAt(data, effective.day, effective.slot).meds.find((item) => item.id === medId);
  if (!med || med.end.kind !== 'stock') throw new Error('该药品的停药规则由医嘱日期决定。');
  if (Boolean(stockAt(data, medId, effective.day, effective.slot)) === empty) return data;
  return { ...data, stock: [...data.stock, {
    ...effective, id: crypto.randomUUID(), medId, empty, name: med.name, createdAt: now,
  }] };
}

export function updatePrescription(data: Data, rx: Prescription, note: string, now = Date.now()): Data {
  const effective = activeSession(data, now);
  return { ...data, revisions: [...data.revisions, { ...effective, id: crypto.randomUUID(), rx, note, createdAt: now }] };
}

export function updateVisit(data: Data, id: VisitId, visit: Visit, now = Date.now()): Data {
  return { ...data, visits: { ...data.visits, [id]: { ...visit, savedOn: localDay(now) } } };
}

