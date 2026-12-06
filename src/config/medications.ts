import { SLOTS, type Data, type Medication, type Prescription } from '../domain/model';

const drops = [...SLOTS];
const gel = ['bedtime'] as Medication['slots'];
const course = { kind: 'course' } as const;
const untilEmpty = { kind: 'stock' } as const;
const startOn = (date: string) => ({ kind: 'date', date } as const);
const stopOn = (date: string, confirmed = true) => ({ kind: 'date', date, confirmed } as const);

const medications: Medication[] = [
  { id: 1, name: '氯替泼诺混悬滴眼液', slots: drops, start: course, end: stopOn('2026-12-20'), shake: true, note: '', dose: '', eye: '' },
  { id: 2, name: '左氧氟沙星滴眼液', slots: drops, start: course, end: stopOn('2026-12-13'), shake: false, note: '', dose: '', eye: '' },
  { id: 3, name: '0.3%玻璃酸钠滴眼液（润丽）', slots: drops, start: course, end: untilEmpty, shake: false, note: '', dose: '', eye: '' },
  { id: 4, name: '地夸磷索钠滴眼液', slots: drops, start: course, end: untilEmpty, shake: false, note: '', dose: '', eye: '' },
  { id: 5, name: '加替沙星眼用凝胶', slots: gel, start: course, end: stopOn('2026-12-13'), shake: false, note: '', dose: '', eye: '' },
  { id: 6, name: '玻璃酸钠滴眼液', slots: drops, start: { kind: 'stock', after: 3 }, end: untilEmpty, replaces: 3, shake: false, note: '', dose: '', eye: '' },
  { id: 7, name: '卡波姆眼用凝胶0.2%', slots: gel, start: startOn('2026-12-13'), end: stopOn('2026-12-20'), shake: false, note: '', dose: '', eye: '' },
  { id: 8, name: '0.1%氟米龙滴眼液', slots: drops, start: startOn('2026-12-20'), end: stopOn('2027-01-03', false), replaces: 1, shake: true, note: '', dose: '', eye: '' },
];

export const initialPrescription: Prescription = {
  surgery: '2026-12-05', courseStart: '2026-12-06', interval: 10,
  times: { morning: '08:00', noon: '12:00', evening: '18:00', bedtime: '22:00' },
  meds: medications,
};

export function newData(): Data {
  return {
    version: 1, base: structuredClone(initialPrescription), revisions: [], stock: [], records: [],
    visits: {}, photos: {}, prefs: { theme: 'system', font: 'normal' },
  };
}

