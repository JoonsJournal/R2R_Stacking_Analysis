// ③ Datum 추세 (PLAN roll 3, D-1 ~ D-3 · C2): the chosen rolls' bars in the run chart's order — the Datum's components
// against the epoch's median (이동 MD · CD, 간격, 회전, 홀짝 차) with their change points (dashed) and the bars that
// restarted, followed a pause or had a camera OFF (C2: a change point on such a bar is named); the Datum quality
// rows (흔들림 σ, 초기 기울기, 치우침 β); the first-layer footprint (every bar's Datum square, exaggerated, played in
// order); Datum ↔ shape (a scatter of a component against an index, Spearman); the conclusion in three parts.
// RC5 4: the components as thin rows stacked on the analysis tabs' common bar axis (a bar at the same x as on the FP
// run chart), each with its value ticks and unit, change points dashed, the bars left out grey; the conclusion on top,
// the footprint and the scatter below. A bar: click = chosen (shared with the matrix and the run chart; the state line
// [FP 차트에서 1~20층 보기 | 해제] — no balloon); Shift+click = a second bar → the cameras' Datum move between the two
// (map + pattern). GET /equipments/{eq}/datum-trend.
import { ChartTools } from '../../components/ChartTools';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, type DatumMap, type DatumTrend } from '../../api';
import { BarAxisHead } from '../../components/BarAxisHead';
import { FragmentLine } from '../../components/FragmentLine';
import { LoadState } from '../../components/LoadState';
import { L } from '../../lib/labels';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { outNote, useCardZoom } from '../../lib/cardZoom';
import { ZoomNote } from '../../lib/zoomNote';
import { AXIS_L, AXIS_R, type BarAxis } from '../../lib/barAxis';
import { useAxisNav, useRollAxis } from '../../lib/useRollAxis';
import { fitDomain } from '../../lib/valueFit';
import { barHref } from '../../lib/format';
import { keyName } from '../../lib/interaction';
import { useSessionState } from '../../lib/viewState';
import { barPointMenu, barSpanMenu } from '../../lib/chartMenus';
import { dropBars, setRtCond } from '../../lib/rollTrend';
import { useLinkPointer, useLinkSpanFollow, useWinLink } from '../../lib/winLink';
import { WinRtContext } from '../../lib/winRt';
import { useWinStore, useWinWords, useWinWordsNode } from '../../lib/winStore';
import { PositionLine } from '../../components/PositionLine';
import { useRowHeight } from '../../lib/rowHeight';

/** 5단계 차례 6 걸음 4: what a 2판 window gives — the answers (the frame's store: the trend · the two bars' map), the
 *  scatter's two indexes (the window's options — Q1), the two bars of the move map (the window's view — Q2) and the
 *  footprint's playing (the window's command — Q3); rc8's selects · [▶ 재생] · tools · the state line's buttons are not
 *  drawn there (the frame's tool row and commands). The group's zoom · tool through `useWinStore`, the channels through
 *  `useWinLink`, the condition through `WinRtContext`; the old frame: rc8's own, as they were. */
export type DatumGiven = {
  d: DatumTrend | null; err: string | null; retry: () => void; map: DatumMap | null;
  sx: string; sy: string; pair: [number, number] | null; setPair: (p: [number, number] | null) => void;
  play: number | null; setPlay: (i: number | null) => void;
};

// RC5 4: the rows in this order (전단: no Datum shear component is computed — the row says so, nothing is added)
const CHARTS: [string, string][] = [['translation_md', '이동 MD'], ['translation_cd', '이동 CD'], ['scale_x', '간격 Δx'], ['scale_y', '간격 Δy'],
  ['rotation', '회전 R'], ['shear', '전단'], ['parity_x', '홀짝 차 x'], ['parity_y', '홀짝 차 y']];
const QUAL: [string, string, string][] = [['sigma_um', '흔들림 σ', 'µm'], ['slope_um_per_layer', '초기 기울기', 'µm/층'], ['bias_x_um', '치우침 β x', 'µm'], ['bias_y_um', '치우침 β y', 'µm']];
const INDEX = (): [string, string][] => [['tilt_um_per_layer', L('tilt')], ['scale_profile_um', L('scale_profile')], ['final_margin', '최종 MARGIN']];
/** RC7 3-3: each row's value axis set by hand (Shift + wheel) — none = fitted to the bars shown; [값 맞춤] clears them. */
const VDom = createContext<{ dom: Record<string, [number, number]>; set: (k: string, d: [number, number] | null) => void; clear?: () => void; span?: [string, string] | null;
  onSpan?: (a: string, b: string) => void; menu?: (uid: string, x: number, y: number) => boolean; hasSel?: () => boolean; clearSel?: () => void }>({ dom: {}, set: () => {} }); // (RC7 3-2 · 3-4: drag = bar range, the menu, Esc)

