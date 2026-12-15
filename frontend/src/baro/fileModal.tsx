// 8단계 §2-2 (시안 S8_4): 파일 불러오기 — the old part's behaviour (useFileLoad) in the 시안's shape: the drop zone with [파일 고르기…]
// [폴더 고르기…] · the files read (file · equipment from the name · size · kind — what the server cannot read is said when it loads) ·
// where it goes (this data set / a new one + its name) · [취소] [불러오기] → the same progress as the DB modal's step 3. rc9 (8단계 걸음 0
// §2-2): the data's site — its country · time zone written into the data set as a DB load's (first value: the one chosen last on this
// PC, else the server's default site · only the site's screen values — never its server's).
import { api, setApiDataset, type Site } from '../api';
import { kindOf, mb, useFileLoad } from '../views/FileLoad';
import { DbProgress } from './dbSteps';
import { useUI } from '../store';
import { t } from '../core/terms';
import { useEffect, useRef, useState } from 'react';
import './oldParts.css';
import { openPanel } from './ribbon';

const C = { line: 'var(--stroke-2)', sub: 'var(--text-2)' };
const SITE_KEY = 'anda.baro.file.site'; // (rc9: this PC's last site of a file load)
const closeDialog = () => { document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click(); };
const eqOf = (p: string) => (p.match(/(?:^|[\\/_])(EQ\w*?\d+)(?=[_.\-\s]|$)/i) ?? p.match(/StackerLayerData_([^_]+)_/))?.[1] ?? '—';

