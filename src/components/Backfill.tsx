import { useState } from 'react';
import { SLOT_LABELS, type Data } from '../domain/model';
import { useEyeCare } from '../stores/useEyeCare';
import { recordDose } from '../services/records';
import { prescriptionAt, type Task } from '../services/scheduleEngine';
import { addDays, localClock, localDay, parseLocalInput } from '../services/timeEngine';
import { Modal, type RunAction } from './ui';

export function Backfill({ data, task, run, onClose }: { data: Data; task: Task; run: RunAction; onClose: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const previous = task.record?.status === 'done' ? task.record : undefined;
  const previousInput = previous ? localDay(previous.at) + 'T' + localClock(previous.at, true) : '';
  const planned = task.day + 'T' + prescriptionAt(data, task.day, task.slot).times[task.slot];
  const defaultValue = previousInput || (task.day === localDay() ? task.day + 'T' + localClock(Date.now()) : planned);
  const [value, setValue] = useState(defaultValue);
  const [error, setError] = useState('');
  const commit = useEyeCare((state) => state.commit);

  return <Modal title={previous ? '更正实际滴药时间' : '补录实际滴药时间'} onClose={onClose}>
    <p className="muted">{task.day} · {SLOT_LABELS[task.slot]} · {task.medication.name}</p>
    <form onSubmit={async (event) => {
      event.preventDefault();
      setSubmitting(true);
      setError('');
      try {
        await commit((latest) => {
          const at = parseLocalInput(value);
          return recordDose(latest, { ...task, medId: task.medication.id }, { kind: 'backfill', at, correctId: previous?.id });
        });
        await run(async () => {}, previous ? '已更正滴药时间。' : '已补录滴药时间。');
        onClose();
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : '记录失败。');
      } finally {
        setSubmitting(false);
      }
    }}>
      <label className="field">实际日期和时间
        <input type="datetime-local" step="1" value={value} onChange={(event) => setValue(event.target.value)}
          min={task.day + 'T00:00:00'}
          max={task.slot === 'bedtime' ? addDays(task.day, 1) + 'T23:59:59' : task.day + 'T23:59:59'} required />
      </label>
      <p className="muted small">请填写已经发生的用药时间。睡前可填写次日早上用药时段前的实际时间。</p>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button secondary" onClick={onClose}>取消</button>
        <button className="button primary" disabled={submitting}>保存记录</button>
      </div>
    </form>
  </Modal>;
}

