import { Camera, ChevronDown, Download, Pill, Settings as SettingsIcon, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { newData } from '../../config/medications';
import { Modal, Photo, SectionHead, type RunAction } from '../../components/ui';
import { VisitEditor } from '../../components/VisitEditor';
import { followups } from '../../domain/followups';
import { EYE_LABELS, MED_IDS, prescriptionSchema, SLOTS, SLOT_LABELS, type Data, type Medication, type MedId, type Slot, type VisitId } from '../../domain/model';
import { updatePrescription, updateStock } from '../../services/records';
import { activeSession, currentPrescription, stockAt } from '../../services/scheduleEngine';
import { exportBackup, parseBackup, readPhoto } from '../../services/storageService';
import { localDay } from '../../services/timeEngine';
import { useEyeCare } from '../../stores/useEyeCare';

type StockAction = { med: Medication; empty: boolean };
export type InstallAction = (() => void) | undefined;

function MedicationEditor({ med, onChange, data, now, run, onStock }: {
  med: Medication; onChange: (med: Medication) => void; data: Data; now: number;
  run: RunAction; onStock: (action: StockAction) => void;
}) {
  const commit = useEyeCare((state) => state.commit);
  const session = activeSession(data, now);
  const current = currentPrescription(data).meds.find((item) => item.id === med.id);
  const empty = Boolean(stockAt(data, med.id, session.day, session.slot));
  const photoKey = String(med.id) as keyof Data['photos'];

  return <details className="med-editor">
    <summary><span className="number-chip">{med.id}</span><strong className="grow">{med.name || '未命名药品'}</strong><ChevronDown size={18} /></summary>
    <div className="med-form">
      <div className="photo-settings">
        <Photo data={data} id={med.id} />
        <label className="button secondary upload-label"><Camera size={18} />{data.photos[photoKey] ? '更换照片' : '上传实物照片'}
          <input className="sr-only" type="file" accept="image/*" aria-label={med.id + '号药实物照片'} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            void run(async () => {
              const photo = await readPhoto(file);
              await commit((latest) => ({ ...latest, photos: { ...latest.photos, [photoKey]: photo } }));
            }, '已保存实物照片。');
          }} />
        </label>
        {data.photos[photoKey] && <button type="button" className="text-link" onClick={() => void run(() => commit((latest) => {
          const photos = { ...latest.photos };
          delete photos[photoKey];
          return { ...latest, photos };
        }), '已移除照片。')}>移除照片</button>}
      </div>
      <label className="field">药品名称<input value={med.name} maxLength={100} onChange={(event) => onChange({ ...med, name: event.target.value })} /></label>
      <fieldset className="slot-checks"><legend>用药时段</legend>{SLOTS.map((slot) => <label className="check-field" key={slot}>
        <input type="checkbox" checked={med.slots.includes(slot)} onChange={(event) => {
          const slots = event.target.checked ? [...med.slots, slot] : med.slots.filter((value) => value !== slot);
          onChange({ ...med, slots });
        }} />{SLOT_LABELS[slot]}
      </label>)}</fieldset>
      <div className="form-grid">
        <label className="field">剂量<input placeholder="按医嘱填写" value={med.dose} maxLength={100} onChange={(event) => onChange({ ...med, dose: event.target.value })} /></label>
        <label className="field">用眼<select value={med.eye} onChange={(event) => onChange({ ...med, eye: event.target.value as Medication['eye'] })}>
          <option value="">按医嘱填写</option>{(['left', 'right', 'both'] as const).map((eye) => <option key={eye} value={eye}>{EYE_LABELS[eye]}</option>)}
        </select></label>
      </div>
      <label className="check-field"><input type="checkbox" checked={med.shake} onChange={(event) => onChange({ ...med, shake: event.target.checked })} />使用前摇匀</label>
      <label className="field">注意事项<textarea value={med.note} maxLength={500} rows={2} onChange={(event) => onChange({ ...med, note: event.target.value })} /></label>
      <div className="form-grid">
        <label className="field">开始规则<select value={med.start.kind} onChange={(event) => {
          const kind = event.target.value;
          onChange({ ...med, start: kind === 'date' ? { kind, date: null } : kind === 'stock'
            ? { kind, after: MED_IDS.find((id) => id !== med.id)! } : { kind: 'course' } });
        }}><option value="course">随疗程开始</option><option value="date">指定医嘱日期</option><option value="stock">前置药用完后开始</option></select></label>
        {med.start.kind === 'date' && <label className="field">医嘱开始日期<input type="date" value={med.start.date ?? ''}
          onChange={(event) => onChange({ ...med, start: { kind: 'date', date: event.target.value || null } })} /></label>}
        {med.start.kind === 'stock' && <label className="field">前置药品<select value={med.start.after}
          onChange={(event) => onChange({ ...med, start: { kind: 'stock', after: Number(event.target.value) as MedId } })}>
          {MED_IDS.filter((id) => id !== med.id).map((id) => <option key={id} value={id}>{id} 号药用完后启用</option>)}
        </select></label>}
        <label className="field">停药规则<select value={med.end.kind} onChange={(event) => onChange({
          ...med, end: event.target.value === 'stock' ? { kind: 'stock' } : { kind: 'date', date: null, confirmed: false },
        })}><option value="date">指定医嘱停药日期</option><option value="stock">药物用完时停用</option></select></label>
        {med.end.kind === 'date' && <label className="field">停药日期<input type="date" value={med.end.date ?? ''}
          onChange={(event) => onChange({ ...med, end: { kind: 'date', date: event.target.value || null, confirmed: false } })} /></label>}
        <label className="field">替换关系<select value={med.replaces ?? ''} onChange={(event) => onChange({
          ...med, replaces: event.target.value ? Number(event.target.value) as MedId : undefined,
        })}><option value="">无</option>{MED_IDS.filter((id) => id !== med.id).map((id) => <option key={id} value={id}>替换 {id} 号药</option>)}</select></label>
      </div>
      {med.end.kind === 'date' && <label className="check-field">
        <input type="checkbox" disabled={!med.end.date} checked={med.end.confirmed}
          onChange={(event) => onChange({ ...med, end: { kind: 'date', date: med.end.kind === 'date' ? med.end.date : null, confirmed: event.target.checked } })} />医生已确认停药日期
      </label>}
      {current?.end.kind === 'stock' && <div className="stock-controls">
        <span className="muted small">当前状态 · {empty ? '已用完' : '未登记用完'}</span>
        <button type="button" className="button secondary" onClick={() => onStock({ med: current, empty: !empty })}>
          {empty ? '撤回用完状态' : '登记用完'}
        </button>
      </div>}
    </div>
  </details>;
}

