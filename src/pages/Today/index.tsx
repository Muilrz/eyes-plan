import {
  ArrowDownUp, ArrowRight, CalendarDays, Check, ChevronRight, CircleCheck, Clock3, Droplet,
  Heart, History, Moon, RotateCcw, Sparkles, Sun, Sunrise, Sunset, TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import { Backfill } from '../../components/Backfill';
import { CheckTag, Photo, SectionHead, type RunAction } from '../../components/ui';
import { nextFollowup } from '../../domain/followups';
import { EYE_LABELS, SLOTS, SLOT_LABELS, type Data, type Slot } from '../../domain/model';
import { recordDose, removeRecord } from '../../services/records';
import { activeSession, changePoints, doneRecords, phaseAt, prescriptionAt, tasksForDay, taskStatus, type Task } from '../../services/scheduleEngine';
import { availability, dayDifference, earliestLabel, localDay, shortDay } from '../../services/timeEngine';
import { useEyeCare } from '../../stores/useEyeCare';

const icons = { morning: Sunrise, noon: Sun, evening: Sunset, bedtime: Moon };

export default function Today({ data, now, run }: { data: Data; now: number; run: RunAction }) {
  const commit = useEyeCare((state) => state.commit);
  const automatic = activeSession(data, now);
  const today = localDay(now);
  const [manualSlot, setManualSlot] = useState<{ on: string; day: string; slot: Slot }>();
  const selected = manualSlot?.on === today ? manualSlot : automatic;
  const [chosen, setChosen] = useState('');
  const [backfill, setBackfill] = useState<Task>();
  const [saving, setSaving] = useState(false);
  const { day, slot } = selected;
  const rx = prescriptionAt(data, today, automatic.slot);
  const liveRx = prescriptionAt(data, automatic.day, automatic.slot);
  const slotRx = prescriptionAt(data, day, slot);
  const tasks = tasksForDay(data, day);
  const todayTasks = day === today ? tasks : tasksForDay(data, today);
  const currentTasks = tasks.filter((task) => task.slot === slot);
  const availableTasks = currentTasks.filter((task) => taskStatus(data, task, now) === 'pending');
  const next = availableTasks.find((task) => task.key === chosen) ?? availableTasks[0];
  const finished = todayTasks.filter((task) => task.record?.status === 'done').length;
  const percent = todayTasks.length ? Math.round(finished / todayTasks.length * 100) : 0;
  const doses = doneRecords(data);
  const last = doses.at(-1);
  const wait = next ? availability(doses, next.medication.id, liveRx.interval, now) : undefined;
  const phase = phaseAt(data, today, automatic.slot);
  const postoperative = dayDifference(rx.surgery, today);
  const change = changePoints(data, today, automatic.slot).find((item) => item.date > today);
  const followup = nextFollowup(rx.surgery, data, today);
  const pendingEnd = rx.meds.filter((med) => med.end.kind === 'date' && !med.end.confirmed &&
    med.start.kind === 'date' && med.start.date && med.start.date <= today);
  const allComplete = currentTasks.length > 0 && currentTasks.every((task) => task.record?.status === 'done');
  const emptyMessage = allComplete ? '本时段已全部完成' : currentTasks.length ? '本时段没有待记录的药物' : '本时段没有用药安排';

  function selectSlot(value: Slot) {
    const overnight = value === 'bedtime' && automatic.day !== today;
    setManualSlot({ on: today, day: overnight ? automatic.day : today, slot: value });
    setChosen('');
  }

  return <>
    <section className="today-hero">
      <div className="hero-copy">
        <span className="hero-chip"><Heart size={15} fill="currentColor" />{postoperative < 0 ? '术前准备' : postoperative === 0 ? '手术当天' : '术后第 ' + postoperative + ' 天'}</span>
        <h1>今日用药</h1>
        <p>{phase ? '第 ' + phase + ' 阶段' : '疗程尚未开始'}<span className="hero-dot" />半飞秒术后护理</p>
      </div>
      <div className="hero-art" aria-hidden="true">
        <Sparkles className="hero-spark" size={29} /><Heart className="hero-heart" size={19} />
        <img src={import.meta.env.BASE_URL + 'images/kitten.webp'} alt="" width="190" height="190" />
      </div>
    </section>

    <div className="dashboard-grid">
      <div className="today-main">
        <section className="panel progress-panel" aria-label="用药进度">
          <div className="progress-top"><div className="heading-icon"><CircleCheck size={21} /></div>
            <h2>今日进度</h2>
            <span className="progress-score"><strong>{finished}</strong> / {todayTasks.length} 项</span>
          </div>
          <progress value={finished} max={todayTasks.length || 1} aria-label="已完成用药任务" />
          <div className="progress-caption"><span>已完成 {percent}%</span>
            {last && <button className="text-link" onClick={() => {
              void run(() => commit((state) => removeRecord(state, last.id)), '已撤销上一次打卡。');
            }}><RotateCcw size={15} />撤销上次打卡</button>}
          </div>
        </section>

        <section className="panel next-dose" aria-label="下一种药">
          <div className="next-top">
            <span className="eyebrow"><Droplet size={16} fill="currentColor" /> 下一种药</span>
            {next && <CheckTag tone={wait?.ready ? 'ok' : 'warn'}>{wait?.ready ? <Check size={15} /> : <Clock3 size={15} />}
              {wait?.clockMismatch ? '请检查系统时间' : wait?.ready ? '可以滴药' : '尚未达到用药间隔'}
            </CheckTag>}
          </div>
          {next ? <>
            <div className="med-overview">
              <Photo data={data} id={next.medication.id} />
              <div>
                <div className="med-number">{next.medication.id} 号药 · {SLOT_LABELS[slot]}</div>
                <h2>{next.medication.name}</h2>
                {(next.medication.shake || next.medication.note) && <p className="med-note"><Sparkles size={16} />
                  {[next.medication.shake ? '使用前摇匀' : '', next.medication.note].filter(Boolean).join(' · ')}</p>}
                {(next.medication.dose || next.medication.eye) && <p className="small muted">
                  {[next.medication.dose, EYE_LABELS[next.medication.eye]].filter(Boolean).join(' · ')}</p>}
              </div>
            </div>
            {wait?.clockMismatch
              ? <p className="alert small">有用药记录晚于设备当前时间。请检查系统时间，或前往历史记录更正。</p>
              : <div className="time-line"><Clock3 size={18} /><span>最早可用</span>
                <strong>{wait?.nextAvailableAt == null ? '现在' : earliestLabel(wait.nextAvailableAt, now)}</strong>
                <span className="interval-value">药物间隔 {liveRx.interval} 分钟</span></div>}
            <button className="button primary confirm-button" disabled={!wait?.ready || saving} onClick={async () => {
              const completedAt = Date.now();
              setSaving(true);
              await run(() => commit((state) => recordDose(state, { day, slot, medId: next.medication.id }, { kind: 'live' }, completedAt)), '已记录滴药时间。');
              setSaving(false);
            }}><Check size={21} />确认已滴药</button>
          </> : <div className="empty-dose"><CircleCheck size={34} /><h2>{emptyMessage}</h2><a href="#history" className="text-link">查看或补录用药记录<ArrowRight size={16} /></a></div>}
        </section>

        <section className="dose-section" aria-label="用药时段">
          <div className="section-head"><h2>用药时段</h2>{manualSlot?.on === today &&
            <button className="text-link" onClick={() => { setManualSlot(undefined); setChosen(''); }}>跟随当前时段</button>}</div>
          <div className="slot-picker" aria-label="选择用药时段">
            {SLOTS.map((item) => {
              const Icon = icons[item];
              const displayDay = item === 'bedtime' && automatic.day !== today ? automatic.day : today;
              const time = prescriptionAt(data, displayDay, item).times[item];
              return <button type="button" key={item} className={'slot ' + (item === slot ? 'selected' : '')}
                aria-pressed={item === slot} onClick={() => selectSlot(item)}>
                <Icon size={23} aria-hidden="true" />
                <strong>{SLOT_LABELS[item]}</strong>
                <span>{time}</span>
              </button>;
            })}
          </div>
          {day !== today && <p className="helper-line"><Moon size={16} />正在记录 {shortDay(day)}的睡前时段（跨午夜）。</p>}
        </section>

        <section className="panel dose-list">
          <SectionHead title={SLOT_LABELS[slot] + '用药清单'} />
          {currentTasks.length === 0 && <p className="muted">暂无药物安排。</p>}
          {currentTasks.map((task) => {
            const status = taskStatus(data, task, now);
            const isSelected = next?.key === task.key;
            return <div key={task.key} className={'dose-row ' + (isSelected ? 'active-row' : '')}>
              <span className="number-chip">{task.medication.id}</span>
              <div className="grow"><strong>{task.medication.name}</strong>
                {task.record?.status === 'done' && <small>{task.record.localTime.slice(0, 5)} · 已完成</small>}
              </div>
              {status === 'done' && <CircleCheck className="success-icon" size={21} aria-label="已完成" />}
              {status === 'pending' && !isSelected && <button className="text-link" onClick={() => setChosen(task.key)}>选择</button>}
              {status === 'pending' && isSelected && <CheckTag>已选择</CheckTag>}
              {status !== 'done' && <button className="icon-button compact" title="补录时间" aria-label={'补录 ' + task.medication.name} onClick={() => setBackfill(task)}><History size={17} /></button>}
            </div>;
          })}
          {currentTasks.some((task) => taskStatus(data, task, now) === 'missed') &&
            <p className="helper-line">本时段有漏滴记录，可在历史页查看。</p>}
        </section>
      </div>

      <aside className="today-aside">
        <section className="panel upcoming-panel">
          <SectionHead title="接下来" link="#schedule" linkText="查看计划" />
          <a className="upcoming-item" href="#schedule/changes">
            <span className="heading-icon"><ArrowDownUp size={21} /></span>
            <span className="grow"><small>下一次停换药</small>
              <strong>{change ? shortDay(change.date) : '暂无固定日期'}</strong>
              {change && <span className="upcoming-detail">{[
                change.ends.length ? '停用 ' + change.ends.map((med) => med.id).join('、') + ' 号' : '',
                change.starts.length ? '启用 ' + change.starts.map((med) => med.id).join('、') + ' 号' : '',
              ].filter(Boolean).join(' · ')}</span>}
            </span><ChevronRight size={19} />
          </a>
          <a className="upcoming-item" href="#schedule/followup">
            <span className="heading-icon lilac"><CalendarDays size={21} /></span>
            <span className="grow"><small>下一次复查</small>
              <strong>{followup ? shortDay(followup.date) : '暂无后续安排'}</strong>
              {followup && <span className="upcoming-detail">{followup.label} · {followup.visit.appointment ? '已预约' : '预计，待确认'}</span>}
            </span><ChevronRight size={19} />
          </a>
        </section>
        <section className="care-note">
          <Heart size={21} />
          <div><h2>用药提醒</h2><p>按医嘱填写剂量及用眼。不同药物当前间隔 {slotRx.interval} 分钟，本时段内可自行选择用药顺序。</p></div>
        </section>
        {pendingEnd.map((med) => <div key={med.id} className="alert small"><TriangleAlert size={19} />
          <span>{med.id} 号药停药日期待医生确认。{med.end.kind === 'date' && med.end.date && '预计 ' + shortDay(med.end.date) + '。'}</span>
          <a href="#settings">更新医嘱</a>
        </div>)}
      </aside>
    </div>
    {backfill && <Backfill data={data} task={backfill} run={run} onClose={() => setBackfill(undefined)} />}
  </>;
}

