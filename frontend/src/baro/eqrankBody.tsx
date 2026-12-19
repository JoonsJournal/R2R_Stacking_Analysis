// 7단계 차례 2 걸음 1 (S7_차례2_걸음0_순위_기여): 설비 순위 — rc8 ②'s '설비 효과 [순위 | 깔때기]' (views/timeline/CompareView's
// Ranking · Funnel) in a window. Nothing computed here: rc8's /compare answer (the equipment effects with their intervals and
// calls, the funnel), its words and colours. The data set whole at first; the explorer's pick · the fence narrow the rows drawn
// (the computation is the data set's — the head says '설비 n / N'). A row · point picked is the window's; a right click is the
// equipment's quick menu (넘기기 ▸ 설비 요약 · 관리도 · 타임라인).
import { BoxRows } from '../lib/box';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import { WinHostContext, type WinHost } from '../lib/winStore';
import { api, currentDataset, setApiDataset, type CompareResult } from '../api';
import { DetailRows } from '../core/frame';
import { useAsync } from '../hooks';
import { LoadState } from '../components/LoadState';
import { CLS_COLOR, Funnel, JUDGED, type Ok } from '../views/timeline/CompareView';
import { niceTicks } from '../views/timeline/rows';
import { fmt } from '../lib/format';
import { askSettings, useOldSettings } from './oldSettings';
import { SettingsSay } from './SettingsSay';
import { MODELFIT } from './modelfit';
import { ClsBar, EqrankHead } from './eqrankHead';
import { EffectBar } from './effectBar';
import { Gauge } from './resultGauge';
import './oldParts.css';

export const EQRANK_OPTIONS: OptionDef[] = [
  { key: 'view', term: 'baro.opt.eqrank.view', scope: 'window', type: 'pick', toolsOne: true, initial: 'rank', calc: false, onTarget: 'keep', place: { tools: 5, menu: true },
    values: [{ id: 'rank', term: 'baro.opt.eqrank.view.rank' }, { id: 'funnel', term: 'baro.opt.eqrank.view.funnel' }] },
  // (상자 · 능선 · 밀도 걸음 3 · §4 자리 4: the ranking's rows as one value or each equipment's final margins as a box — first the box)
  { key: 'shape', term: 'baro.opt.eqrank.shape', scope: 'window', type: 'pick', toolsOne: true, initial: 'boxplot', calc: false, onTarget: 'keep', place: { tools: 6, menu: true },
    values: [{ id: 'onevalue', term: 'baro.opt.eqrank.shape.onevalue' }, { id: 'boxplot', term: 'baro.opt.eqrank.shape.boxplot' }] }, // (ids not 'value' · 'box' — words of core: L-2)
  { key: 'cut', term: 'baro.opt.eqsummary.cut', scope: 'window', type: 'pick', toolsOne: true, initial: 'C', calc: true, onTarget: 'keep', place: { tools: 10, menu: true },
    values: [{ id: 'B', term: 'baro.opt.eqsummary.cut.B' }, { id: 'C', term: 'baro.opt.eqsummary.cut.C' }] },
];

/** 검토 S7-42 §2: the forest in the window's width — rc8's numbers and colours (CompareView.Ranking's), with an axis of round
 *  %p ticks, the 0 line named '전체와 같음', each row's value and interval at its end and the trend arrow beside it (said in
 *  the legend). Rows keep rc8's test ids (cmp-row · data-equip · data-cls). */
