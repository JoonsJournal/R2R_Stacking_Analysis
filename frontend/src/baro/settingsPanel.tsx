// 8단계 §2-4 (시안 6): 설정 — 갈래: 언어와 지역 · 분석 기준(읽기만) · 표시 · 설비 규격(모두에게 — 먼저 물음 §3-3) · 이 PC · 처음 값으로.
// This PC's own (내 위치 · '다음에도 이 사이트로') are this browser's (anda.baro.*) — at once · [처음 값으로]. The analysis criteria are
// read only here (they reach the grade — changed in the server's settings file, then a recomputation): no way to write them on screen.
import { PLATE_CARDS, plateKey, plateOn, setPlate, type PlateCard } from '../lib/cardPlate';
import { ANIM_SAFE_KEY, animSafeOn, setAnimSafe } from '../lib/animSafe';
import { useEffect, useState } from 'react';
import { api, setApiDataset, type DatasetInfo } from '../api';
import { AccumulatePanel } from '../views/AccumulatePanel';
import { isSoftwareRenderer, rendererName } from '../lib/gpu';
import type { AppSettings } from '../lib/appSettings';
import { lang, LANGS, setLang, t, type Lang } from '../core/terms';
import { DisplayPanel } from '../views/DisplayPanel';
import { SizesPanel } from '../views/SizesPanel';
import { About } from './panels';
import { countryName, myCountry, myTz, WHERE_EVENT } from './whereChips';
import './oldParts.css';

const PC_KEYS = ['anda.baro.where', 'anda.baro.db.site', ...PLATE_CARDS.map(plateKey), ANIM_SAFE_KEY]; // (the plate cards: S7-190b ② · S7-191a §4)
const SECTIONS = ['region', 'criteria', 'shared', 'gfx', 'pc'] as const; // (검토 S8-10 §2-1: 그래픽 — the animation's safe mode)
const SHARED = new Set<string>(['criteria', 'shared']); // (the sections that hold for everyone using this server — 시안 6 '모두')
const ZONES: Record<string, string> = { KR: 'KST · UTC+9', CN: 'CST · UTC+8', PH: 'PHT · UTC+8' };
const LANG_NAME: Record<Lang, string> = { ko: '한국어', en: 'English', 'zh-CN': '中文' };
const closeDialog = () => { document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click(); };
const badge = { border: '1px solid var(--status-warn)', color: 'var(--status-warn)', borderRadius: 3, padding: '0 4px', fontSize: 11, marginLeft: 'auto' } as const;

