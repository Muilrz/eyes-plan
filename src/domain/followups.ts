import { VISIT_IDS, type Data, type Visit } from './model';
import { addDays, addMonths } from '../services/timeEngine';

export const VISIT_LABELS = { day: '术后 1 天', week: '术后 1 周', month: '术后 1 个月', quarter: '术后 3 个月', half: '术后半年', year: '术后 1 年' };
export const VISIT_ITEMS = '视力、验光、眼压、裂隙灯检查';
export const EMPTY_VISIT: Visit = { appointment: null, completedOn: null, savedOn: null, result: '', instructions: '' };

export function followups(surgery: string, data: Pick<Data, 'visits'>) {
  const dates = [addDays(surgery, 1), addDays(surgery, 7), ...[1, 3, 6, 12].map((month) => addMonths(surgery, month))];
  return VISIT_IDS.map((id, index) => {
    const visit = data.visits[id] ?? EMPTY_VISIT;
    return { id, label: VISIT_LABELS[id], estimated: dates[index], date: visit.appointment ?? dates[index], visit };
  });
}

export function nextFollowup(surgery: string, data: Pick<Data, 'visits'>, today: string) {
  return followups(surgery, data).filter((item) => !item.visit.completedOn && item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

