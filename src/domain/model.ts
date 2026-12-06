import { z } from 'zod';
import { isDay } from '../services/timeEngine';

export const SLOTS = ['morning', 'noon', 'evening', 'bedtime'] as const;
export const SLOT_LABELS = { morning: '早上', noon: '中午', evening: '晚上', bedtime: '睡前' };
export const MED_IDS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const VISIT_IDS = ['day', 'week', 'month', 'quarter', 'half', 'year'] as const;

const day = z.string().refine(isDay, '日期无效');
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const instant = z.number().int().nonnegative().max(8.64e15);
const slot = z.enum(SLOTS);
const medId = z.literal(MED_IDS);
const id = z.string().min(1).max(100);

export const startSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('course') }),
  z.object({ kind: z.literal('date'), date: day.nullable() }),
  z.object({ kind: z.literal('stock'), after: medId }),
]);

export const endSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('stock') }),
  z.object({ kind: z.literal('date'), date: day.nullable(), confirmed: z.boolean() }),
]);

export const medicationSchema = z.object({
  id: medId, name: z.string().trim().min(1).max(100),
  slots: z.array(slot).min(1).max(4).refine((value) => new Set(value).size === value.length),
  start: startSchema, end: endSchema, replaces: medId.optional(),
  shake: z.boolean(), note: z.string().max(500), dose: z.string().max(100),
  eye: z.enum(['', 'left', 'right', 'both']),
}).refine((med) => (med.start.kind !== 'stock' || med.start.after !== med.id) && med.replaces !== med.id);

export const prescriptionSchema = z.object({
  surgery: day, courseStart: day,
  interval: z.number().int().min(5).max(1440),
  times: z.object({ morning: clock, noon: clock, evening: clock, bedtime: clock }),
  meds: z.array(medicationSchema).length(8).refine((meds) => new Set(meds.map((m) => m.id)).size === 8),
}).superRefine((rx, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (rx.courseStart < rx.surgery) issue('开始用药日期必须在手术当天或之后。');
  if (SLOTS.some((key, index) => index > 0 && rx.times[key] <= rx.times[SLOTS[index - 1]])) {
    issue('四个计划时段需按早上、中午、晚上、睡前依次设置。');
  }
  for (const med of rx.meds) {
    const start = med.start.kind === 'course' ? rx.courseStart : med.start.kind === 'date' ? med.start.date : null;
    if (med.end.kind === 'date' && med.end.confirmed && !med.end.date) issue(med.name + '缺少已确认的停药日。');
    if (start && med.end.kind === 'date' && med.end.confirmed && med.end.date && med.end.date <= start) {
      issue(med.name + '的停药日期必须晚于开始日期。');
    }
  }
});

const revisionSchema = z.object({
  id, day, slot, createdAt: instant, rx: prescriptionSchema, note: z.string().max(1000),
});
const stockSchema = z.object({
  id, day, slot, createdAt: instant, medId, empty: z.boolean(), name: z.string().max(100),
});
const recordBase = z.object({
  id, day, slot, medId, createdAt: instant, medication: medicationSchema,
});
export const recordSchema = z.discriminatedUnion('status', [
  recordBase.extend({
    status: z.literal('done'), at: instant, localDay: day,
    localTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/),
    offset: z.number().int().min(-1440).max(1440), method: z.enum(['live', 'backfill']),
  }),
  recordBase.extend({ status: z.literal('missed') }),
]);

const visitSchema = z.object({
  appointment: day.nullable(),
  completedOn: day.nullable(), savedOn: day.nullable(),
  result: z.string().max(3000), instructions: z.string().max(3000),
});
const photo = z.string().max(500_000).regex(/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/);

export function taskKey(dayValue: string, slotValue: string, medIdValue: number) {
  return dayValue + '/' + slotValue + '/' + medIdValue;
}

export const dataSchema = z.object({
  version: z.literal(1),
  base: prescriptionSchema,
  revisions: z.array(revisionSchema),
  stock: z.array(stockSchema),
  records: z.array(recordSchema),
  visits: z.partialRecord(z.enum(VISIT_IDS), visitSchema),
  photos: z.partialRecord(z.enum(['1', '2', '3', '4', '5', '6', '7', '8']), photo),
  prefs: z.object({ theme: z.enum(['system', 'light', 'dark']), font: z.enum(['normal', 'large', 'extra']) }),
}).superRefine((data, ctx) => {
  const ids = [...data.records, ...data.stock, ...data.revisions].map((entry) => entry.id);
  if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: '备份内存在重复记录编号。' });
  const keys = data.records.map((r) => taskKey(r.day, r.slot, r.medId));
  if (new Set(keys).size !== keys.length || data.records.some((r) => r.medId !== r.medication.id)) {
    ctx.addIssue({ code: 'custom', message: '备份内存在重复或无效的用药任务。' });
  }
});

export type Slot = typeof SLOTS[number];
export type MedId = typeof MED_IDS[number];
export type VisitId = typeof VISIT_IDS[number];
export type Medication = z.infer<typeof medicationSchema>;
export type Prescription = z.infer<typeof prescriptionSchema>;
export type Data = z.infer<typeof dataSchema>;
export type Visit = z.infer<typeof visitSchema>;
export type DoseRecord = z.infer<typeof recordSchema>;
export type DoneRecord = Extract<DoseRecord, { status: 'done' }>;
export const EYE_LABELS = { '': '', left: '左眼', right: '右眼', both: '双眼' };

