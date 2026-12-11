// 8단계 §2-4 (시안 6): 설정 — 갈래: 언어와 지역 · 분석 기준(읽기만) · 표시 · 설비 규격(모두에게 — 먼저 물음 §3-3) · 이 PC · 처음 값으로.
// This PC's own (내 위치 · '다음에도 이 사이트로') are this browser's (anda.baro.*) — at once · [처음 값으로]. The analysis criteria are
// read only here (they reach the grade — changed in the server's settings file, then a recomputation): no way to write them on screen.
import { useEffect, useState } from 'react';
import { api, setApiDataset, type DatasetInfo } from '../api';
import { AccumulatePanel } from '../views/AccumulatePanel';
import { isSoftwareRenderer, rendererName } from '../lib/gpu';
import type { AppSettings } from '../lib/appSettings';
import { t } from '../core/terms';
import { DisplayPanel } from '../views/DisplayPanel';
import { SizesPanel } from '../views/SizesPanel';
import { About } from './panels';
import { myCountry, myTz, WHERE_EVENT } from './whereChips';

const PC_KEYS = ['anda.baro.where', 'anda.baro.db.site'];
const SECTIONS = ['region', 'criteria', 'shared', 'pc'] as const;

export function SettingsPanel({ root }: { root: string | null }) {
  setApiDataset(root); // (the display panel's floors read the data set the frame shows)
  const [sec, setSec] = useState<(typeof SECTIONS)[number]>('region');
  const [where, setWhere] = useState(() => { try { return localStorage.getItem('anda.baro.where') ?? ''; } catch { return ''; } });
  const [s, setS] = useState<AppSettings | null>(null);
  useEffect(() => { void api.settings().then(setS).catch(() => setS(null)); }, []);
  const [dss, setDss] = useState<DatasetInfo[] | null>(null);
  useEffect(() => { void api.datasets().then(setDss).catch(() => setDss(null)); }, []);
  const putWhere = (v: string) => { setWhere(v); try { if (v) localStorage.setItem('anda.baro.where', v); else localStorage.removeItem('anda.baro.where'); } catch { /* the browser's own */ } window.dispatchEvent(new Event(WHERE_EVENT)); };
  const crit: [string, string | number][] = s ? [['roll_gap_minutes_db', s.roll_gap_minutes_db], ['roll_in_progress_minutes', s.roll_in_progress_minutes], ['datum_n', s.datum_n], ['t_min', s.t_min], ['t_weak', s.t_weak],
    ...Object.entries(s.labels ?? {}).slice(0, 12).map(([k, v]) => [`labels.${k}`, v] as [string, number])] : [];
  return (
    <div data-testid="setp" style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 16, minWidth: 900, maxWidth: 1200, color: 'var(--text-1)' }}>
      <nav className="row" role="tablist" aria-orientation="vertical" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
        {SECTIONS.map((k) => <button key={k} type="button" role="tab" aria-selected={sec === k} data-testid={`setp-${k}`} className={`core-btn t-body${sec === k ? ' on' : ''}`} onClick={() => setSec(k)}>{t(`baro.setp.${k}`)}</button>)}
        <button type="button" className="core-btn t-body" data-testid="setp-defaults" style={{ marginTop: 12 }} onClick={() => { for (const k of PC_KEYS) { try { localStorage.removeItem(k); } catch { /* */ } } setWhere(''); }}>{t('baro.setp.defaults')}</button>
      </nav>
      <div>
        {sec === 'region' && <div data-testid="setp-region-body" className="small" style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '8px 12px', alignItems: 'center' }}>
          <span className="t-label">{t('baro.setp.where')}</span>
          <select className="core-input t-body" data-testid="setp-where" value={where} onChange={(e) => putWhere(e.target.value)}>
            <option value="">{t('baro.setp.whereAuto', { c: myCountry(), tz: myTz() })}</option>{['KR', 'CN', 'PH'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="t-label">{t('baro.setp.lang')}</span><span style={{ color: 'var(--text-2)' }}>{t('baro.setp.langWhere')}</span>
          <span className="t-label">{t('baro.setp.time')}</span><span style={{ color: 'var(--text-2)' }}>{t('baro.setp.timeSite')}</span>
        </div>}
        {sec === 'criteria' && <div data-testid="setp-criteria-body" className="small">
          <div style={{ color: 'var(--text-2)', marginBottom: 6 }}>{t('baro.setp.critNote')}</div>
          <table><tbody>{crit.map(([k, v]) => <tr key={k} data-key={k}><td style={{ padding: '2px 16px 2px 0', color: 'var(--text-2)' }}>{k}</td><td style={{ textAlign: 'right' }}>{String(v)}</td></tr>)}</tbody></table>
        </div>}
        {sec === 'shared' && <div data-testid="setp-shared-body"><div className="small" style={{ color: 'var(--text-2)', marginBottom: 6 }}>{t('baro.setp.sharedNote')}</div><DisplayPanel /><SizesPanel /><AccumulatePanel datasets={dss} /></div>}
        {sec === 'pc' && <div data-testid="setp-pc-body"><About root={root} />
          <div className="small" style={{ color: 'var(--text-2)', marginTop: 6 }}>{t('baro.setp.screen', { w: window.screen.width, h: window.screen.height, r: (window.devicePixelRatio || 1).toFixed(1) })} · <span data-testid="gl-renderer" style={{ color: isSoftwareRenderer(rendererName()) ? 'var(--status-warn)' : undefined }}>{t('baro.setp.gl', { name: rendererName() ?? '—' })}{isSoftwareRenderer(rendererName()) ? t('baro.setp.glSoft') : ''}</span></div></div>}
      </div>
    </div>);
}
