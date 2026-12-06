import { ArrowDownUp, CalendarDays, ChevronRight, CircleCheck, Link2 } from 'lucide-react';
import { useState } from 'react';
import { CheckTag, SectionHead, type RunAction } from '../../components/ui';
import { VisitEditor } from '../../components/VisitEditor';
import { followups, VISIT_ITEMS } from '../../domain/followups';
import { type Data, type VisitId } from '../../domain/model';
import { activeSession, changePoints, medicationWindow, prescriptionAt } from '../../services/scheduleEngine';
import { addDays, dayDifference, localDay, shortDay } from '../../services/timeEngine';

function Gantt({ data, today, now }: { data: Data; today: string; now: number }) {
  const { slot } = activeSession(data, now);
  const rx = prescriptionAt(data, today, slot);
  const rows = rx.meds.map((med) => ({ med, ...medicationWindow(data, med, today, slot) }));
  const dateValues = rows.flatMap(({ med, firstDay, finished }) => [
    firstDay, med.end.kind === 'date' ? med.end.date : undefined, finished?.day,
  ]).filter((date): date is string => Boolean(date));
  const first = [rx.courseStart, today, ...dateValues].sort()[0];
  const last = [addDays(rx.courseStart, 28), today, ...dateValues].sort().at(-1)!;
  const span = Math.max(1, dayDifference(first, last));
  const position = (day: string) => Math.max(0, Math.min(100, 100 * dayDifference(first, day) / span));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((fraction) => addDays(first, Math.round(fraction * span)));

  return <section className="panel gantt">
    <SectionHead title="用药甘特图" />
    <div className="chart-legend"><span><i className="legend-solid" />固定疗程</span><span><i className="legend-dashed" />条件或待确认</span><span><i className="legend-today" />今天</span></div>
    <div className="axis" aria-hidden="true">{ticks.map((date) => <span key={date}>{shortDay(date)}</span>)}</div>
    <div className="gantt-rows">
      {rows.map(({ med, firstDay, stop, finished, active }) => {
        const conditional = med.start.kind === 'stock' && !firstDay;
        const pending = med.end.kind === 'date' && !med.end.confirmed;
        const from = firstDay ? position(firstDay) : 0;
        const endDay = finished?.day ?? stop;
        const width = Math.max(0, (endDay ? position(endDay) : 100) - from);
        const status = active ? '使用中' : finished || (stop && stop <= today) ? '已停用' : '待启用';
        const relation = med.start.kind === 'stock' ? med.start.after : med.replaces;
        return <div key={med.id} className="gantt-row">
          <div className="gantt-title"><span className="number-chip">{med.id}</span><strong>{med.name}</strong>
            <CheckTag tone={active ? 'ok' : 'quiet'}>{status}</CheckTag></div>
          <svg className="gantt-track" viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true">
            <line className="track-bg" x1="0" x2="1000" y1="10" y2="10" />
            {firstDay && <line className={stop ? 'chart-solid' : 'chart-dashed'} x1={from * 10} x2={(from + width) * 10} y1="10" y2="10" />}
            {conditional && <line className="chart-unknown" x1="10" x2="990" y1="10" y2="10" />}
            {pending && med.end.kind === 'date' && med.end.date && <line className="chart-pending" x1={position(med.end.date) * 10} x2={position(med.end.date) * 10} y1="2" y2="18" />}
            <line className="chart-today" x1={position(today) * 10} x2={position(today) * 10} y1="0" y2="20" />
          </svg>
          <div className="chart-caption">
            {relation && <span><Link2 size={14} />{relation} 号{med.start.kind === 'stock' ? '用完后切换' : '停用后切换'}</span>}
            {firstDay && <span>{shortDay(firstDay)}开始</span>}
            {!firstDay && !conditional && <span>开始日期待确认</span>}
            {stop && <span>{shortDay(stop)}停用</span>}
            {med.end.kind === 'stock' && <span>{finished ? shortDay(finished.day) + '用完' : '用完停用'}</span>}
            {pending && med.end.kind === 'date' && <span className="pending-text">
              {med.end.date ? shortDay(med.end.date) + '预计停药 · 待医生确认' : '停药日期待医生确认'}</span>}
          </div>
        </div>;
      })}
    </div>
  </section>;
}

export default function Schedule({ data, now, run }: { data: Data; now: number; run: RunAction }) {
  const today = localDay(now);
  const { slot } = activeSession(data, now);
  const rx = prescriptionAt(data, today, slot);
  const visits = followups(rx.surgery, data);
  const [edit, setEdit] = useState<VisitId>();
  const selected = visits.find((item) => item.id === edit);
  return <>
    <header className="page-heading">
      <span className="heading-icon"><CalendarDays size={24} /></span>
      <div><h1>疗程计划</h1><p>停换药日期、当前用药和复查安排</p></div>
    </header>
    <div className="plan-grid">
      <Gantt data={data} today={today} now={now} />
      <div className="plan-aside">
        <section className="panel change-list" id="changes">
          <SectionHead title="停换药节点" />
          {changePoints(data, today, slot).map((item) => <div className="event-row" key={item.date}>
            <span className="heading-icon"><ArrowDownUp size={18} /></span>
            <div><h3>{shortDay(item.date)}</h3>
              {item.ends.length > 0 && <p>停用 {item.ends.map((med) => med.id).join('、')} 号</p>}
              {item.starts.length > 0 && <p>启用 {item.starts.map((med) => med.id).join('、')} 号</p>}
            </div>
          </div>)}
          <p className="muted small">已确认的停药日当天起停用。用完后切换的药品可在设置中登记。</p>
        </section>
        <section className="panel followup-panel" id="followup">
          <SectionHead title="复查时间线" />
          <p className="muted small">检查项目包括{VISIT_ITEMS}。</p>
          <ol className="timeline">
            {visits.map((item) => <li key={item.id}>
              <button className="visit-row" onClick={() => setEdit(item.id)}>
                <span className={'timeline-dot ' + (item.visit.completedOn ? 'complete' : '')}>{item.visit.completedOn && <CircleCheck size={15} />}</span>
                <span className="grow"><strong>{item.label}</strong><small>{item.date}</small></span>
                <CheckTag tone={item.visit.completedOn ? 'ok' : 'quiet'}>
                  {item.visit.completedOn ? '已复查' : item.visit.appointment ? '已预约' : '预计 · 待确认'}
                </CheckTag><ChevronRight size={17} />
              </button>
            </li>)}
          </ol>
        </section>
      </div>
    </div>
    {selected && <VisitEditor {...selected} run={run} onClose={() => setEdit(undefined)} />}
  </>;
}