export function SettingsPanel({ root }: { root: string | null }) {
  setApiDataset(root); // (the display panel's floors read the data set the frame shows)
  const [sec, setSec] = useState<(typeof SECTIONS)[number]>('region');
  const [where, setWhere] = useState(() => { try { return localStorage.getItem('anda.baro.where') ?? ''; } catch { return ''; } });
  const [plate, setPlateS] = useState(() => Object.fromEntries(PLATE_CARDS.map((c) => [c, plateOn(c)])) as Record<PlateCard, boolean>);
  const [animSafe, setAnimSafeS] = useState(animSafeOn); // (검토 S8-8 R-5 나 7: the floor's switch — off at first)
  const [s, setS] = useState<AppSettings | null>(null);
  useEffect(() => { void api.settings().then(setS).catch(() => setS(null)); }, []);
  const [dss, setDss] = useState<DatasetInfo[] | null>(null);
  useEffect(() => { void api.datasets().then(setDss).catch(() => setDss(null)); }, []);
  const putWhere = (v: string) => { setWhere(v); try { if (v) localStorage.setItem('anda.baro.where', v); else localStorage.removeItem('anda.baro.where'); } catch { /* the browser's own */ } window.dispatchEvent(new Event(WHERE_EVENT)); };
  const crit: [string, string | number][] = s ? [['roll_gap_minutes_db', s.roll_gap_minutes_db], ['roll_in_progress_minutes', s.roll_in_progress_minutes], ['datum_n', s.datum_n], ['t_min', s.t_min], ['t_weak', s.t_weak],
    ...Object.entries(s.labels ?? {}).slice(0, 12).map(([k, v]) => [`labels.${k}`, v] as [string, number])] : [];
  return (
    <div className="baro-old baro-modal" data-testid="setp" style={{ width: 'min(1100px, 88cqw)', color: 'var(--text-1)' }}>
      <div className="row" style={{ padding: '4px 0 12px', alignItems: 'baseline', gap: 12 }}>
        <span style={{ flex: 1 }} /><span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.setp.sub')}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 20, borderTop: '1px solid var(--stroke-1)', paddingTop: 12 }}>
      <nav className="row" role="tablist" aria-orientation="vertical" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
        {SECTIONS.map((k) => <button key={k} type="button" role="tab" aria-selected={sec === k} data-testid={`setp-${k}`} className={`core-btn t-body${sec === k ? ' on' : ''}`} style={{ display: 'flex', alignItems: 'center', height: 40, textAlign: 'left' }} onClick={() => setSec(k)}>
          {t(`baro.setp.${k}`)}{SHARED.has(k) && <span style={badge}>{t('baro.setp.all')}</span>}</button>)}
        <button type="button" className="core-btn t-body" data-testid="setp-defaults" style={{ marginTop: 12, height: 40, textAlign: 'left' }} onClick={() => { for (const k of PC_KEYS) { try { localStorage.removeItem(k); } catch { /* */ } } putWhere(''); }}>{t('baro.setp.defaults')}</button>
      </nav>
      <div style={{ minHeight: 320 }}>
        {sec === 'region' && <div data-testid="setp-region-body" style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: '14px 12px', alignItems: 'center' }}>
          <span className="t-body" style={{ fontWeight: 600 }}>{t('baro.setp.lang')}</span>
          <div className="row" style={{ gap: 8 }} role="group" aria-label={t('baro.setp.lang')}>
            {LANGS.map((l) => <button key={l} type="button" data-testid={`setp-lang-${l}`} aria-pressed={lang() === l} className={`core-btn t-body${lang() === l ? ' on' : ''}`} style={{ height: 36, padding: '0 14px' }}
              onClick={() => { if (lang() !== l) { setLang(l); location.reload(); } }}>{LANG_NAME[l]}</button>)}
            <span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.setp.langReload')}</span>
          </div>
          <span className="t-body" style={{ fontWeight: 600 }}>{t('baro.setp.where')}</span>
          <div className="row" style={{ gap: 10, alignItems: 'center' }}>
            <select className="core-input t-body" data-testid="setp-where" value={where} onChange={(e) => putWhere(e.target.value)} style={{ height: 36, minWidth: 220 }}>
              <option value="">{t('baro.setp.whereAuto', { c: `${countryName(myCountry())}`, tz: myTz() })}</option>{['KR', 'CN', 'PH'].map((c) => <option key={c} value={c}>{`${countryName(c)} (${ZONES[c]})`}</option>)}
            </select>
            <span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.setp.whereNote')}</span>
          </div>
          <span className="t-body" style={{ fontWeight: 600 }}>{t('baro.setp.cardPlate')}</span>
          <div className="row" style={{ gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            {PLATE_CARDS.map((c) => <label key={c} className="row" style={{ gap: 6, alignItems: 'center' }}>
              <input type="checkbox" data-testid={`setp-card-plate-${c}`} checked={plate[c]} onChange={(e) => { setPlate(c, e.target.checked); setPlateS((p) => ({ ...p, [c]: e.target.checked })); }} />
              <span className="t-body">{t(`baro.setp.cardPlate.${c}`)}</span></label>)}
            <span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.setp.cardPlateNote')}</span>
          </div>
          <span className="t-body" style={{ fontWeight: 600, alignSelf: 'start' }}>{t('baro.setp.time')}</span>
          <div className="small" data-testid="setp-time" style={{ color: 'var(--text-2)' }}>{t('baro.setp.timeSite')}</div>
          <div style={{ gridColumn: '1 / -1', border: '1px solid var(--stroke-2)', borderRadius: 6, padding: '10px 14px' }} data-testid="setp-where-help">
            <div className="t-body" style={{ fontWeight: 600, marginBottom: 4 }}>{t('baro.setp.whereHelpTitle')}</div>
            <div className="small" style={{ color: 'var(--text-2)' }}>{t('baro.setp.whereHelp')}</div>
          </div>
        </div>}
        {sec === 'gfx' && <div data-testid="setp-gfx-body" style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '14px 12px', alignItems: 'center' }}>
          <span className="t-body" style={{ fontWeight: 600 }}>{t('baro.setp.animGpu')}</span>
          <label className="row" style={{ gap: 6, alignItems: 'center' }}>
            <input type="checkbox" data-testid="setp-anim-gpu" checked={!animSafe} onChange={(e) => { setAnimSafe(!e.target.checked); setAnimSafeS(!e.target.checked); }} />{/* (U-214: GPU — off at first) */}
            <span className="small" style={{ color: 'var(--text-2)' }}>{t('baro.setp.animGpuNote')}</span></label>
          <span className="t-body" style={{ fontWeight: 600 }}>{t('baro.setp.gfxGl')}</span>
          <span className="small" data-testid="gfx-renderer" style={{ color: isSoftwareRenderer(rendererName()) ? 'var(--status-warn)' : 'var(--text-2)' }}>{t('baro.setp.gl', { name: rendererName() ?? '—' })}{isSoftwareRenderer(rendererName()) ? t('baro.setp.glSoft') : ''}</span>
        </div>}
        {sec === 'criteria' && <div data-testid="setp-criteria-body" className="small">
          <div style={{ color: 'var(--text-2)', marginBottom: 6 }}>{t('baro.setp.critNote')}</div>
          <table><tbody>{crit.map(([k, v]) => <tr key={k} data-key={k}><td style={{ padding: '2px 16px 2px 0', color: 'var(--text-2)' }}>{k}</td><td style={{ textAlign: 'right' }}>{String(v)}</td></tr>)}</tbody></table>
        </div>}
        {sec === 'shared' && <div data-testid="setp-shared-body"><div className="small" style={{ color: 'var(--text-2)', marginBottom: 6 }}>{t('baro.setp.sharedNote')}</div><DisplayPanel /><SizesPanel /><AccumulatePanel datasets={dss} /></div>}
        {sec === 'pc' && <div data-testid="setp-pc-body"><About root={root} />
          <div className="small" style={{ color: 'var(--text-2)', marginTop: 6 }}>{t('baro.setp.screen', { w: window.screen.width, h: window.screen.height, r: (window.devicePixelRatio || 1).toFixed(1) })} · <span data-testid="gl-renderer" style={{ color: isSoftwareRenderer(rendererName()) ? 'var(--status-warn)' : undefined }}>{t('baro.setp.gl', { name: rendererName() ?? '—' })}{isSoftwareRenderer(rendererName()) ? t('baro.setp.glSoft') : ''}</span></div></div>}
      </div>
      </div>
      <div className="row" style={{ borderTop: '1px solid var(--stroke-1)', marginTop: 16, paddingTop: 12, alignItems: 'center', gap: 12 }}>
        <span className="small" data-testid="setp-foot" style={{ color: 'var(--text-2)', flex: 1 }}>{t(SHARED.has(sec) ? 'baro.setp.footAll' : 'baro.setp.footPc')}</span>
        <button type="button" className="core-btn t-body" data-testid="setp-close" style={{ height: 40, padding: '0 22px' }} onClick={closeDialog}>{t('baro.setp.close')}</button>
      </div>
    </div>);
}