export function RollDatum({ eq, product, rolls, selUid, onBar, onToFp, given }: {
  eq: string; product: string | null; rolls: string[]; selUid?: string | null; onBar?: (uid: string) => void; onToFp?: (uid: string) => void; given?: DatumGiven;
}) {
  const wd = useWinWords(); // (5단계 차례 6 걸음 13: the terms' words in a 2판 window — rc8's in the old frame)
  const wn = useWinWordsNode(); // (a word whose rc8 text was more than one node: the old frame keeps those nodes — not a pixel moves)
  const [d0, err0, , retry0] = useAsync(() => (rolls.length && !given ? api.datumTrend(eq, { product, rolls }) : Promise.resolve(null)), [eq, product, rolls.join(','), !!given]);
  const d = given ? given.d : d0, err = given ? given.err : err0, retry = given ? given.retry : retry0;
  const { axis, box } = useRollAxis(eq, product, rolls);
  const [sx0, setSx] = useSessionState('roll', 'datum.sx', 'translation_md');
  const [sy0, setSy] = useSessionState('roll', 'datum.sy', 'final_margin');
  const sx = given ? given.sx : sx0, sy = given ? given.sy : sy0;
  const [pair0, setPair0] = useState<[number, number] | null>(null);
  const pair = given ? given.pair : pair0, setPair = given ? given.setPair : setPair0;
  const [vdom, setVdom] = useState<Record<string, [number, number]>>({});
  const S = useWinStore(), Lk = useWinLink();
  const rtHost = useContext(WinRtContext); // (the group's condition in a 2판 window — no trend asked here; the old frame: rc8's)
  const setCond = rtHost ? rtHost.set : setRtCond, drop = rtHost ? rtHost.drop : dropBars;
  // (5단계 차례 6 걸음 4: a 2판 window's 전체 범위 · 값 맞춤 — the frame's commands; the old frame: ChartTools' buttons)
  useEffect(() => { Lk.handle({ 'datum.full': () => { S.getState().set({ rollZoom: null }); }, 'datum.valueFit': () => { setVdom({}); } }); }, [Lk, S]);
  const axisTool = S((st) => st.axisTool);
  const [span, setSpan] = useState<[string, string] | null>(null);
  const letGo = useLinkSpanFollow(Lk, span, setSpan); // (RC8 묶음 B · U-7: the one selection's span — let go everywhere)
  const nav = Lk.nav;
  const menuRef = useRef<{ menu: (uid: string, x: number, y: number) => boolean } | null>(null);
  const vdomCtx = useMemo(() => ({ dom: vdom, set: (k: string, v: [number, number] | null) => setVdom((m) => { const n = { ...m }; if (v) n[k] = v; else delete n[k]; return n; }), clear: () => setVdom({}), span,
    onSpan: (a: string, b: string) => { setSpan([a, b]); Lk.choose({ uid: a, span: { bars: [a, b], layers: null } }); },
    menu: (uid: string, x: number, y: number) => menuRef.current?.menu(uid, x, y) ?? false, hasSel: () => !!span, clearSel: () => letGo() }), [vdom, span]); // eslint-disable-line react-hooks/exhaustive-deps -- (letGo: a new function each render, the same act)
  const [balloon, setBalloon] = useState<number | null>(null);
  const [play0, setPlay0] = useState<number | null>(null);
  const play = given ? given.play : play0, setPlay = given ? given.setPlay : setPlay0;
  const [map0] = useAsync(() => (pair && !given ? api.datumMap(eq, { product, rolls, a: pair[0], b: pair[1] }) : Promise.resolve(null)), [eq, product, rolls.join(','), pair?.[0], pair?.[1], !!given]);
  const map = given ? given.map : map0;
  useEffect(() => {  // footprint playback
    if (play == null || !d) return;
    const t = setTimeout(() => setPlay(play + 1 < d.bars.length ? play + 1 : null), 350);
    return () => clearTimeout(t);
  }, [play, d]); // eslint-disable-line react-hooks/exhaustive-deps -- (setPlay: rc8's setter, or the window's — the same act)
  const selIdx = useMemo(() => (d && selUid ? d.bars.findIndex((b) => b.uid === selUid) : -1), [d, selUid]);
  if (!rolls.length) return <div className="empty small">{wd('baro.dt.pickRoll', {}, '③ 매트릭스에서 롤을 고르세요')}</div>;
  if (!d || !axis) return <div ref={box}><LoadState err={err} onRetry={retry} label={wd('baro.dt.loading', {}, 'Datum 추세를 계산하는 중…')} compact /></div>;
  if (!d.bars.length) return <div ref={box} className="empty small">{wd('baro.dt.noBars', {}, '이 롤에 bar 가 없습니다')}</div>;
  const n = d.bars.length;
  const pick = (i: number, shift: boolean) => {
    if (shift && selIdx >= 0 && selIdx !== i) { setPair([Math.min(selIdx, i), Math.max(selIdx, i)]); return; }
    onBar?.(d.bars[i].uid);
    setBalloon(i);
    setPair(null);
  };
  const xs = (i: number) => { const sl = axis.slot(d.bars[i]?.uid ?? ''); return sl ? (sl[0] + sl[1]) / 2 : -1e6; }; // a bar's centre on the common axis
  const x0s = (i: number) => axis.slot(d.bars[i]?.uid ?? '')?.[0] ?? -1e6;
  const marks = d.bars.map((b, i) => (b.restart || b.pause_before_min || b.cam_off ? i : -1)).filter((i) => i >= 0);
  const lab = (u: string) => d.bars.find((b) => b.uid === u)?.label ?? u;
  const spanUids = (sp: [string, string]) => { const a = d.bars.findIndex((b) => b.uid === sp[0]), e = d.bars.findIndex((b) => b.uid === sp[1]); return a < 0 || e < 0 ? [] : d.bars.slice(Math.min(a, e), Math.max(a, e) + 1).map((b) => b.uid); };
  const zoomTo = (sp: string[]) => { const ka = axis.index.get(sp[0]), kz = axis.index.get(sp[sp.length - 1]); if (ka != null && kz != null) S.getState().set({ rollZoom: [ka, kz + 1] }); };
  menuRef.current = { menu: (uid, x, y) => {  // RC7 3-4 (lib/chartMenus): in the span its menu, outside it let go, nothing chosen the bar's
    if (span) {
      const sp = spanUids(span);
      if (!sp.includes(uid)) { letGo(); return true; }
      Lk.menu({ uid, ...barSpanMenu({ first: lab(sp[0]), last: lab(sp[sp.length - 1]), n: sp.length, open: () => nav(barHref(sp[0])), zoom: () => zoomTo(sp), clear: () => letGo(),
        only: () => { setCond({ only: sp, drop: [] }); letGo(); }, drop: () => { drop(sp); letGo(); } }, x, y, 'datum') });
      return true;
    }
    Lk.menu({ uid, ...barPointMenu({ label: lab(uid), open: () => (Lk.look ? Lk.look(uid) : nav(barHref(uid))), fit: () => setVdom({}), full: () => S.getState().set({ rollZoom: null }) }, x, y, 'datum') });
    return true;
  } };
  return (
    <div className="datum-trend" data-testid="datum-trend" data-bars={n} ref={box}>
      <PositionLine eq={eq} product={product} rolls={rolls} testid="datum-position" />
      {d.conclusion.fragments ? <FragmentLine frags={d.conclusion.fragments} testid="datum-conclusion"
        onLink={(l) => { const i = d.bars.findIndex((b) => b.uid === l.bar); if (i >= 0) pick(i, false); }} /> : <div className="small chain-conclusion" data-testid="datum-conclusion">
        {(['move', 'stability', 'effect'] as const).map((k) => {
          const p = d.conclusion[k];
          const bar = k === 'move' ? d.conclusion.move.bar : k === 'stability' ? d.conclusion.stability.bars[0] ?? null : null;
          return (
            <span key={k} className={bar != null ? 'link' : undefined} data-testid={`datum-conc-${k}`} style={{ cursor: bar != null ? 'pointer' : undefined, marginRight: 8 }}
              onClick={() => { if (bar != null) pick(bar, false); }}>{p.text}</span>
          );
        })}
      </div>}
      <div className="row small chart-sel" style={{ minHeight: 30 }}>  {/* the state line (RC5 2.3: no balloon) — its room kept, so a choice never moves the rows */}
        {span && (<span className="row" style={{ gap: 6 }} data-testid="datum-span">{wn('baro.dt.sel', {}, '선택: ')}<b>{lab(spanUids(span)[0] ?? span[0])} ~ {lab(spanUids(span).slice(-1)[0] ?? span[1])}</b> {wn('baro.dt.count', { n: spanUids(span).length }, <>({spanUids(span).length}개)</>)}
          <button type="button" className="btn sm" data-testid="datum-span-bar" onClick={() => nav(barHref(spanUids(span)[0] ?? span[0]))}>{wd('baro.dt.openBar', {}, 'Bar 보기에서 열기')}</button>
          <button type="button" className="btn sm" data-testid="datum-span-zoom" onClick={() => zoomTo(spanUids(span))}>{wd('baro.dt.zoomSpan', {}, '이 구간 확대')}</button>
          <button type="button" className="btn sm" aria-label="선택 해제" data-testid="datum-span-clear" onClick={() => letGo()}>해제</button></span>)}
        {!given && balloon != null && d.bars[balloon] && (<span className="row" style={{ gap: 6 }} data-testid="datum-balloon">
          {wn('baro.dt.sel', {}, '선택: ')}<b>{d.bars[balloon].label}</b>
          <button type="button" className="btn sm" data-testid="datum-to-fp" onClick={() => onToFp?.(d.bars[balloon].uid)}>{wd('baro.dt.toFp', {}, 'FP 차트에서 1~20층 보기')}</button>
          <button type="button" className="btn sm" aria-label="선택 해제" onClick={() => setBalloon(null)}>해제</button>
        </span>)}
      </div>
      <div className="small panel-title">{wd('baro.dt.title', {}, '성분 추세 (bar 순서, 롤 중앙값 기준) · Datum 품질 (bar 마다)')}
        {!given && <span className="muted" style={{ fontWeight: 400 }} data-testid="datum-hint"> · 휠 = 페이지 · {keyName()}+휠 = 확대 · Shift+휠 = 그 줄의 값 축 · Shift+끌기 = 이동 · 클릭 = 선택 (Shift+클릭 = 두 bar 비교) · 두 번 클릭 = ④</span>}
</div>
      {!given && <ChartTools name="datum" tool={axisTool} setTool={(t) => S.getState().set({ axisTool: t })} onFullRange={() => S.getState().set({ rollZoom: null })} onValueFit={() => setVdom({})} noParity />}
      <BarAxisHead axis={axis} selUid={selUid} testid="datum-head" />
      <VDom.Provider value={vdomCtx}>
      <div className="datum-rows" data-testid="datum-rows">
        {CHARTS.map(([k, label]) => (
          <Row key={k} label={wd(`baro.dt.chart.${k}`, {}, label)} v={d.components[k] ?? null} cp={d.change_points[k]} axis={axis} xs={xs} x0s={x0s} bars={d.bars} sel={selIdx} marks={marks} onPick={pick}
            testid={`datum-chart-${k}`} unit="µm" out={d.bars.map((b, i) => b.ng || b.restart || (d.outliers?.[k] ?? []).includes(i))} why={(i) => d.bars[i].excluded ?? null} />))}
        {QUAL.map(([k, label, unit]) => (
          <Row key={k} label={wd(`baro.dt.q.${k}`, {}, label)} v={d.quality[k] ?? null} axis={axis} xs={xs} x0s={x0s} bars={d.bars} sel={selIdx} marks={marks} onPick={pick} testid={`datum-q-${k}`} unit={unit} quality />))}
      </div>
      </VDom.Provider>
      <div className="row" style={{ gap: 16, alignItems: 'flex-start', marginTop: 6, flexWrap: 'wrap' }}>
        <div>
          <div className="row small" style={{ gap: 6 }}>
            <span className="panel-title">{wd('baro.dt.footprint', {}, '첫 층 발자국')}</span>
            {!given && <button type="button" className="btn sm" data-testid="datum-play" onClick={() => setPlay(play == null ? 0 : null)}>{play == null ? '▶ 재생' : '■ 멈춤'}</button>}
          </div>
          <Footprint d={d} cur={play ?? (selIdx >= 0 ? selIdx : null)} />
          {pair && (
            <div className="small" data-testid="datum-map">
              <b>{d.bars[pair[0]].label} → {d.bars[pair[1]].label}</b>{wn('baro.dt.camMoveAfter', {}, ' 카메라 Datum 이동')}
              {map ? <MoveMap cams={map.cams} /> : ' …'}
              {map && <div>{wn('baro.dt.shape', {}, '모양: ')}{map.pattern}{map.pattern_cam ? ` (${map.pattern_cam})` : ''}</div>}
            </div>
          )}
          {!pair && <div className="small muted">{wd('baro.dt.pairHint', {}, 'bar 를 고른 뒤 Shift+클릭으로 다른 bar 를 고르면 두 bar 사이 카메라 Datum 이동')}</div>}
        </div>
        <div>
      <div className="row small" style={{ gap: 6, marginTop: 6 }}>
        <span className="panel-title">{wd('baro.dt.scatterTitle', {}, 'Datum ↔ 형상·마진')}</span>
        {!given && <select className="select sm" aria-label="가로 (Datum 성분)" value={sx} onChange={(e) => setSx(e.target.value)}>
          {CHARTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        {!given && <select className="select sm" aria-label="세로 (지수)" data-testid="datum-scatter-y" value={sy} onChange={(e) => setSy(e.target.value)}>
          {INDEX().map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        {(() => {
          const r = d.relation.find((x) => x.component === sx && x.index === sy);
          return <span data-testid="datum-rho">{wn('baro.dt.rho', { rho: r?.rho == null ? '–' : fmt(r.rho, 2), lag: r?.rho_lag1 == null ? '–' : fmt(r.rho_lag1, 2), n: r?.n ?? 0 }, <>순위 상관 {r?.rho == null ? '–' : fmt(r.rho, 2)} · 다음 bar {r?.rho_lag1 == null ? '–' : fmt(r.rho_lag1, 2)} (bar {r?.n ?? 0}개)</>)}</span>;
        })()}
      </div>
      <Scatter x={d.components[sx] ?? []} y={d.indices[sy] ?? []} sel={selIdx} onPick={pick} />
        </div>
      </div>
    </div>
  );
}

function Row({ label, v, cp, axis, xs, x0s, bars, sel, marks, onPick, testid, unit = '', out, why, quality = false }: {
  label: string; v: (number | null)[] | null; cp?: { starts: number[]; means: number[] }; axis: BarAxis; xs: (i: number) => number; x0s: (i: number) => number;
  bars: DatumTrend['bars']; sel: number; marks: number[]; onPick: (i: number, shift: boolean) => void; testid: string;
  unit?: string; out?: boolean[]; why?: (i: number) => string | null; quality?: boolean; // fix 17: bars left out of the change points (grey)
}) {
  const wd = useWinWords();
  const ROW_H = useRowHeight(); // (RC8 U-10: the FP run chart's row height)
  const Lk = useWinLink(), nav = Lk.nav;
  const svgEl = useRef<SVGSVGElement | null>(null);
  // RC5 2.5: the common axis' controls — click = that bar chosen, double click = ④, the zoom key + wheel = the shared zoom
  const vd = useContext(VDom), manual = vd.dom[testid] ?? null, WS = useWinStore();
  const domRef = useRef<{ lo: number; hi: number }>({ lo: 0, hi: 1 }); // (this row's value axis as drawn — Shift + wheel zooms it about the mouse)
  const { ref: navRef } = useAxisNav(axis, 'datum', () => (svgEl.current?.getBoundingClientRect().left ?? 0) + AXIS_L, {
    onPick: (u) => { const i = bars.findIndex((b) => b.uid === u); if (i >= 0) onPick(i, false); }, onOpen: (u) => (Lk.look ? Lk.look(u) : nav(barHref(u))), onSpan: (a, b) => vd.onSpan?.(a, b), span: vd.span ?? null }, {
    onContext: (u, x, y) => { const b = axis.bars[Math.max(0, Math.min(axis.bars.length - 1, Math.floor(u)))]; return b ? vd.menu?.(b.uid, x, y) ?? false : false; },
    hasSelection: () => vd.hasSel?.() ?? false, onClear: () => vd.clearSel?.(),
    valueZone: (_t, cx) => { const r = svgEl.current?.getBoundingClientRect(); return !!r && cx - r.left < AXIS_L; }, // (차트 조작 대조표 'Datum 줄' 일부 → 됨)
    onHomeAll: () => { WS.getState().set({ rollZoom: null }); vd.clear?.(); },
    valueAt: (_x, y) => { const r = svgEl.current?.getBoundingClientRect(), { lo, hi } = domRef.current; return r ? lo + ((ROW_H - 6 - (y - r.top)) / (ROW_H - 12)) * (hi - lo) : (lo + hi) / 2; },
    onValueZoom: (f, at) => { const { lo, hi } = domRef.current, c = at ?? (lo + hi) / 2; vd.set(testid, [c - (c - lo) * f, c + (hi - c) * f]); },
  });
  const setSvg = useCallback((el: SVGSVGElement | null) => { svgEl.current = el; navRef(el as unknown as HTMLElement | null); }, [navRef]);
  const W = AXIS_L + axis.plotW + AXIS_R, H = ROW_H;
  const X = (i: number) => AXIS_L + xs(i);
  if (!v) return (  // no such component (전단: the Datum has none computed)
    <svg width={W} height={22} className="datum-spark" data-testid={testid} data-cps={0} role="img" aria-label={label} style={{ display: 'block' }}>
      <text x={2} y={14} fontSize={10} fill="#5B6470">{label}</text><text x={AXIS_L + 4} y={14} fontSize={10} fill="#8A93A0">{wd('baro.dt.noShear', {}, '자료 없음 (Datum 에 전단 성분은 계산하지 않음)')}</text>
    </svg>);
  // RC7 3-3 값 맞춤: the bars shown (the zoom) fill 80 % of the row, as the run chart (a row set by hand: Shift + wheel)
  const vals = v.filter((x, i): x is number => x != null && X(i) >= AXIS_L - 0.5 && X(i) <= W - AXIS_R + 0.5);
  const fd = vals.length ? fitDomain(Math.min(...vals), Math.max(...vals), { fill: 0.8, minSpan: Math.max(1e-6, ...vals.map((x) => Math.abs(x) * 0.02)) }) : null;
  const [lo, hi] = manual ?? fd ?? [-1, 1];
  domRef.current = { lo, hi };
  const ys = (y: number) => H - 6 - ((Math.max(lo, Math.min(hi, y)) - lo) / (hi - lo || 1)) * (H - 12);
  const pts = v.map((y, i) => (y == null || X(i) < AXIS_L ? null : `${X(i)},${ys(y)}`)).filter(Boolean).join(' ');
  const bounds = [0, ...(cp?.starts ?? []), v.length];
  return (
    <svg ref={setSvg} width={W} height={H} className="datum-spark" data-testid={testid} data-cps={cp?.starts.length ?? 0} role="img" aria-label={label} style={{ display: 'block', borderTop: '1px solid var(--border)', touchAction: 'none' }}
      data-bar-x={JSON.stringify(bars.map((b, i) => [b.uid, Math.round((AXIS_L + x0s(i)) * 10) / 10]).filter((x) => (x[1] as number) >= AXIS_L - 0.5))}
      onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), u = axis.u(e.clientX - r.left - AXIS_L), b = axis.bars[Math.floor(u)];
        Lk.setPointer(b && e.clientX - r.left >= AXIS_L ? b.uid : null); }}
      onMouseLeave={() => Lk.setPointer(null)}>
      <text x={2} y={12} fontSize={10} fill={quality ? '#5B6470' : '#1C1F24'} fontWeight={quality ? 400 : 700}>{label}</text>
      <line x1={AXIS_L} x2={W - AXIS_R} y1={ys(0)} y2={ys(0)} stroke="var(--border)" />
      {vd.span && (() => { const a = axis.slot(vd.span[0]), b = axis.slot(vd.span[1]); if (!a || !b) return null; const l = AXIS_L + Math.min(a[0], b[0]), r = AXIS_L + Math.max(a[1], b[1]);
        return <rect x={l} width={Math.max(1, r - l)} y={0} height={H} fill="#1F5FBF" opacity={0.08} data-testid="datum-span-shade" />; })()}
      {vals.length > 0 && <g data-testid="datum-spark-axis" fontSize={8} fill="#8A93A0" textAnchor="end">  {/* fix 16: min · max with the unit */}
        <line x1={AXIS_L - 2} x2={AXIS_L - 2} y1={ys(hi)} y2={ys(lo)} stroke="#C9CED6" />
        <text x={AXIS_L - 4} y={ys(hi) + 3}>{fmt(hi, Math.abs(hi) < 10 ? 2 : 1)}</text>
        <text x={AXIS_L - 4} y={ys(lo) + 3}>{fmt(lo, Math.abs(lo) < 10 ? 2 : 1)}</text>
        <text x={2} y={24} textAnchor="start" fontSize={9}>{unit}</text>
      </g>}
      <DatumHover bars={bars} X={X} H={H} />
      {marks.map((i) => <circle key={`m${i}`} cx={X(i)} cy={H - 3} r={2} fill="#7A4FD0"><title>{wd('baro.dt.mark', {}, '재시작·정지·카메라 OFF')}</title></circle>)}
      {(cp?.starts ?? []).map((s) => <line key={s} x1={AXIS_L + x0s(s)} x2={AXIS_L + x0s(s)} y1={2} y2={H - 2} stroke="#1C1F24" strokeDasharray="3 2" data-testid="datum-cp" />)}
      {cp && cp.means.map((m, j) => (
        <line key={`s${j}`} x1={AXIS_L + x0s(bounds[j])} x2={AXIS_L + (axis.slot(bars[Math.max(bounds[j], bounds[j + 1] - 1)]?.uid ?? '')?.[1] ?? 0)} y1={ys(m)} y2={ys(m)} stroke="#C2410C" strokeWidth={1.5} />))}
      <polyline points={pts} fill="none" stroke="#5B6470" strokeWidth={1} />
      {v.map((y, i) => (y == null || X(i) < AXIS_L ? null : (
        <circle key={i} cx={X(i)} cy={ys(y)} r={i === sel ? 4 : 2.5} fill={i === sel ? '#1F5FBF' : out?.[i] ? '#fff' : '#5B6470'} stroke={out?.[i] ? '#B8BEC7' : undefined}
          style={{ cursor: 'pointer' }} data-testid="datum-pt" data-uid={bars[i]?.uid} data-out={out?.[i] ? 1 : undefined} onClick={(e) => onPick(i, e.shiftKey)}> {/* (the row's controls pick it too — the same bar, no harm) */}
          <title>{`${bars[i]?.label ?? `bar ${i + 1}`}: ${fmt(y, 2)} ${unit}${out?.[i] ? wd('baro.dt.out', { why: why?.(i) ?? '' }, ` — 변화점·결론에서 제외 (${why?.(i) ?? ''})`) : ''}`}</title></circle>)))}
    </svg>
  );
}

function Footprint({ d, cur }: { d: DatumTrend; cur: number | null }) {
  const wd = useWinWords(), wn = useWinWordsNode();
  const S = 200, c = S / 2, half = 60;
  const D = d.bars.map((_, i) => d.datum.odd[i].map((o, j) => [((o[0] ?? 0) + (d.datum.even[i][j][0] ?? 0)) / 2, ((o[1] ?? 0) + (d.datum.even[i][j][1] ?? 0)) / 2]));
  const m = d.cams.map((_, j) => [median(D.map((r) => r[j][0])), median(D.map((r) => r[j][1]))]);
  const dev = D.map((r) => r.map(([x, y], j) => [x - m[j][0], y - m[j][1]]));
  // fix 14: the largest move (90th percentile, outlying bars aside) ≈ 15 % of the square's width
  const keep = d.bars.map((b) => !b.ng && !b.restart && !b.excluded);
  const mags = dev.flatMap((r, i) => (keep[i] ? r.map(([x, y]) => Math.hypot(x, y)) : [])).filter(Number.isFinite).sort((a, b) => a - b);
  const big = Math.max(1e-6, mags.length ? mags[Math.min(mags.length - 1, Math.floor(0.9 * mags.length))] : 0);
  const k = (0.15 * 2 * half) / big;
  const corner = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const poly = (i: number) => dev[i].slice(0, 4).map(([x, y], j) => `${c + corner[j][0] * half + x * k},${c - corner[j][1] * half - y * k}`).join(' ');
  return (
    <svg width={S} height={S} data-testid="datum-footprint" data-cur={cur ?? ''} role="img" aria-label={wd('baro.dt.fpAria', {}, 'bar 마다의 Datum 사각형')}>
      <rect x={c - half} y={c - half} width={2 * half} height={2 * half} fill="none" stroke="var(--border)" strokeDasharray="3 2" />
      {d.bars.map((_, i) => <polygon key={i} points={poly(i)} fill="none" stroke={`hsl(${210 - (i / Math.max(1, d.bars.length - 1)) * 190},60%,45%)`} strokeWidth={i === cur ? 2.5 : 0.8} opacity={cur == null || i === cur ? 0.9 : 0.25} />)}
      <text x={4} y={S - 4} fontSize={9} fill="#5B6470" data-testid="datum-footprint-scale">{wn('baro.dt.fpScale', { k: fmt(k, k >= 10 ? 0 : k >= 1 ? 1 : 2) }, <>편차 ×{fmt(k, k >= 10 ? 0 : k >= 1 ? 1 : 2)} (px/µm, 자동) · 색 = bar 순서</>)}</text>
    </svg>
  );
}

function MoveMap({ cams }: { cams: { cam: string; dx_um: number | null; dy_um: number | null }[] }) {
  const wd = useWinWords();
  const S = 120, pad = 22;
  const pos = [[pad, pad], [S - pad, pad], [S - pad, S - pad], [pad, S - pad]];
  const m = Math.max(1e-9, ...cams.map((c) => Math.hypot(c.dx_um ?? 0, c.dy_um ?? 0)));
  return (
    <svg width={S} height={S} role="img" aria-label={wd('baro.dt.camMove', {}, '카메라 Datum 이동')}>
      <rect x={pad} y={pad} width={S - 2 * pad} height={S - 2 * pad} fill="none" stroke="var(--border)" strokeDasharray="3 2" />
      {cams.slice(0, 4).map((c, i) => (
        <g key={c.cam}>
          <line x1={pos[i][0]} y1={pos[i][1]} x2={pos[i][0] + ((c.dx_um ?? 0) / m) * 18} y2={pos[i][1] - ((c.dy_um ?? 0) / m) * 18} stroke="#C2410C" strokeWidth={2} />
          <text x={pos[i][0]} y={i < 2 ? pos[i][1] - 6 : pos[i][1] + 12} fontSize={8} textAnchor="middle">{c.cam} {fmt(Math.hypot(c.dx_um ?? 0, c.dy_um ?? 0), 2)}</text>
        </g>))}
    </svg>
  );
}

function Scatter({ x, y, sel, onPick }: { x: (number | null)[]; y: (number | null)[]; sel: number; onPick: (i: number, shift: boolean) => void }) {
  const wd = useWinWords();
  const S = 220, P = 24;
  const pts = x.map((a, i) => (a != null && y[i] != null ? [a, y[i] as number, i] : null)).filter((p): p is number[] => !!p);
  // fix 15: each axis fitted to its values (5–95 %, widened by a quarter); the ones beyond sit on the edge, hollow
  const range = (v: number[]): [number, number] => {
    if (!v.length) return [0, 1];
    const s = [...v].sort((a, b) => a - b), q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
    const a = q(0.05), b = q(0.95), pad = (b - a) * 0.25 || Math.abs(a) * 0.1 || 1;
    const lo = Math.max(s[0], a - pad), hi = Math.min(s[s.length - 1], b + pad);
    return hi > lo ? [lo, hi] : [lo - 1, lo + 1];
  };
  const fx = range(pts.map((p) => p[0])), fy = range(pts.map((p) => p[1]));
  const z = useCardZoom({ full: fx, plotX: P, plotW: S - 2 * P, valueW: P, name: 'datumscatter' }); // (U-185: the Datum part across · Shift + wheel on the left · Home)
  if (!pts.length) return <div className="small muted" data-testid="datum-scatter">{wd('baro.dt.noPts', {}, '값이 없습니다 (마진은 DB 데이터셋만)')}</div>;
  const zoomed = z.zoomed;
  const [x0, x1] = [z.a, z.b], [y0, y1] = z.zoomV(fy[0], fy[1]);
  const cl = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  const sx = (v: number) => P + ((cl(v, x0, x1) - x0) / (x1 - x0 || 1)) * (S - 2 * P), sy = (v: number) => S - P - ((cl(v, y0, y1) - y0) / (y1 - y0 || 1)) * (S - 2 * P);
  const beyond = (a: number, b: number) => a < x0 || a > x1 || b < y0 || b > y1;
  const note = outNote(zoomed, pts.filter(([a, b]) => beyond(a, b)).length);
  return (
    <div ref={z.ref} style={{ width: S }} data-testid="datum-scatter-box" data-range={z.rangeAttr}>
    <svg width={S} height={S} data-testid="datum-scatter" data-n={pts.length} role="img" aria-label={wd('baro.dt.scAria', {}, 'Datum 성분과 지수')}>
      <rect x={P} y={P} width={S - 2 * P} height={S - 2 * P} fill="none" stroke="var(--border)" />
      {pts.filter(([a, b]) => !(zoomed && beyond(a, b))).map(([a, b, i]) => <circle key={i} cx={sx(a)} cy={sy(b)} r={i === sel ? 4.5 : 3} fill={i === sel ? '#1F5FBF' : beyond(a, b) ? '#fff' : '#5B6470'} stroke={beyond(a, b) ? '#5B6470' : undefined}
        data-testid="datum-scatter-pt" data-nav-skip data-beyond={beyond(a, b) ? 1 : undefined} style={{ cursor: 'pointer' }} onClick={(e) => onPick(i, e.shiftKey)}>
        <title>{`bar ${i + 1}: ${fmt(a, 2)}, ${fmt(b, 2)}${beyond(a, b) ? wd('baro.dt.beyond', {}, ' (축 밖 — 가장자리에 표시)') : ''}`}</title></circle>)}
      <text x={P} y={S - 6} fontSize={8} fill="#8A93A0">{fmt(x0, 2)}</text><text x={S - P} y={S - 6} fontSize={8} fill="#8A93A0" textAnchor="end">{fmt(x1, 2)}</text>
      <text x={P - 2} y={S - P} fontSize={8} fill="#8A93A0" textAnchor="end">{fmt(y0, 1)}</text><text x={P - 2} y={P + 6} fontSize={8} fill="#8A93A0" textAnchor="end">{fmt(y1, 1)}</text>
      {note && <ZoomNote x={S - P - 2} y={P + 11} size={9} text={note} fill="#8A93A0" />}
    </svg></div>
  );
}

function median(v: number[]): number {
  const s = v.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
}

/** The pointer's bar on the Datum trend (MULTIWINDOW 4.1 표시 겹): only this line re-renders when the pointer moves. */
function DatumHover({ bars, X, H }: { bars: { uid: string }[]; X: (i: number) => number; H: number }) {
  const hover = useLinkPointer(useWinLink(), (p) => p.uid);
  const i = hover ? bars.findIndex((b) => b.uid === hover) : -1;
  return i >= 0 ? <line x1={X(i)} x2={X(i)} y1={0} y2={H} stroke="#1C1F24" strokeWidth={1} data-testid="datum-hover" /> : null;
}
