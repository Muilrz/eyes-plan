import { useState } from 'react';
import { VISIT_LABELS, VISIT_ITEMS } from '../domain/followups';
import type { Visit, VisitId } from '../domain/model';
import { updateVisit } from '../services/records';
import { localDay } from '../services/timeEngine';
import { useEyeCare } from '../stores/useEyeCare';
import { Modal, type RunAction } from './ui';

export function VisitEditor({ id, visit, estimated, run, onClose }: {
  id: VisitId; visit: Visit; estimated: string; run: RunAction; onClose: () => void;
}) {
  const [draft, setDraft] = useState(visit);
  const [saving, setSaving] = useState(false);
  const commit = useEyeCare((state) => state.commit);
  return <Modal title={VISIT_LABELS[id] + '复查'} onClose={onClose}>
    <p className="muted">预计 {estimated}（待确认）。复查项目包括{VISIT_ITEMS}。</p>
    <form onSubmit={async (event) => {
      event.preventDefault();
      setSaving(true);
      if (await run(() => commit((data) => updateVisit(data, id, draft)), '已保存复查记录。')) onClose();
      setSaving(false);
    }}>
      <label className="field">实际预约日期<input type="date" value={draft.appointment ?? ''}
        onChange={(event) => setDraft({ ...draft, appointment: event.target.value || null })} /></label>
      <label className="check-field"><input type="checkbox" checked={Boolean(draft.completedOn)}
        onChange={(event) => setDraft({ ...draft, completedOn: event.target.checked ? localDay() : null })} />标记已复查</label>
      {draft.completedOn && <label className="field">完成日期<input type="date" max={localDay()} required
        value={draft.completedOn} onChange={(event) => setDraft({ ...draft, completedOn: event.target.value })} /></label>}
      <label className="field">复查结果<textarea maxLength={3000} value={draft.result}
        onChange={(event) => setDraft({ ...draft, result: event.target.value })} /></label>
      <label className="field">医生调整后的医嘱<textarea maxLength={3000} value={draft.instructions}
        onChange={(event) => setDraft({ ...draft, instructions: event.target.value })} /></label>
      <p className="muted small">如需将新医嘱用于生成每日任务，请在设置中更新对应药品规则。</p>
      <div className="modal-actions"><button className="button secondary" type="button" onClick={onClose}>取消</button>
        <button className="button primary" disabled={saving}>保存复查</button></div>
    </form>
  </Modal>;
}

