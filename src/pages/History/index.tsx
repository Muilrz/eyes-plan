import { CalendarDays, ChevronLeft, ChevronRight, History as HistoryIcon } from 'lucide-react';
import { useState } from 'react';
import { Backfill } from '../../components/Backfill';
import { CheckTag, Modal, SectionHead, type RunAction } from '../../components/ui';
import { VisitEditor } from '../../components/VisitEditor';
import { followups, VISIT_LABELS } from '../../domain/followups';
import { SLOTS, SLOT_LABELS, type Data, type VisitId } from '../../domain/model';
import { recordDose, removeRecord } from '../../services/records';
import { currentPrescription, tasksForDay, taskStatus, type Task } from '../../services/scheduleEngine';
import { addDays, addMonths, dayDifference, localDay, shortDay } from '../../services/timeEngine';
import { useEyeCare } from '../../stores/useEyeCare';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

export default function History({ data, now, run }: { data: Data; now: number; run: RunAction }) {
  const today = localDay(now);
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 8) + '01');
  const [backfill, setBackfill] = useState<Task>();
  const [undo, setUndo] = useState<Task>();
  const [editVisit, setEditVisit] = useState<VisitId>();
  const commit = useEyeCare((state) => state.commit);
  const tasks = tasksForDay(data, selected);
  const done = tasks.filter((task) => task.record?.status === 'done').length;
  const visits = followups(currentPrescription(data).surgery, data);
  const selectedVisit = visits.find((item) => item.id === editVisit);
  const padding = (new Date(month + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const days = dayDifference(month, addMonths(month, 1));
  const stock = data.stock.filter((item) => item.day === selected);
  const revisions = data.revisions.filter((item) => item.day === selected);
  const visitEntries = visits.filter(({ visit }) => visit.completedOn === selected || visit.savedOn === selected || visit.appointment === selected);

  return <>
    <header className="page-heading"><span className="heading-icon"><HistoryIcon size={24} /></span>
      <div><h1>历史记录</h1><p>按日期查看用药、停换药与复查</p></div>
    </header>
    <div className="history-grid">
      <section className="panel calendar" aria-label="用药日历">
        <div className="calendar-toolbar">
          <button className="icon-button" aria-label="上个月" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={23} /></button>
          <h2>{month.slice(0, 4)}年{Number(month.slice(5, 7))}月</h2>
          <button className="icon-button" aria-label="下个月" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={23} /></button>
        </div>
        <div className="calendar-grid">
          {WEEKDAYS.map((day) => <span className="weekday" key={day}>{day}</span>)}
          {Array.from({ length: padding }, (_, index) => <span key={'empty-' + index} />)}
          {Array.from({ length: days }, (_, index) => {
            const day = addDays(month, index);
            const entries = day <= today ? tasksForDay(data, day) : [];
            const checked = entries.filter((task) => task.record?.status === 'done').length;
            const rate = entries.length ? Math.round(checked / entries.length * 100) + '%' : '';
            return <button key={day} className={'calendar-day ' + (day === selected ? 'selected ' : '') + (day === today ? 'is-today' : '')}
              aria-pressed={day === selected} aria-label={day + (rate ? ' 完成率 ' + rate : '')}
              onClick={() => setSelected(day)}><strong>{index + 1}</strong>{rate && <small>{rate}</small>}</button>;
          })}
        </div>
        <button className="button secondary today-button" onClick={() => { setSelected(today); setMonth(today.slice(0, 8) + '01'); }}><CalendarDays size={17} />回到今天</button>
      </section>

      <div className="history-detail">
        <section className="panel">
          <div className="section-head"><h2>{shortDay(selected)}用药</h2><CheckTag>{done} / {tasks.length} 项完成</CheckTag></div>
          <p className="muted small">{selected} · 漏滴仅用于记录。</p>
          {tasks.length === 0 && <p className="empty-text">这一天没有用药任务。</p>}
          {SLOTS.map((slot) => {
            const group = tasks.filter((task) => task.slot === slot);
            if (!group.length) return null;
            return <section className="history-slot" key={slot}>
              <h3>{SLOT_LABELS[slot]}</h3>
              {group.map((task) => {
                const status = taskStatus(data, task, now);
                const record = task.record;
                return <div className="history-task" key={task.key}>
                  <span className="number-chip">{task.medication.id}</span>
                  <div className="grow"><strong>{task.medication.name}</strong>
                    {record?.status === 'done' && <small>{record.localDay === selected ? '' : shortDay(record.localDay) + ' '}
                      {record.localTime} · {record.method === 'backfill' ? '补录' : '实际滴药'}</small>}
                  </div>
                  <CheckTag tone={status === 'done' ? 'ok' : status === 'missed' ? 'warn' : 'quiet'}>
                    {status === 'done' ? '已完成' : status === 'missed' ? '漏滴' : '未完成'}
                  </CheckTag>
                  {selected <= today && <div className="history-actions">
                    <button className="text-link" onClick={() => setBackfill(task)}>{status === 'done' ? '更正时间' : '补录'}</button>
                    {record && <button className="text-link" onClick={() => setUndo(task)}>撤销</button>}
                    {!record && status === 'pending' && <button className="text-link" onClick={() => {
                      void run(() => commit((latest) => recordDose(latest, { day: selected, slot, medId: task.medication.id }, { kind: 'missed' })), '已标记漏滴。');
                    }}>标记漏滴</button>}
                  </div>}
                </div>;
              })}
            </section>;
          })}
        </section>
        <section className="panel">
          <SectionHead title="当天其他记录" />
          {!stock.length && !revisions.length && !visitEntries.length && <p className="muted">暂无换药、医嘱调整或复查记录。</p>}
          {stock.map((item) => <p className="history-event" key={item.id}>{SLOT_LABELS[item.slot]} · {item.name} · {item.empty ? '登记用完' : '撤回用完状态'}
            {item.empty && tasksForDay(data, selected).some((task) => task.slot === item.slot && task.medication.start.kind === 'stock' && task.medication.start.after === item.medId)
              ? ' · 按医嘱切换' : ''}</p>)}
          {revisions.map((item) => <details className="history-event" key={item.id}><summary>{SLOT_LABELS[item.slot]} · 医嘱已更新</summary>
            {item.note && <p className="multiline">{item.note}</p>}
            <p>用药间隔 {item.rx.interval} 分钟 · 开始日 {item.rx.courseStart}</p>
            <ul>{item.rx.meds.map((med) => <li key={med.id}>{med.name} · {med.slots.map((slot) => SLOT_LABELS[slot]).join('、')}
              {med.end.kind === 'date' && med.end.date ? ' · ' + med.end.date + (med.end.confirmed ? '停药' : '待确认') : ''}</li>)}</ul>
          </details>)}
          {visitEntries.map((item) => <div className="history-event" key={item.id}>
            <strong>{VISIT_LABELS[item.id]} · {item.visit.completedOn ? '已复查' : item.visit.appointment ? '已预约' : '更新复查记录'}</strong>
            {item.visit.result && <p className="multiline">{item.visit.result}</p>}
            {item.visit.instructions && <p className="multiline">{item.visit.instructions}</p>}
            <button className="text-link" onClick={() => setEditVisit(item.id)}>编辑复查</button>
          </div>)}
        </section>
      </div>
    </div>
    {backfill && <Backfill data={data} task={backfill} run={run} onClose={() => setBackfill(undefined)} />}
    {undo?.record && <Modal title="撤销这条用药记录？" onClose={() => setUndo(undefined)}>
      <p>{SLOT_LABELS[undo.slot]} · {undo.medication.name}</p><div className="modal-actions">
        <button className="button secondary" onClick={() => setUndo(undefined)}>取消</button>
        <button className="button primary" onClick={async () => {
          const id = undo.record?.id;
          if (id && await run(() => commit((latest) => removeRecord(latest, id)), '已撤销记录。')) setUndo(undefined);
        }}>撤销记录</button>
      </div>
    </Modal>}
    {selectedVisit && <VisitEditor {...selectedVisit} run={run} onClose={() => setEditVisit(undefined)} />}
  </>;
}