function Forest({ r, sel, onPick, width }: { r: Ok; sel: string | null; onPick: (e: string) => void; width: number }) {
  const rows = r.effects, ROW = 18, NAME = 84, END = 210, TOP = 36;
  let lim = 0.5;
  for (const x of rows) for (const v of [x.ci_lo, x.ci_hi]) if (v != null && Math.abs(v) > lim) lim = Math.abs(v);
  const W = Math.max(360, width), x0 = NAME + 6, x1 = W - END;
  const X = (v: number) => x0 + ((v + lim) / (2 * lim)) * (x1 - x0);
  const ticks = niceTicks(-lim, lim, 8);
  const H = TOP + rows.length * ROW + 6;
  return (
    <svg width={W} height={H} role="img" aria-label="설비 효과 순위" data-testid="cmp-ranking" data-width={W}>
      {ticks.map((v) => <g key={v} data-testid="eqrank-tick"><line x1={X(v)} x2={X(v)} y1={TOP - 4} y2={H} stroke="var(--border)" strokeOpacity={v === 0 ? 1 : 0.4} />
        <text x={X(v)} y={TOP - 8} fontSize={10} textAnchor={v === 0 ? 'start' : 'middle'} dx={v === 0 ? -3 : 0} fill={v === 0 ? 'var(--text)' : 'var(--muted)'} data-testid={v === 0 ? 'eqrank-zero' : undefined}>{v === 0 ? '0 = 전체와 같음' : v > 0 ? `+${v}` : v}</text></g>)}{/* (S7-43 §1: the 0's name on the axis row — seen without scrolling) */}
      <text x={x0} y={11} fontSize={10} fill="var(--muted)" data-testid="eqrank-unit">%p — 제품 모델 구성 보정 MARGIN 의 설비 효과(낮을수록 나쁨) · 선 = 95 % 구간</text>
      {rows.map((x, i) => (
        <g key={x.equip} transform={`translate(0,${TOP + i * ROW + ROW / 2})`} style={{ cursor: 'pointer' }} onClick={() => onPick(x.equip)} data-testid="cmp-row" data-equip={x.equip} data-cls={x.cls}>
          <text x={NAME} y={4} fontSize={11} textAnchor="end" fontWeight={x.equip === sel ? 700 : 400} fill="var(--text)">{x.equip}</text>
          <g opacity={x.cls === '표본 적음' ? 0.45 : 1}>
            {x.ci_lo != null && x.ci_hi != null && <line x1={X(x.ci_lo)} x2={X(x.ci_hi)} y1={0} y2={0} stroke={CLS_COLOR[x.cls]} strokeWidth={2} strokeDasharray={x.cls === '표본 적음' ? '3 2' : undefined} />}
            {x.effect != null && <circle cx={X(x.effect)} cy={0} r={x.equip === sel ? 5.5 : 4} fill={x.cls === '표본 적음' ? 'none' : CLS_COLOR[x.cls]} stroke={x.equip === sel ? 'var(--text)' : CLS_COLOR[x.cls]} strokeWidth={x.equip === sel ? 2 : 1} />}
          </g>
          <text x={x1 + 8} y={4} fontSize={10} fill="var(--muted)" data-testid="eqrank-value">{x.cls === '자료 부족' ? `자료 부족 · bar ${x.n_bars}` : x.effect == null ? '' : `${x.effect >= 0 ? '+' : ''}${fmt(x.effect, 2)} (${fmt(x.ci_lo ?? NaN, 2)} ~ ${fmt(x.ci_hi ?? NaN, 2)}) · ${x.cls}`}
            {x.trend === '악화' ? ' ↘' : x.trend === '개선' ? ' ↗' : ''}</text>
          <title>{x.cls === '자료 부족' ? `${x.equip} · 자료 부족 · bar ${x.n_bars} · 롤 ${x.n_rolls}` : `${x.equip} · ${x.cls} · 효과 ${fmt(x.effect ?? NaN, 2)} %p (보정 전 ${fmt(x.raw ?? NaN, 2)}) · bar ${x.n_bars} · 롤 ${x.n_rolls}${x.q != null ? ` · q ${fmt(x.q, 3)}` : ''}${x.trend === '악화' || x.trend === '개선' ? ` · 날짜 추세 ${x.trend}` : ''}`}</title>
        </g>))}
    </svg>
  );
}

/** rc8's answer narrowed to the equipment drawn (the effects and the funnel's points; the funnel's limits stay the data set's). */
export function narrow(r: Ok, keep: ReadonlySet<string> | null): Ok {
  if (!keep) return r;
  return { ...r, effects: r.effects.filter((e) => keep.has(e.equip)), funnel: { ...r.funnel, points: r.funnel.points.filter((p) => keep.has(p.equip)) } };
}