export function FileModal({ root }: { root: string | null }) {
  setApiDataset(root); // (the old part reads the data set the frame shows — '지금 보는 데이터셋에 추가')
  const F = useFileLoad();
  const job = useUI((s) => s.loadJob);
  const at = useRef<string | null>(job?.id ?? null);
  const [step, setStep] = useState<'pick' | 'load'>('pick');
  const [sites, setSites] = useState<Site[] | null>(null);
  const [site, setSite] = useState<string>('');
  useEffect(() => { let live = true; void api.sites().then((r) => { if (!live) return; setSites(r.sites);
    const last = (() => { try { return localStorage.getItem(SITE_KEY) ?? ''; } catch { return ''; } })();
    setSite(r.sites.some((s) => s.id === last) ? last : r.default ?? r.sites[0]?.id ?? ''); }).catch(() => setSites([])); return () => { live = false; }; }, []);
  const pickSite = (v: string) => { setSite(v); try { localStorage.setItem(SITE_KEY, v); } catch { /* the browser's own */ } };
  useEffect(() => { if (job && job.id !== at.current) { at.current = job.id; setStep('load'); } }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (step === 'load') return <div className="baro-old baro-modal" data-testid="filem" data-step="load"><DbProgress close={closeDialog} again={() => setStep('pick')} head={(title, sub) => (
    <div className="row" style={{ padding: '14px 20px', gap: 12, alignItems: 'center' }}><b style={{ fontSize: 18 }}>{title}</b><span className="small" style={{ color: C.sub }}>{sub}</span></div>)} /></div>;
  const known = F.files.filter((f) => kindOf(f.path) !== '기타').length;
  return (
    <div className="baro-old baro-modal" data-testid="filem" data-step="pick" style={{ width: 'min(780px, 88cqw)', color: 'var(--text-1)' }}>
      <div className="row small" style={{ justifyContent: 'flex-end', color: C.sub, marginTop: -4 }}>{t('baro.fm.kinds')}</div>
      <div className={`drop${F.over ? ' over' : ''}`} data-testid="filem-drop" onDragOver={(e) => { e.preventDefault(); F.setOver(true); }} onDragLeave={() => F.setOver(false)} onDrop={(e) => void F.onDrop(e)}
        style={{ border: `1px dashed ${C.line}`, borderRadius: 8, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14, marginTop: 8, background: F.over ? 'var(--surface-1)' : undefined }}>
        <span aria-hidden style={{ fontSize: 22, color: C.sub }}>⇪</span>
        <div style={{ flex: 1 }}><b>{t('baro.fm.drop')}</b><div className="small" style={{ color: C.sub }}>{t('baro.fm.dropSub')}</div></div>
        <button type="button" className="core-btn t-body" onClick={() => F.fileInput.current?.click()}>{t('baro.fm.pick')}…</button>
        <button type="button" className="core-btn t-body" onClick={() => F.dirInput.current?.click()}>{t('baro.fm.pickDir')}…</button>
        <input ref={F.fileInput} type="file" multiple accept=".zip,.csv" hidden onChange={(e) => { F.add([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.name }))); e.target.value = ''; }} />
        <input ref={F.dirInput} type="file" multiple hidden {...({ webkitdirectory: '', directory: '' } as Record<string, string>)} onChange={(e) => { F.add([...(e.target.files ?? [])].map((f) => ({ file: f, path: f.webkitRelativePath || f.name }))); e.target.value = ''; }} />
      </div>
      <div className="row small" style={{ gap: 8, marginTop: 14, alignItems: 'baseline' }}><b>{t('baro.fm.read')}</b><span style={{ color: C.sub }} data-testid="filem-count">{t('baro.fm.readN', { n: F.files.length, a: known, b: F.files.length - known })}</span>
        {F.files.length > 0 && <button type="button" className="core-btn t-body" style={{ marginLeft: 'auto' }} disabled={F.running} onClick={() => F.setFiles([])}>{t('baro.fm.clear')}</button>}</div>
      <div className="filelist" style={{ border: `1px solid ${C.line}`, borderRadius: 6, marginTop: 6, maxHeight: 220, overflow: 'auto' }}>
        <table className="small" style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr style={{ color: C.sub, textAlign: 'left' }}>{['file', 'eq', 'size', 'state', ''].map((k) => <th key={k} style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}`, fontWeight: 400 }}>{k ? t(`baro.fm.col.${k}`) : ''}</th>)}</tr></thead>
          <tbody>{F.files.slice(0, 300).map((f) => <tr key={f.path}>
            <td style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}` }}>{f.path}</td><td style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}` }}>{eqOf(f.path)}</td>
            <td style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}`, textAlign: 'right' }}>{mb(f.file.size)}</td>
            <td style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}`, color: kindOf(f.path) === '기타' ? 'var(--status-warn)' : 'var(--status-ok, #4ade80)' }}>{kindOf(f.path) === '기타' ? t('baro.fm.unknown') : t('baro.fm.known', { k: kindOf(f.path) })}</td>
            <td style={{ padding: '8px 12px', borderBottom: `1px solid ${C.line}` }}><button type="button" className="core-btn t-body" aria-label="목록에서 제거" disabled={F.running} onClick={() => F.setFiles(F.files.filter((x) => x !== f))}>✕</button></td></tr>)}</tbody>
        </table>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr 1fr', gap: '10px 12px', alignItems: 'center', marginTop: 14 }}>
        {sites && sites.length > 0 && <><b>{t('baro.fm.site')}</b>
          <select className="core-input t-body" data-testid="filem-site" value={site} onChange={(e) => pickSite(e.target.value)}>
            {sites.map((s) => <option key={s.id} value={s.id}>{`${s.country} · ${s.name} · ${s.tz}`}</option>)}
          </select><span className="small" style={{ color: C.sub }}>{t('baro.fm.siteNote')}</span></>}
        <b>{t('baro.dbs.target')}</b>
        <select className="core-input t-body" data-testid="filem-target" value={F.newDs || !F.current ? 'new' : 'here'} onChange={(e) => F.setNewDs(e.target.value === 'new')}>
          {F.current && <option value="here">{t('baro.fm.here')}</option>}<option value="new">{t('baro.dbs.targetNew')}</option>
        </select>
        {(F.newDs || !F.current) ? <input className="core-input t-body" aria-label="새 데이터셋 이름" placeholder={t('baro.fm.nameHint')} value={F.name} onChange={(e) => F.setName(e.target.value)} /> : <span />}
      </div>
      <div className="small" style={{ color: C.sub, marginTop: 10 }}>{t('baro.fm.note', { size: mb(F.total) })}</div>
      {F.err && <div className="small" data-testid="filem-err" style={{ color: 'var(--status-warn)', marginTop: 6 }}>{F.err}</div>}
      <div className="row" style={{ borderTop: `1px solid ${C.line}`, marginTop: 14, paddingTop: 14, gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="core-btn t-body" data-testid="filem-help" style={{ marginRight: 'auto' }} onClick={() => openPanel('keys')}>{t('baro.dbc.help')}</button>
        <button type="button" className="core-btn t-body" onClick={closeDialog}>{t('baro.dbc.cancel')}</button>
        <button type="button" className="core-btn t-body on" data-testid="filem-go" disabled={!F.files.length || F.running || F.starting} onClick={() => void F.start(site || null)}>{F.starting ? t('baro.fm.uploading') : t('baro.fm.go')}</button>
      </div>
    </div>);
}
