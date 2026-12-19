// 7단계 차례 3 걸음 4 (S7_차례3_걸음4_걸음0_설비요약 · 검토 S7-38 §3): 설비 요약 — rc8's ② 설비 진단 (views/timeline/
// CompareView's Diagnosis) in a window, one equipment at a time (paged — PageDown · PageUp over the picked ones). Nothing
// computed here: the same answers as rc8's panel (/compare/equip · /cam-lead · /whatif-equip), its parts in its order. In a
// window the panel's own head (설비 진단 — EQ · ✕ · ③ 에서 이 설비 보기) is the window's (head · close · 넘기기 ▸).
import { useEffect, useMemo, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { api, currentDataset, setApiDataset, type CompareEffect } from '../api';
import { useAsync } from '../hooks';
import { DetailRows } from '../core/frame';
import { fmt } from '../lib/format';
import { CLS_COLOR, Diagnosis } from '../views/timeline/CompareView';
import { ciHalf, ciX } from './headPics';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import './oldParts.css';

/** [B | C] — rc8 ②'s buttons (C at first); the frame's tool row (this window has no rc8 tool row — one row). */
export const EQSUMMARY_OPTIONS: OptionDef[] = [
  { key: 'cut', term: 'baro.opt.eqsummary.cut', scope: 'window', type: 'pick', toolsOne: true, initial: 'C', calc: true, onTarget: 'keep', place: { tools: 5, menu: true },
    values: [{ id: 'B', term: 'baro.opt.eqsummary.cut.B' }, { id: 'C', term: 'baro.opt.eqsummary.cut.C' }] },
];

export function EqsummaryBody({ resolved, tip, opt }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const ref = resolved.units[0]?.ref ?? null;
  const root = ref?.root ?? '';
  const eq = ref?.kind === 'eq' ? ref.id : null;
  const cut = opt.cut === 'B' ? 'B' : 'C';
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true }), []);
  const settings = useOldSettings();
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (!eq) return <div className="small muted" data-testid="eqsummary-none" style={{ padding: 12 }}>{t('baro.eqsummary.none')}</div>;
  if (root && currentDataset() !== root) setApiDataset(root); // (rc8's parts ask with the viewer's data set — the window's root)
  return (
    <div className="baro-eqsummary-body baro-old" data-testid="eqsummary-body" data-ds={root} data-eq={eq} data-cut={cut} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      <MemoryRouter key={root} initialEntries={['/equipment?view=compare']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PaintProvider value={paint}><WinHostContext.Provider value={host}>
          <Diagnosis key={`${eq}|${cut}`} eq={eq} cut={cut} onClose={() => {}} />
        </WinHostContext.Provider></PaintProvider>
      </MemoryRouter>
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 설비 요약의 세 탭): rc8's panel has nothing to press — '선택 항목' says so. */
export function EqsummaryPicked() {
  return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqsummary-picked">{t('baro.eqsummary.pickNone')}</div>;
}
/** '결과': rc8's own answer for the equipment in view (/compare/equip — the panel's; the server keeps it): its conclusion ·
 *  class · effect (95 %) · data · date trend. */
export function EqsummaryResult(p: BodyProps) {
  const ref = p.resolved.units[0]?.ref ?? null;
  const root = ref?.root ?? '', eq = ref?.kind === 'eq' ? ref.id : null, cut = p.opt.cut === 'B' ? 'B' : 'C';
  const [r] = useAsync(() => { if (!eq) return Promise.resolve(null); if (root && currentDataset() !== root) setApiDataset(root); return api.compareEquip(eq, cut); }, [root, eq, cut]);
  if (!eq || !r) return null;
  if (!r.available) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqsummary-result" data-eq={eq}>{r.note}</div>;
  const e = r.effect;
  const rows: [string, string][] = [[t('baro.ed.eq'), eq], [t('baro.eqsummary.r.say'), r.conclusion]];
  const after: [string, string][] = [
    [t('baro.relation.r.data'), `bar ${r.n_bars}`],
    ...(r.trend ? [[t('baro.eqrank.p.trend'), r.trend.call] as [string, string]] : []),
  ];
  return <div data-testid="eqsummary-result" data-eq={eq}><DetailRows rows={rows} />{e && <EffectBar e={e} />}<DetailRows rows={after} /></div>;
}

const EX = 8, EH = 22; // (rc10 #8: the bar's side room · its height — its width follows the pane)

/** rc10 #8 (U-187): the conclusion's effect as one interval bar under it — the axis centred on 0 (a tick = 0 · 전체와 같음) · the
 *  line = the 95 % range (ci_lo ~ ci_hi) · ● = the effect · coloured by the class (rc8 ② 의 CLS_COLOR). One line of numbers. */
function EffectBar({ e }: { e: CompareEffect }) {
  const box = useRef<HTMLDivElement | null>(null), [cw, setCw] = useState(260);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setCw(el.clientWidth)); ro.observe(el); setCw(el.clientWidth); return () => ro.disconnect(); }, []);
  const EW = Math.max(120, Math.min(420, cw - 2 * EX));
  const f = (v: number | null | undefined) => (v == null ? '–' : fmt(v, 2));
  const m = ciHalf([e.effect, e.ci_lo, e.ci_hi]), X = (v: number) => ciX(v, m, EX, EW), c = CLS_COLOR[e.cls] ?? '#9AA3AF';
  return (
    <div ref={box} data-testid="eqsummary-effect" style={{ margin: '2px 12px 6px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', columnGap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <span className="t-label" style={{ color: 'var(--text-2)', whiteSpace: 'nowrap' }}>{t('baro.eqcand.p.effect')}</span>
        <span className="t-body" style={{ whiteSpace: 'nowrap' }}>{e.effect == null ? '–' : `${e.effect >= 0 ? '+' : ''}${f(e.effect)} %p`} <span style={{ color: 'var(--text-2)' }}>({f(e.ci_lo)} ~ {f(e.ci_hi)})</span> · <b style={{ color: c }}>{e.cls}</b></span>
      </div>
      <svg width={EW + 2 * EX} height={EH} data-testid="eqsummary-effect-bar" data-m={m} data-x0={EX} data-w={EW} data-effect={e.effect ?? ''} data-lo={e.ci_lo ?? ''} data-hi={e.ci_hi ?? ''} data-cls={e.cls} style={{ display: 'block' }}>
        <line x1={EX} x2={EX + EW} y1={EH / 2} y2={EH / 2} stroke="currentColor" strokeOpacity={0.15} />
        <line data-testid="eqsummary-effect-zero" x1={X(0)} x2={X(0)} y1={2} y2={EH - 2} stroke="currentColor" strokeOpacity={0.5} />
        {e.ci_lo != null && e.ci_hi != null && <line data-testid="eqsummary-effect-ci" x1={X(e.ci_lo)} x2={X(e.ci_hi)} y1={EH / 2} y2={EH / 2} stroke={c} strokeWidth={3} strokeLinecap="round" />}
        {e.effect != null && <circle data-testid="eqsummary-effect-dot" cx={X(e.effect)} cy={EH / 2} r={5} fill={c} stroke="var(--surface-1)" strokeWidth={1} />}
      </svg>
      <div className="t-label" data-testid="eqsummary-effect-read" style={{ color: 'var(--text-2)' }}>{t('baro.eqsummary.r.read')}</div>
    </div>);
}
