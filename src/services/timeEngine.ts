import type { DoneRecord, Prescription, Slot } from '../domain/model';

const DAY_MS = 86_400_000;
const pad = (number: number) => String(number).padStart(2, '0');

export function localDay(at: number | Date = Date.now()): string {
  const date = new Date(at);
  return [String(date.getFullYear()).padStart(4, '0'), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function localClock(at: number | Date, seconds = false): string {
  const date = new Date(at);
  return [pad(date.getHours()), pad(date.getMinutes()), ...(seconds ? [pad(date.getSeconds())] : [])].join(':');
}

export function isDay(day: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day)) return false;
  const at = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === day;
}

function utcDay(day: string) {
  return Date.parse(day + 'T00:00:00Z');
}

export function addDays(day: string, days: number) {
  return new Date(utcDay(day) + days * DAY_MS).toISOString().slice(0, 10);
}

export function dayDifference(start: string, end: string) {
  return (utcDay(end) - utcDay(start)) / DAY_MS;
}

export function addMonths(day: string, months: number) {
  const date = new Date(utcDay(day));
  const originalDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(originalDay, last.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export function shortDay(day: string) {
  return day ? Number(day.slice(5, 7)) + '月' + Number(day.slice(8, 10)) + '日' : '日期待确认';
}

export function parseLocalInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return NaN;
  const at = new Date(value).getTime();
  if (!Number.isFinite(at)) return NaN;
  const roundTrip = localDay(at) + 'T' + localClock(at, value.length > 16);
  return roundTrip === value ? at : NaN;
}

export function sessionAt(now: number, times: Prescription['times']): { day: string; slot: Slot } {
  const day = localDay(now);
  const clock = localClock(now);
  if (clock < times.morning) return { day: addDays(day, -1), slot: 'bedtime' };
  if (clock < times.noon) return { day, slot: 'morning' };
  if (clock < times.evening) return { day, slot: 'noon' };
  if (clock < times.bedtime) return { day, slot: 'evening' };
  return { day, slot: 'bedtime' };
}

export function allowedRecordDay(day: string, slot: Slot, at: number, morning: string) {
  const actualDay = localDay(at);
  return day === actualDay || (slot === 'bedtime' && actualDay === addDays(day, 1) && localClock(at) < morning);
}

export function availability(records: readonly DoneRecord[], medId: number, interval: number, now: number) {
  const intervalMs = interval * 60_000;
  const clockMismatch = records.some((record) => record.at > now);
  const latestDifferent = records.reduce((latest, record) => record.medId !== medId ? Math.max(latest, record.at) : latest, -Infinity);
  const nextAvailableAt = Number.isFinite(latestDifferent) ? latestDifferent + intervalMs : null;
  return { nextAvailableAt, clockMismatch, ready: !clockMismatch && (nextAvailableAt === null || now >= nextAvailableAt) };
}

export function earliestLabel(at: number, now: number) {
  const rounded = Math.ceil(at / 60_000) * 60_000;
  if (at <= now && now < rounded) return '现在';
  const time = localClock(rounded);
  return localDay(rounded) === localDay(now) ? time : shortDay(localDay(rounded)) + ' ' + time;
}

