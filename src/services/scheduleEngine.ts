import { SLOTS, taskKey, type Data, type DoseRecord, type Medication, type MedId, type Slot } from '../domain/model';
import { addDays, localDay, sessionAt } from './timeEngine';

export type Session = { day: string; slot: Slot };
export type Task = Session & { key: string; medication: Medication; record?: DoseRecord };
export type TaskStatus = 'done' | 'missed' | 'pending';

function sessionKey({ day, slot }: Session) {
  return day + '/' + SLOTS.indexOf(slot);
}

function latestApplicable<T extends Session>(entries: readonly T[], session: Session) {
  const target = sessionKey(session);
  let latest: T | undefined;
  let latestKey = '';
  for (const entry of entries) {
    const key = sessionKey(entry);
    if (key <= target && key >= latestKey) {
      latest = entry;
      latestKey = key;
    }
  }
  return latest;
}

export function currentPrescription(data: Data) {
  return data.revisions.at(-1)?.rx ?? data.base;
}

export function prescriptionAt(data: Data, day: string, slot: Slot) {
  return latestApplicable(data.revisions, { day, slot })?.rx ?? data.base;
}

export function stockAt(data: Data, medId: MedId, day: string, slot: Slot) {
  const event = latestApplicable(data.stock.filter((entry) => entry.medId === medId), { day, slot });
  return event?.empty ? event : undefined;
}

export function medicationWindow(data: Data, medication: Medication, day: string, slot: Slot) {
  const { start, end } = medication;
  const supplyStart = start.kind === 'stock' ? stockAt(data, start.after, day, slot)?.day : undefined;
  const firstDay = start.kind === 'course' ? prescriptionAt(data, day, slot).courseStart : start.kind === 'date' ? start.date : supplyStart;
  const finished = end.kind === 'stock' ? stockAt(data, medication.id, day, slot) : undefined;
  const stop = end.kind === 'date' && end.confirmed ? end.date : null;
  const active = Boolean(firstDay && firstDay <= day && !finished && (!stop || day < stop));
  return { firstDay, stop, finished, active };
}

export function tasksForDay(data: Data, day: string): Task[] {
  const recordedForDay = data.records.filter((record) => record.day === day);
  return SLOTS.flatMap((slot) => {
    const records = recordedForDay.filter((record) => record.slot === slot);
    const active = prescriptionAt(data, day, slot).meds.filter((med) =>
      med.slots.includes(slot) && medicationWindow(data, med, day, slot).active);
    const tasks = new Map<MedId, Task>(records.map((record) => [
      record.medId, { key: taskKey(day, slot, record.medId), day, slot, medication: record.medication, record },
    ]));
    for (const med of active) {
      if (tasks.has(med.id)) continue;
      const precededBy = med.replaces ?? (med.start.kind === 'stock' ? med.start.after : undefined);
      const predecessorDone = records.some((record) => record.medId === precededBy && record.status === 'done');
      if (predecessorDone && !active.some((item) => item.id === precededBy)) continue;
      tasks.set(med.id, { key: taskKey(day, slot, med.id), day, slot, medication: med });
    }
    return [...tasks.values()].sort((a, b) => a.medication.id - b.medication.id);
  });
}

export function activeSession(data: Data, now: number) {
  const day = localDay(now);
  const today = sessionAt(now, prescriptionAt(data, day, 'morning').times);
  if (today.day < day) return today;
  const revised = sessionAt(now, prescriptionAt(data, day, today.slot).times);
  return sessionKey(revised) < sessionKey(today) ? today : revised;
}

export function taskStatus(data: Data, task: Task, now: number): TaskStatus {
  if (task.record) return task.record.status;
  const lastSlot = SLOTS.at(-1)!;
  const next = SLOTS[SLOTS.indexOf(task.slot) + 1] ?? 'morning';
  const endDay = task.slot === lastSlot ? addDays(task.day, 1) : task.day;
  const end = new Date(endDay + 'T' + prescriptionAt(data, task.day, task.slot).times[next]).getTime();
  return now >= end ? 'missed' : 'pending';
}

export function changePoints(data: Data, day: string, slot: Slot) {
  const rx = prescriptionAt(data, day, slot);
  const events = new Map<string, { starts: Medication[]; ends: Medication[] }>();
  for (const med of rx.meds) {
    const dates = [
      { date: med.start.kind === 'date' ? med.start.date : null, type: 'starts' as const },
      { date: med.end.kind === 'date' && med.end.confirmed ? med.end.date : null, type: 'ends' as const },
    ];
    for (const { date, type } of dates) {
      if (!date) continue;
      const point = events.get(date) ?? { starts: [], ends: [] };
      point[type].push(med);
      events.set(date, point);
    }
  }
  return [...events].sort(([first], [second]) => first.localeCompare(second))
    .map(([date, changes]) => ({ date, ...changes }));
}

export function phaseAt(data: Data, day: string, slot: Slot) {
  const { courseStart } = prescriptionAt(data, day, slot);
  if (day < courseStart) return 0;
  return 1 + changePoints(data, day, slot).filter(({ date }) => date > courseStart && date <= day).length;
}

export function doneRecords(data: Data) {
  return data.records.filter((record) => record.status === 'done');
}