export default function Settings({ data, now, run, install }: { data: Data; now: number; run: RunAction; install: InstallAction }) {
  const storedRx = currentPrescription(data);
  const rx = useMemo(() => prescriptionSchema.parse(storedRx), [storedRx]);
  const [draft, setDraft] = useState(rx);
  const loadedRx = useRef(JSON.stringify(rx));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [clearStep, setClearStep] = useState(0);
  const [importData, setImportData] = useState<Data>();
  const [stock, setStock] = useState<StockAction>();
  const [visitId, setVisitId] = useState<VisitId>();
  const { commit, replace } = useEyeCare();
  const visits = followups(rx.surgery, data);
  const visit = visits.find((item) => item.id === visitId);
  const switches = stock ? rx.meds.filter((med) => med.start.kind === 'stock' && med.start.after === stock.med.id) : [];
  const dirty = JSON.stringify(draft) !== JSON.stringify(rx) || note.trim().length > 0;

  useEffect(() => {
    const serialized = JSON.stringify(rx);
    if (serialized !== loadedRx.current) {
      loadedRx.current = serialized;
      setDraft(rx);
    }
  }, [rx]);

  function setTime(slot: Slot, value: string) {
    setDraft({ ...draft, times: { ...draft.times, [slot]: value } });
  }

  function download() {
    const url = URL.createObjectURL(new Blob([exportBackup(data)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'EyeCare-' + localDay() + '.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return <>
    <header className="page-heading"><span className="heading-icon"><SettingsIcon size={24} /></span>
      <div><h1>设置</h1><p>管理医嘱、显示偏好和本地数据</p></div>
    </header>
    <div className="settings-grid">
      <form className="settings-main" onSubmit={async (event) => {
        event.preventDefault();
        const result = prescriptionSchema.safeParse(draft);
        if (!result.success) {
          setError(result.error.issues.find((issue) => issue.code === 'custom')?.message || '请检查日期、药品名称和频次。');
          return;
        }
        setError('');
        setSaving(true);
        if (await run(() => commit((latest) => updatePrescription(latest, result.data, note.trim())), '已保存医嘱。')) setNote('');
        setSaving(false);
      }}>
        <section className="panel settings-panel">
          <SectionHead title="手术与用药时间" />
          <div className="form-grid">
            <label className="field">手术日期<input type="date" required value={draft.surgery} onChange={(event) => setDraft({ ...draft, surgery: event.target.value })} /></label>
            <label className="field">开始用药日期<input type="date" required value={draft.courseStart} onChange={(event) => setDraft({ ...draft, courseStart: event.target.value })} /></label>
            {SLOTS.map((slot) => <label className="field" key={slot}>{SLOT_LABELS[slot]}计划时间<input type="time" required value={draft.times[slot]}
              onChange={(event) => setTime(slot, event.target.value)} /></label>)}
            <label className="field">药物间隔（分钟）<input type="number" min={5} max={1440} step={1} required
              value={Number.isFinite(draft.interval) ? draft.interval : ''} onChange={(event) => setDraft({ ...draft, interval: event.target.valueAsNumber })} /></label>
          </div>
          <p className="muted small">固定停换药日期按医嘱单独填写。手术日期会用于推算待确认的复查日期。</p>
        </section>
        <section className="panel settings-panel">
          <SectionHead title="药品与医嘱" />
          <p className="muted small">展开药品可修改时段、剂量、用眼与停换药规则。</p>
          {draft.meds.map((med) => <MedicationEditor key={med.id} med={med} data={data} now={now} run={run} onStock={setStock}
            onChange={(updated) => setDraft({ ...draft, meds: draft.meds.map((item) => item.id === updated.id ? updated : item) })} />)}
          <label className="field">医嘱调整备注<textarea maxLength={1000} rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></label>
          <p className="muted small">新规则从当前时段起用于尚未执行的任务，已有用药记录会保留。</p>
        </section>
        {error && <div className="alert" role="alert">{error}</div>}
        <button className="button primary save-rx" disabled={!dirty || saving}><Pill size={19} />保存医嘱设置</button>
      </form>

      <div className="settings-aside">
        <section className="panel settings-panel">
          <SectionHead title="显示偏好" />
          <label className="field">主题<select value={data.prefs.theme} onChange={(event) => {
            const theme = event.target.value as Data['prefs']['theme'];
            void run(() => commit((latest) => ({ ...latest, prefs: { ...latest.prefs, theme } })));
          }}><option value="system">跟随系统</option><option value="light">浅色</option><option value="dark">深色</option></select></label>
          <label className="field">字体大小<select value={data.prefs.font} onChange={(event) => {
            const font = event.target.value as Data['prefs']['font'];
            void run(() => commit((latest) => ({ ...latest, prefs: { ...latest.prefs, font } })));
          }}><option value="normal">标准</option><option value="large">大字</option><option value="extra">特大字</option></select></label>
        </section>
        <section className="panel settings-panel">
          <SectionHead title="复查日期" />
          {visits.map((item) => <button className="settings-visit" type="button" key={item.id} onClick={() => setVisitId(item.id)}>
            <span>{item.label}</span><strong>{item.date}</strong><small>{item.visit.completedOn ? '已复查' : item.visit.appointment ? '已预约' : '预计 · 待确认'}</small>
          </button>)}
        </section>
        <section className="panel settings-panel">
          <SectionHead title="本地数据" />
          <p className="muted small">用药记录和照片保存在当前浏览器。更换设备前可导出备份。</p>
          <div className="stacked-actions">
            <button type="button" className="button secondary" onClick={download}><Download size={18} />导出 JSON</button>
            <label className="button secondary upload-label"><Upload size={18} />导入 JSON
              <input className="sr-only" type="file" accept="application/json,.json" aria-label="导入 JSON" onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void run(async () => {
                  if (file.size > 10_000_000) throw new Error('备份超过 10 MB，无法导入。');
                  setImportData(parseBackup(await file.text()));
                });
              }} />
            </label>
            <button type="button" className="button danger" onClick={() => setClearStep(1)}><Trash2 size={18} />清除数据</button>
          </div>
        </section>
        <section className="panel settings-panel">
          <SectionHead title="添加到主屏幕" />
          {install && <button className="button primary" onClick={install}>安装 EyeCare</button>}
          <p className="muted small">iPhone 用 Safari 打开后，在分享菜单中选择「添加到主屏幕」。Android 用 Chrome 打开后，在菜单中选择「添加到主屏幕」或「安装应用」。</p>
        </section>
      </div>
    </div>
    {visit && <VisitEditor {...visit} run={run} onClose={() => setVisitId(undefined)} />}
    {stock && <Modal title={stock.empty ? '登记药品用完？' : '撤回用完状态？'} onClose={() => setStock(undefined)}>
      <p>{stock.med.id} 号 · {stock.med.name}</p>
      {stock.empty && <p>从当前时段停止生成该药的新任务。{switches.length > 0 && '按医嘱切换至 ' + switches.map((med) => med.id + ' 号').join('、') + '。'}</p>}
      <div className="modal-actions"><button className="button secondary" onClick={() => setStock(undefined)}>取消</button>
        <button className="button primary" onClick={async () => {
          if (await run(() => commit((latest) => updateStock(latest, stock.med.id, stock.empty)), '已更新药品状态。')) setStock(undefined);
        }}>确认</button></div>
    </Modal>}
    {importData && <Modal title="导入并替换本地数据？" onClose={() => setImportData(undefined)}>
      <p>备份包含 {importData.records.length} 条用药记录。导入会替换当前设备的医嘱、记录、照片和偏好。</p>
      <div className="modal-actions"><button className="button secondary" onClick={() => setImportData(undefined)}>取消</button>
        <button className="button primary" onClick={async () => {
          if (await run(() => replace(importData), '已导入备份。')) { setDraft(prescriptionSchema.parse(currentPrescription(importData))); setImportData(undefined); setNote(''); }
        }}>确认导入</button></div>
    </Modal>}
    {clearStep > 0 && <Modal title={clearStep === 1 ? '清除本地数据？' : '再次确认清除'} onClose={() => setClearStep(0)}>
      <p>{clearStep === 1 ? '会移除当前设备的用药记录、照片及自定义医嘱。可先导出 JSON 备份。' : '清除后将恢复初始配置。只有已导出的备份可以恢复记录。'}</p>
      <div className="modal-actions"><button className="button secondary" onClick={() => setClearStep(0)}>取消</button>
        {clearStep === 1 ? <button className="button danger" onClick={() => setClearStep(2)}>继续</button> :
          <button className="button destructive" onClick={async () => {
            const initial = newData();
            if (await run(() => replace(initial), '已清除并恢复初始配置。')) { setDraft(prescriptionSchema.parse(initial.base)); setClearStep(0); setNote(''); }
          }}>确认清除</button>}
      </div>
    </Modal>}
  </>;
}