/** rc5 #3: one answer per data set × cut for the body and the detail pane's parts (the server's /compare — asked once). */
const ASKED = new Map<string, Promise<CompareResult>>();
export function compareOnce(root: string, cut: string): Promise<CompareResult> {
  const k = `${root}|${cut}`;
  let x = ASKED.get(k);
  if (!x) { if (root && currentDataset() !== root) setApiDataset(root); x = api.compare(cut); // (the asked data set — the grids call it too, rc5 #6)
    x.catch(() => ASKED.delete(k)); ASKED.set(k, x); if (ASKED.size > 4) ASKED.delete(ASKED.keys().next().value as string); }
  return x;
}

function Rank({ cut, view, shape = 'value', keep, picked, onPick, onMenu, onCount, width }: { cut: 'B' | 'C'; view: 'rank' | 'funnel'; shape?: 'value' | 'box'; keep: ReadonlySet<string> | null; picked: string | null; width: number;
  onPick: (e: string) => void; onMenu: (e: string, x: number, y: number) => void; onCount: (shown: number, all: number) => void }) {
  const [r, err, , retry] = useAsync(() => compareOnce(currentDataset() ?? '', cut), [cut]);
  const ok = r && r.available ? (r as Ok) : null;
  const shown = useMemo(() => (ok ? narrow(ok, keep) : null), [ok, keep]);
  useEffect(() => { if (ok && shown) onCount(shown.effects.length, ok.effects.length); }, [ok, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <LoadState err={err} onRetry={retry} label="설비 비교를 계산하는 중…" />;
  if (!r.available) return <div className="panel empty" data-testid="cmp-none">{r.note}</div>;
  const s = shown!;
  return (
    <div data-testid="eqrank-panel" data-n={s.effects.length} data-view={view}
      onContextMenu={(e) => { const g = (e.target as Element).closest('[data-equip]'); if (!g) return; e.preventDefault(); onMenu(g.getAttribute('data-equip')!, e.clientX, e.clientY); }}>
      <EqrankHead r={ok!} />{/* (rc10 #7 · U-187: the summary sentence as its numbers' pictures — the sentence behind 자세히) */}
      {s.effects.length > 0 && !s.effects.some((e) => JUDGED.has(e.cls)) && (
        <div className="small warn-txt" data-testid="cmp-few">판정한 설비 없음 — 판정은 설비마다 bar {ok!.levels?.judge_min_bars ?? 50}개·롤 {ok!.levels?.judge_min_rolls ?? 5}개 이상(대개 1~2주치 데이터)에서 합니다.
          {s.effects.some((e) => e.cls === '표본 적음') ? ' 흐린 점은 표본 적음 — 값과 CI 만 보이고 판정하지 않습니다.' : ''}</div>)}
      {ok!.levels && <div className="small muted" data-testid="cmp-levels">{['문제', '보통', '우수', '표본 적음', '자료 부족'].map((k) => `${k} ${ok!.levels!.counts[k] ?? 0}`).join(' · ')}</div>}
      <div className="row small muted" style={{ gap: 8, margin: '2px 0 4px' }} data-testid="eqrank-legend">{/* (S7-43 §1: above the drawing — seen without scrolling) */}
        {Object.entries(CLS_COLOR).map(([k, c]) => <span key={k}><span style={{ display: 'inline-block', width: 10, height: 10, background: c, borderRadius: 2 }} /> {k}</span>)}
        {view === 'rank' && <span data-testid="eqrank-trend-legend">↘ 날짜 추세 악화 · ↗ 개선(설비 요약의 날짜 추세)</span>}
      </div>
      {view === 'rank' && shape === 'box' && s.effects.some((e) => e.sum) ? <>
        <div className="small muted" data-testid="eqrank-box-unit">{t('baro.eqrank.boxUnit')}</div>
        <BoxRows rows={s.effects.map((e) => ({ key: e.equip, label: e.equip, sum: e.sum ?? undefined, ...(CLS_COLOR[e.cls] ? { mark: { color: CLS_COLOR[e.cls], word: e.cls } } : {}) }))} width={Math.max(360, width)} rowH={22} labelW={84} testid="cmp-ranking" onRow={onPick} />
      </> : view === 'rank' ? <Forest r={s} sel={picked} onPick={onPick} width={width} /> : <Funnel r={s} sel={picked} onPick={onPick} cut={cut} />}
    </div>
  );
}

/** REVIEW S8-24 §4 (1201c E3): the one model the pick resolves to — the units' model marks (an equipment × model · a roll) all of
 *  one model; else null (the data set whole · several models · equipments only). */
export function oneModelOf(units: BodyProps['resolved']['units']): string | null {
  const ms = new Set<string>();
  for (const u of units) for (const r of [...u.marks, ...u.from]) if (r.kind === 'product' || r.kind === 'roll') { const m = r.id.split('|')[1]; if (m) ms.add(m); }
  if (ms.size !== 1 || units.some((u) => !u.marks.length && !u.from.some((f) => f.kind === 'product' || f.kind === 'roll'))) return null;
  return [...ms][0];
}

export function EqrankBody({ lead, resolved, opt, tip, menu, report, open, view: wv }: BodyProps) {
  const th = theme();
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqKey = whole ? '' : resolved.units.map((u) => u.ref.id).join(',');
  const keep = useMemo(() => (eqKey ? new Set(eqKey.split(',')) : null), [eqKey]);
  const cut = opt.cut === 'B' ? 'B' : 'C', view = opt.view === 'funnel' ? 'funnel' : 'rank';
  const tipR = useRef(tip); tipR.current = tip;
  const host = useMemo<WinHost>(() => ({ tip: (l, x, y) => tipR.current(l, x, y), w: (key, sl) => t(key, sl), layers: true }), []);
  // (rc5 #3: the equipment pressed is the window's view — the detail pane's '선택 항목' reads it)
  const picked = (wv.get('eqrank.picked') as string | null | undefined) ?? null;
  const setPicked = (v: string | null) => wv.set('eqrank.picked', v);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [count, setCount] = useState({ shown: 0, all: 0 });
  useEffect(() => { report?.({ line: count.all && count.shown < count.all ? t('baro.eqtimeline.line.shown', { a: count.shown, b: count.all }) : null }); }, [count.shown, count.all, resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const model = whole ? null : oneModelOf(resolved.units);
  const settings = useOldSettings();
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setWidth(el.clientWidth - 24)); ro.observe(el); return () => ro.disconnect(); }, [settings.k]); // (the box exists once the settings are ready)
  if (settings.k !== 'ready') return <SettingsSay st={settings} retry={() => askSettings()} />;
  if (root && currentDataset() !== root) setApiDataset(root);
  return (
    <div ref={box} className="baro-eqrank-body baro-old" data-testid="eqrank-body" data-ds={root} data-cut={cut} data-picked={picked ?? ''} style={{ position: 'absolute', inset: 0, overflow: 'auto', scrollbarGutter: 'stable' /* (검토 S7-88 §2-1: the bar's room always kept — the width measured never moves when a bar comes) */, padding: 8 }}>
      {/* (REVIEW S8-24 §4: the ranking's basis said — a model filtered here is not 'that model only'; the way to it beside) */}
      <div className="row t-body" data-testid="eqrank-basis" data-model={model ?? ''} style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
        <span>{t('baro.eqrank.basis', { n: count.shown, N: count.all })}</span>
        {MODELFIT.on && model && open && <button type="button" className="core-link t-body" data-testid="eqrank-to-modelfit" title={t('baro.eqrank.toModelfitTip', { model })}
          onClick={() => open('modelfit')}>{t('baro.eqrank.toModelfit')}</button>}
      </div>
      {root && (
        <MemoryRouter key={root} initialEntries={['/equipment?view=compare']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <PaintProvider value={paint}><WinHostContext.Provider value={host}>
            <Rank cut={cut} view={view} shape={opt.shape === 'onevalue' ? 'value' : 'box'} keep={keep} picked={picked} onPick={(e) => { const off = picked === e; setPicked(off ? null : e); lead?.(off ? null : { root, kind: 'eq', id: e }); }}
              width={width} onMenu={(e, x, y) => menu({ root, kind: 'eq', id: e }, x, y)} onCount={(shown, all) => setCount((c) => (c.shown === shown && c.all === all ? c : { shown, all }))} />
          </WinHostContext.Provider></PaintProvider>
        </MemoryRouter>
      )}
    </div>
  );
}

/** rc5 #3 (S7_설비원인 §1 — 설비 순위의 세 탭): the body's answer (compareOnce — the same one). */
function useRank(p: BodyProps): Ok | null {
  const root = p.resolved.units[0]?.ref.root ?? '';
  const cut = p.opt.cut === 'B' ? 'B' : 'C';
  const [r] = useAsync(() => (root ? compareOnce(root, cut) : Promise.resolve(null)), [root, cut]);
  return r && r.available ? (r as Ok) : null;
}
/** '선택 항목': the pressed equipment's line of the ranking — its class · effect (95 %) · q · the share under the cut · its data · trend. */
export function EqrankPicked(p: BodyProps) {
  const r = useRank(p);
  const eq = (p.view.get('eqrank.picked') as string | null | undefined) ?? null;
  if (!r) return null;
  const x = eq ? r.effects.find((e) => e.equip === eq) : null;
  if (!x) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="eqrank-picked" data-eq="">{t('baro.eqrank.pickHint')}</div>;
  const f = (v: number | null | undefined, n = 2) => (v == null ? '–' : fmt(v, n));
  const at = [...r.effects].filter((e) => e.effect != null).sort((a, b) => (a.effect ?? 0) - (b.effect ?? 0)).findIndex((e) => e.equip === x.equip);
  const rows: [string, string][] = [ // (rc10 #14: class · effect (q) · the share under the cut are the pictures above)
    ...(at >= 0 ? [[t('baro.eqrank.p.at'), t('baro.eqrank.p.atv', { a: at + 1, b: r.effects.filter((e) => e.effect != null).length })] as [string, string]] : []),
    [t('baro.eqcand.p.n'), t('baro.eqcand.p.nv', { b: x.n_bars, r: x.n_rolls })],
    ...(x.trend ? [[t('baro.eqrank.p.trend'), x.trend] as [string, string]] : []),
  ];
  return <div data-testid="eqrank-picked" data-eq={x.equip}><DetailRows rows={[[t('baro.ed.eq'), x.equip]]} />
    <EffectBar e={x} id="eqrank-pick-eff" extra={x.q != null ? `q ${f(x.q, 3)}` : ''} />
    {x.bad_ratio != null && <Gauge a={x.bad_ratio} b={Math.max(2, x.bad_ratio)} mark={1} label={t('baro.eqcand.p.bad')} value={`${f(x.bad_ratio, 2)}${t('baro.eqcand.p.badX')}`} tip={t('baro.eqcand.p.badTip')} testid="eqrank-pick-bad" />}
    <DetailRows rows={rows} /></div>;
}
/** '결과': the classes as one stacked bar (rc10 #9 · the counts in its balloons) · the data in one line · rc8's one-line summary behind 자세히. */
export function EqrankResult(p: BodyProps) {
  const r = useRank(p);
  if (!r) return null;
  const rows: [string, string][] = [[t('baro.relation.r.data'), t('baro.eqrank.r.datav', { b: r.n_bars, e: r.n_equipments, ng: r.n_ng })]];
  return <div data-testid="eqrank-result" data-n={r.effects.length}><ClsBar effects={r.effects} colors={CLS_COLOR} /><DetailRows rows={rows} />
    {r.summary && <details data-testid="eqrank-result-more" style={{ margin: '2px 12px' }}><summary className="t-label" style={{ cursor: 'pointer' }}>{t('baro.eqrank.more')}</summary>
      <div className="t-body" data-testid="eqrank-result-say">{r.summary}</div></details>}</div>;
}
