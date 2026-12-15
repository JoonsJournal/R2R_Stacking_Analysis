// ④ layer profiles: y = layer (layer 1 at the bottom, same direction and — when the 3D view
// publishes its layer → pixel mapping — the same height as the 3D stack), x = value. Narrow columns
// share y: t_x (MD) | t_y (CD) | spacing change Δx·Δy·Δ̄ + quadratic fit | rotation displacement + linear fit
// | (DB bars, PLAN A1·A2) margin rate: MARGIN, each camera's min(L%, W%), the grade band, grade drops.
// ● odd ○ even layers, dashed fits, optional N-layer moving average (view setting ma); k and hover lines in all.
// Coordinate display (lib/coords): 보정값 draws t_x / t_y as the centre of the used cameras in actual
// coordinates; 둘 다 lays that over the relative trajectory as a faint line on its own scale.
import { ink } from '../../lib/theme';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BarSegments, BarDetail } from '../../api';
import { fmt } from '../../lib/format';
import { centreActual } from '../../lib/coords';
import { isOdd, oddArray } from '../../lib/parity';
import { fitDomain, fitOpts, minMax } from '../../lib/valueFit';
import { store, stored } from '../../lib/nav';
import { ABS_TITLE, DATUM_ONLY, keptFit, keptMA, OVERLAY_NOTE, type PSeries, tColumn } from '../../lib/profileSeries';
import { K_COLOR } from '../../lib/geometry';
import { AXIS, ROT } from '../../lib/palette';
import { GRADE_COLORS, layerGrade } from '../../lib/grade';
import { LANES, releaseSeg } from '../../lib/trend';
import { rangeOf, setRange3d } from '../../lib/layerRange';
import { useChartNav } from '../../lib/useChartNav';
import { openMenu } from '../../lib/contextMenu';
import { type Tool } from '../../lib/interaction';
import { Lko } from '../../lib/labels';
import { useBarNow, useBarSet, useBarUI } from '../../lib/barHost';
import { datumBandName, shownLayer } from '../../lib/layerName';
import { useWinHosted, useWinOptOr } from '../../lib/winOpt';
import { useCanvasEpoch } from '../../lib/canvasKeep';

export const PROFILE_PAD = 0.08; // default vertical margin (fraction), same as the 3D auto-fit
const BAR_H = 22, HEAD = 34, FOOT = 18;
/** Plot area top / bottom offsets inside the component: the 3D fit keeps its layers inside them. */
export const PROFILE_PLOT_TOP = BAR_H + HEAD;
export const PROFILE_PLOT_BOTTOM = FOOT;

type Series = PSeries; // own: own x scale (the actual overlay of 둘 다)
interface Col {
  key: string; title: string; unit: string; series: Series[]; at: (k: number) => string; ownNote?: string; sub?: string;
  bg?: (string | null)[]; // per layer: a faint background colour (A1: the layer grade band)
  marks?: { i: number; label: string }[]; // per layer index: a marked line with a label (A2: grade changes)
  zero?: boolean; // include 0 in the x domain (default true)
  whatif?: boolean; // A8: a what-if margin line is drawn (dashed)
  segLines?: boolean; // B3: the trend segments' lines are drawn
  backLine?: boolean; // F5: the trend after layer 20 extended back over layers 1…20 (dotted)
  chosen?: boolean; // T3: the chosen trend segment's layers shaded
}
const SEL_SHADE = '#5B8FD9'; // drawn at the band's alpha (0.22)

/** Pixel y of the first (y1) and last (yN) layer centre, measured from the top of the 3D canvas,
 * which shares its top edge with this component. */
export interface LayerYMap { y1: number; yN: number; boxTop?: number; boxBottom?: number; boxLeft?: number; boxRight?: number }

function domain(series: Series[], zero = true): [number, number] {
  const all: number[] = [];
  series.forEach((s) => { for (let i = 0; i < s.v.length; i++) if (Number.isFinite(s.v[i])) all.push(s.v[i]); });
  if (!all.length) return [-1, 1];
  all.sort((a, b) => a - b);
  let lo = all[Math.floor(all.length * 0.005)], hi = all[Math.ceil(all.length * 0.995) - 1];
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const pad = (hi - lo) * 0.06 || 1;
  return [lo - pad, hi + pad];
}

/** Fix 7: the short column names (the full name on hover) — the heads never cut. */
const SHORT: Record<string, string> = { s: '간격 Δ̄ µm', theta: '회전 µm', margin: '마진율 %' };

export default function LayerProfiles({ detail, yMap, onHeight, shown = null, ghost = false, segs = null, fitNonce = 0 }: {
  detail: BarDetail; yMap: LayerYMap | null; onHeight?: (h: number) => void;
  fitNonce?: number; // (검토 S7-56b §1-5 · NOTE_1201b §1: a 2판 window's [값 맞춤] — on its tool row; a new number = 값 맞춤)
  segs?: BarSegments | null; // B3 [분석 표시]: the trend segments' fit lines and their change labels (Datum coordinates)
  shown?: boolean[] | null; ghost?: boolean; // parity view (D2 2.8): the chosen parity's layers; ghost = the others faint
}) {
  const L = detail.layers;
  const n = L.layer_idx.length;
  const [ma, setMa] = useWinOptOr<boolean>('profiles.ma', useState(false)); // (a 2판 window: its option — the tool row)
  const win = useBarUI('ma'); // moving-average window N (per-viewer view setting) — (6단계 걸음 7: the window's option in a 2판 window)
  const k = useBarUI('selectedLayer'); // (6단계 층 성분: the window's host in a 2판 window — the group's layer)
  const hover = useBarUI('hoverLayer'); // (6단계: the group's pointer in a 2판 window — rAF-told)
  const now = useBarNow();
  const hosted = useWinHosted();
  // (rc4 · review S7-1 §2: a 2판 window says layers in the machine's numbers — a bar with dummies: internal + n, U-133 — as the
  //  3D and the layer detail do; the old frame keeps the internal numbers)
  const num = useCallback((layer: number) => (hosted ? shownLayer(layer, detail.dummy) : layer), [hosted, detail.dummy]);
  const set = useBarSet(); // (the moved values to the host · the rest the old store's)
  const selSeg = useBarUI('selSeg'); // (6단계 설명 사슬: the group's in a 2판 window)
  const coord = useBarUI('coord'); // (6단계 걸음 7: the window's option in a 2판 window)
  const focusCol = useBarUI('focusCol'); // the cause waterfall's factor column (t = t_x and t_y) — (6단계: the group's in a 2판 window)
  const whatIf = useBarUI('whatIf'); // A8: the margin without the checked factors — (6단계: the group's in a 2판 window)
  // parity view: points, fits and moving averages of that parity only (the fits as the cards)
  const keep = shown;
  const act = useMemo(() => (detail.cams && coord !== 'rel' ? centreActual(detail.cams, n) : null), [detail.cams, coord, n]);
  // 둘 다: [보정값 겹치기] (off by default, this browser)
  const [absTrace, setAbsTrace] = useWinOptOr<boolean>('profiles.absTrace', useState(() => stored('ui.absTrace') === '1'));
  const box = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 480, h: 400 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  useEffect(() => { onHeight?.(size.h); }, [size.h, onHeight]);

  const cols = useMemo<Col[]>(() => {
    const z = L.layer_idx;
    const zc = (z[0] + z[n - 1]) / 2;
    const fitLin = (v: ArrayLike<number>) => keptFit(z, v, keep, 1);
    const s = Float64Array.from(L.dx, (x, i) => (x + L.dy[i]) / 2);
    const sFit = keptFit(z, s, keep, 2, zc);
    const m = (v: ArrayLike<number>) => keptMA(v, keep, win);
    const opt = (v: ArrayLike<number>, color: string): Series[] => (ma ? [{ v: m(v), color, kind: 'line' }] : []);
    // t columns follow the coordinate mode (lib/profileSeries); s and θ are Datum-based in every mode
    const datumBand = detail.margin ? Array.from({ length: n }, (_, i) => (z[i] <= 20 ? '#9AA3AF' : null)) : undefined; // the Datum layers
    const tCol = (key: 'tx' | 'ty', title: string, rel: number[], a: Float64Array | undefined, color: string, dark: string): Col => {
      const c = tColumn(coord, title, rel, a ?? null, z, oddArray(L), { ma, win, overlay: absTrace, color, dark, keep });
      const own = c.series.filter((x) => x.own);
      return { key, title: c.title, unit: 'µm', series: c.series, at: (i) => fmt(c.value(i), 2), bg: datumBand, // F5: layers 1…20 faint
        ownNote: own.length ? (() => { const [lo, hi] = domain(own, false); return `실제 ${fmt(lo, 0)}…${fmt(hi, 0)}`; })() : undefined };
    };
    // A1 · A2 (DB bars): the margin-rate column — MARGIN (thick, DB value else ours), each camera's min(L%, W%)
    // (thin, ours), the layer grade as a faint band, and the layers where the grade drops (→B, →C …)
    const mg = detail.margin;
    const marginCol: Col[] = [];
    if (mg) {
      const MARGIN = Float64Array.from({ length: n }, (_, i) => mg.margin_db[i] ?? mg.margin_calc[i] ?? NaN);
      const cams = mg.points.map((_, j) => Float64Array.from({ length: n }, (__, i) => {
        const a = mg.l_calc[i]?.[j], b = mg.w_calc[i]?.[j];
        return a == null && b == null ? NaN : Math.min(a ?? Infinity, b ?? Infinity);
      }));
      const g = Array.from({ length: n }, (_, i) => layerGrade(detail, i).grade);
      const marks: { i: number; label: string }[] = [];
      for (let i = 1; i < n; i++) if (g[i] && g[i - 1] && g[i] !== g[i - 1]) marks.push({ i, label: `→${g[i]}` });
      marginCol.push({ key: 'margin', title: '마진율 (%)', unit: '%', zero: false, bg: g.map((x) => (x ? GRADE_COLORS[x] : null)), marks,
        at: (i) => `MARGIN ${fmt(MARGIN[i], 1)} · ${g[i] ?? '–'}`,
        whatif: !!whatIf, series: [...cams.map((v) => ({ v, color: '#8A93A0', kind: 'line' as const, faint: true })), { v: MARGIN, color: '#1C1F24', kind: 'line' as const },
          ...(whatIf ? [{ v: Float64Array.from({ length: n }, (_, i) => { const j = whatIf.layer_idx.indexOf(z[i]); return j < 0 ? NaN : whatIf.margin[j] ?? NaN; }),
            color: '#D9480F', kind: 'dash' as const }] : [])] });
    }
    // B3: per column its metric's segment lines (dashed, the fitted start → end of each segment) and, at each
    // trending segment's start, its change (Δ µm); drawn in the Datum coordinates the segments were fitted in
    const segLine = (metric: string): { series: Series[]; marks: { i: number; label: string }[] } => {
      if (!segs || coord !== 'rel') return { series: [], marks: [] };
      const v = new Float64Array(n).fill(NaN);
      const mk: { i: number; label: string }[] = [];
      for (const sg of segs.segments.filter((x) => x.metric === metric)) {
        const a = z.indexOf(sg.k_start), b = z.indexOf(sg.k_end);
        if (a < 0 || b < 0) continue;
        for (let i = a; i <= b; i++) v[i] = sg.fit_start + (sg.fit_end - sg.fit_start) * ((z[i] - sg.k_start) / Math.max(1, sg.k_end - sg.k_start));
        if (sg.class !== 'flat') mk.push({ i: a, label: `Δ${sg.delta_um >= 0 ? '+' : ''}${fmt(sg.delta_um, 1)}` });
      }
      return { series: [{ v, color: '#D9480F', kind: 'dash' as const }], marks: mk };
    };
    // F5 (rc4 0-1): the trend after the Datum layers (layers > 20, a straight line) extended back over layers 1…20
    // as a dotted line — where the first layers would have been if they followed the later flow (Datum 치우침,
    // PLAN 5.7); relative coordinates, bars of 40 layers or more
    const backLine = (c: Col, vals: ArrayLike<number>): Col => {
      if (coord !== 'rel') return c;
      const xs: number[] = [], ys: number[] = [];
      for (let i = 0; i < n; i++) if (z[i] > 20 && Number.isFinite(vals[i])) { xs.push(z[i]); ys.push(vals[i]); }
      if (xs.length < 20) return c;
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
      let sxy = 0, sxx = 0;
      xs.forEach((x, k) => { sxy += (x - mx) * (ys[k] - my); sxx += (x - mx) ** 2; });
      const slope = sxx > 0 ? sxy / sxx : 0;
      const v = Float64Array.from({ length: n }, (_, i) => (z[i] <= 21 ? my + slope * (z[i] - mx) : NaN));
      return { ...c, series: [...c.series, { v, color: '#7A4FD0', kind: 'dash' as const }], backLine: true };
    };
    // T3: the chosen trend segment shaded in the columns its lane explains, its first and last layer marked
    const chosen = (c: Col): Col => {
      const lane = selSeg ? LANES.find((l) => l.metric === selSeg.metric) : null;
      if (!selSeg || !lane?.cols.includes(c.key)) return c;
      const bg = z.map((k, i) => (k >= selSeg.k0 && k <= selSeg.k1 ? SEL_SHADE : c.bg?.[i] ?? null));
      const edge = [selSeg.k0, selSeg.k1].map((k) => ({ i: Math.max(0, z.indexOf(k)), label: `${num(k)}층` }));
      return { ...c, bg, marks: [...(c.marks ?? []), ...edge], chosen: true };
    };
    const withSeg = (c: Col, metric: string): Col => {
      const sl = segLine(metric);
      return sl.series.length ? { ...c, series: [...c.series, ...sl.series], marks: [...(c.marks ?? []), ...sl.marks], segLines: true } : c;
    };
    return [
      backLine(withSeg(tCol('tx', 't_x (MD)', L.tx, act?.x, AXIS.md, AXIS.mdDark), 'tilt_md'), L.tx),
      backLine(withSeg(tCol('ty', 't_y (CD)', L.ty, act?.y, AXIS.cd, AXIS.cdDark), 'tilt_cd'), L.ty),
      withSeg({ key: 's', title: '간격 변화 Δ̄ (층값, µm)', sub: DATUM_ONLY, unit: 'µm', at: (i) => `${fmt(s[i], 2)} (Δx ${fmt(L.dx[i], 2)} · Δy ${fmt(L.dy[i], 2)})`,
        series: [
          { v: L.dx, color: '#2E7D32', kind: 'points', faint: true }, { v: L.dy, color: '#86B98A', kind: 'points', faint: true },
          { v: s, color: '#1B5E20', kind: 'points' }, ...opt(L.dx, '#2E7D32'), ...opt(L.dy, '#86B98A'),
          { v: sFit, color: '#0B3D10', kind: 'dash' }] }, 'scale'),
      withSeg({ key: 'theta', title: '회전 변위 (µm)', sub: DATUM_ONLY, unit: 'µm', at: (i) => fmt(L.rot[i], 2),
        series: [{ v: L.rot, color: ROT.color, kind: 'points' }, ...opt(L.rot, ROT.dark), { v: fitLin(L.rot), color: ROT.dark, kind: 'dash' }] }, 'twist'),
      ...marginCol,
    ].map(chosen);
  }, [L, n, ma, win, act, coord, absTrace, keep, detail, whatIf, segs, selSeg, num]);

  // layer number → plot y (px): the 3D mapping shifted into the plot area, or an 8 % margin
  const plotH = Math.max(40, size.h - HEAD - FOOT);
  const ym = yMap && Number.isFinite(yMap.y1) && Number.isFinite(yMap.yN) && Math.abs(yMap.y1 - yMap.yN) > 10
    ? { y1: yMap.y1 - PROFILE_PLOT_TOP, yN: yMap.yN - PROFILE_PLOT_TOP } : { y1: plotH * (1 - PROFILE_PAD), yN: plotH * PROFILE_PAD };
  const l1 = L.layer_idx[0], lN = L.layer_idx[n - 1];
  const yOf = (layer: number) => ym.y1 + ((layer - l1) / Math.max(1, lN - l1)) * (ym.yN - ym.y1);
  const layerAt = (y: number) => l1 + ((y - ym.y1) / (ym.yN - ym.y1)) * (lN - l1);

  // RC5 2.5 the layer axis' controls: the zoom key + wheel = the 3D range about the mouse, Shift + drag = a range,
  // a drag (when a range is shown) moves it, Home = the whole bar; a click = the layer, a double click = its detail
  const li = L.layer_idx;
  const secMode = useBarUI('sectionMode'), secRange = useBarUI('layerRange'); // (S7-13 §2: the group's range in a 2판 window — the 3D's · FP 차트's)
  const range3d = useMemo(() => (secMode === 'range' ? rangeOf(li, { sectionMode: secMode, layerRange: secRange }) : null), [secMode, secRange, li]);
  const setR = (r: [number, number] | null) => setRange3d(li, r, set);
  // RC7 3-7: the same set as the run chart, on a vertical layer axis — [선택] a drag = a layer range (④'s range, the one
  // selection's span), [이동] · [확대·축소]; right click = the menu, Esc = the range goes; Ctrl + wheel = layers (the zoom key)
  const [tool, setTool] = useWinOptOr<Tool>('profiles.tool', useState<Tool>('select')); // (a 2판 window: its option — the tool row)
  const [vdom, setVdom] = useState<Record<string, [number, number]>>({});
  useEffect(() => { if (fitNonce) setVdom({}); }, [fitNonce]); // RC7 3-3: a column's value axis set by hand (Shift + wheel); [값 맞춤] clears
  const colDom = useRef<Record<string, [number, number]>>({}), overCol = useRef<string | null>(null);
  const menuAt = (u: number, x: number, y: number) => {
    const at = Math.round(u);
    if (range3d) {
      if (at < range3d[0] || at > range3d[1]) { setR(null); return true; } // (a range and a click outside it: let go)
      openMenu({ x, y, head: `${num(range3d[0])} ~ ${num(range3d[1])}층`, kind: 'span', name: 'profile', items: [
        { key: 'one', group: 'open', label: '이 층으로', run: () => set({ selectedLayer: nearest(at) }), testid: 'cm-open' },
        { key: 'full', group: 'range', label: '전체 보기', shortcut: 'Home', run: () => setR(null), testid: 'cm-full' },
        { key: 'clear', group: 'clear', label: Lko('menu_clear'), shortcut: 'Esc', run: () => setR(null), testid: 'cm-clear' }] });
      return true;
    }
    openMenu({ x, y, head: `${num(at)}층`, kind: 'point', name: 'profile', items: [
      { key: 'one', group: 'open', label: '이 층으로', run: () => set({ selectedLayer: nearest(at) }), testid: 'cm-open' },
      { key: 'full', group: 'range', label: '전체 보기', shortcut: 'Home', run: () => setR(null), testid: 'cm-full' }] });
    return true;
  };
  const { ref: navRef } = useChartNav({
    axis: 'y', full: [l1, lN], range: range3d, minSpan: 3, name: 'profile', spanIsRange: true, // (R-3: the span is the range — no '구간으로 확대')
    setRange: (r) => setR(r ? [Math.round(r[0]), Math.round(r[1])] : null),
    unitAt: (_cx, cy) => layerAt(cy - ((box.current?.getBoundingClientRect().top ?? 0) + HEAD)),
    tool, setTool,
    onPoint: (u) => {  // RC8 묶음 B (U-7): with a range chosen, a click outside it chooses nothing; inside, the layer moves and the range stays
      if (range3d && (u < Math.min(range3d[0], range3d[1]) - 0.5 || u > Math.max(range3d[0], range3d[1]) + 0.5)) return;
      set({ selectedLayer: nearest(u) });
    }, onOpen: (u) => set({ selectedLayer: nearest(u) }),
    onSpan: (a, b) => setR([Math.round(a), Math.round(b)]), onOpenSpan: (a, b) => setR([Math.round(a), Math.round(b)]),
    onContext: (u, x, y) => menuAt(u, x, y), hasSelection: () => !!range3d || !!now('selSeg'),
    onClear: () => { const cur = now('selSeg'); if (cur) set(releaseSeg(cur)); else setR(null); }, // (a chosen segment first — RC7 묶음 5 · 6단계: the group's, the rest the old store's)
    valueAt: (cx) => {  // the column under the mouse and its value there (Shift + wheel zooms that column about it)
      const r = box.current?.getBoundingClientRect(), i = r ? Math.floor((cx - r.left - AXIS_W) / colW) : -1, col = cols[i];
      overCol.current = col?.key ?? null;
      const d = col ? colDom.current[col.key] : null;
      return d && r ? d[0] + ((cx - r.left - AXIS_W - i * colW - 4) / Math.max(1, colW - 8)) * (d[1] - d[0]) : 0;
    },
    onValueZoom: (f, at) => { const key = overCol.current, d = key ? colDom.current[key] : null; if (!key || !d) return; const c0 = at ?? (d[0] + d[1]) / 2; setVdom((m) => ({ ...m, [key]: [c0 - (c0 - d[0]) * f, c0 + (d[1] - c0) * f] })); },
  });
  const AXIS_W = 34;
  const colW = Math.max(60, (size.w - AXIS_W) / cols.length);
  const nearest = (layer: number) => {
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (L.layer_idx[mid] < layer) lo = mid + 1; else hi = mid; }
    return lo > 0 && Math.abs(L.layer_idx[lo - 1] - layer) < Math.abs(L.layer_idx[lo] - layer) ? lo - 1 : lo;
  };
  const ticks = useMemo(() => {
    const span = lN - l1, step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((s) => span / s <= Math.max(3, plotH / 60)) ?? 1000;
    // (review S7-3 §2: the round ticks are chosen in the numbers shown — a 2판 window on a bar with n dummies: 3 · 25 · 50 …,
    //  not internal 25 · 50 said as 27 · 52; each is kept as its internal number, its place. The old frame: off = 0.)
    const off = num(0), s1 = l1 + off, sN = lN + off;
    const out = [l1];
    for (let v = Math.ceil(s1 / step) * step; v < sN; v += step) if (v - s1 > step / 3 && sN - v > step / 3) out.push(v - off);
    out.push(lN);
    return out;
  }, [l1, lN, plotH, num]);

  return (
    <div className="lp" data-testid="layer-profiles" data-tool={tool} data-ma={win} data-k-y={k != null && k < n ? (yOf(L.layer_idx[k]) + PROFILE_PLOT_TOP).toFixed(1) : undefined}>
      <div className="lp-bar" style={{ height: BAR_H }}>
        {!hosted && (<>{/* (NOTE_1201b §1 · S7-58: a 2판 window — the tool · 전체 보기 · 값 맞춤 · 이동평균 · 보정값 겹치기 are its tool row's / options) */}
        <span className="seg" role="group" aria-label="도구" data-testid="profile-tool" data-tool={tool}>  {/* RC7 3-5: each operation has its button */}
          {([['select', '선택', '끌기 = 층 구간'], ['pan', '이동', '끌기 = 층 방향 이동'], ['zoom', '확대·축소', '끌기 = 그 층들로 확대']] as const).map(([t, l, tip]) => (
            <button key={t} type="button" className={`btn sm${tool === t ? ' primary' : ''}`} aria-pressed={tool === t} data-testid={`profile-tool-${t}`} title={tip} onClick={() => setTool(t)}>{l}</button>))}
        </span>
        <button type="button" className="btn sm" data-testid="profile-full" title="층 전체 — Home" onClick={() => setR(null)}>전체 보기</button>
        <button type="button" className="btn sm" data-testid="profile-fit" title="칸마다 보이는 층의 값이 값 축의 80 % — Shift + 휠로 바꾼 칸도 자동으로" onClick={() => setVdom({})}>값 맞춤</button>
        <label className="small row" style={{ gap: 4 }}><input type="checkbox" checked={ma} onChange={(e) => setMa(e.target.checked)} /> {win}층 이동평균</label>
        {act && coord === 'both' && (
          <label className="small row" style={{ gap: 4 }} title="쓰는 카메라 실제 값 평균을 옅은 선(홀수 실선 · 짝수 점선, 자기 축)으로 겹침">
            <input type="checkbox" data-testid="abs-trace" checked={absTrace}
              onChange={(e) => { setAbsTrace(e.target.checked); store('ui.absTrace', e.target.checked ? '1' : '0'); }} /> 보정값 겹치기
          </label>
        )}
        </>)}
        {/* 둘 다 + overlay: the overlay legend first (the line is clipped at the column width) */}
        {coord === 'both' && absTrace && act && <span className="small muted" data-testid="profile-actual-note">{OVERLAY_NOTE}</span>}
        {act && coord === 'abs' && <span className="small muted" data-testid="profile-actual-note">t = {ABS_TITLE} · 쓰는 카메라 평균 · 점선 = 적합(홀짝별 Datum 만큼 평행이동)</span>}
        {!hosted && <span className="small muted" data-testid="profile-ref">{detail.reference.label}</span>}{/* (2판: 대상 탭의 기준) */}
        {!(coord === 'both' && absTrace) && <span className="small muted">● 홀 ○ 짝 · 점선 = 적합</span>}
        {hosted && detail.margin && <span className="small muted" data-testid="datum-band-note">회색 띠 = {datumBandName(detail.datum?.n, detail.dummy)}</span>}{/* (6단계 걸음 12 — S6-5 §2 · S6-6 §4 ④: a 2판 window names the band) */}
        {!hosted && <span className="small muted" data-testid="profile-datum-note">배율·회전 = {DATUM_ONLY}</span>}
      </div>
      <div ref={(el) => { box.current = el; navRef(el); }} className="lp-body" style={{ touchAction: 'none' }} data-testid="lp-body">
        <div className="lp-axis" style={{ width: AXIS_W, paddingTop: HEAD }}>
          <div style={{ position: 'relative', height: plotH }}>
            {ticks.map((t) => <span key={t} style={{ position: 'absolute', right: 4, top: yOf(t) - 6 }} data-testid="lp-tick">{num(t)}</span>)}
          </div>
          <div className="small muted" style={{ textAlign: 'right', paddingRight: 4 }}>층</div>
        </div>
        {cols.map((c) => (
          <ProfileCol key={c.key} c={c} w={colW} num={num} manual={vdom[c.key] ?? null} onDom={(d) => { colDom.current[c.key] = d; }} focused={!!focusCol && (focusCol === c.key || (focusCol === 't' && (c.key === 'tx' || c.key === 'ty')))} plotH={plotH} head={HEAD} L={L} yOf={yOf} k={k} hover={hover} keep={keep} ghost={ghost}
            onLayer={(y, click) => {
              const i = nearest(layerAt(y));
              if (click) set({ selectedLayer: i }); else if (i !== now('hoverLayer')) set({ hoverLayer: i });
            }}
            onLeave={() => set({ hoverLayer: null })} />
        ))}
      </div>
    </div>
  );
}

function ProfileCol({ c, w, plotH, head, L, yOf, k, hover, keep, ghost, onLayer, onLeave, focused = false, manual = null, onDom, num = (x) => x }: {
  num?: (layer: number) => number;
  manual?: [number, number] | null; onDom?: (d: [number, number]) => void; // (RC7 3-3: a value axis set by hand · the one drawn)
  focused?: boolean; c: Col; w: number; plotH: number; head: number; L: BarDetail['layers']; yOf: (layer: number) => number; keep: boolean[] | null; ghost: boolean;
  k: number | null; hover: number | null; onLayer: (y: number, click: boolean) => void; onLeave: () => void;
}) {
  const data = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  // RC6 4.1 · 6 값 맞춤 per cell on its value axis (horizontal): the shown layer values — the chosen parity, the cell's
  // own values (points · lines), not its fit lines, trend lines or the faint background lines (4.2) — at 80 %
  const auto = useMemo((): [number, number] => {
    const main = c.series.filter((s) => !s.own && s.kind !== 'dash' && !s.faint);
    const m = minMax((main.length ? main : c.series.filter((s) => !s.own)).flatMap((s) => Array.from(s.v).filter((_, i) => !keep || keep[i])));
    return fitDomain(m.min, m.max, fitOpts()) ?? domain(c.series.filter((s) => !s.own), c.zero ?? true);
  }, [c.series, c.zero, keep]);
  const [lo, hi] = manual ?? auto;
  onDom?.([lo, hi]);
  const [olo, ohi] = useMemo(() => domain(c.series.filter((s) => s.own), false), [c.series]);
  const xOf = (v: number) => 4 + ((v - lo) / (hi - lo)) * (w - 8);
  const xOwn = (v: number) => 4 + ((v - olo) / (ohi - olo || 1)) * (w - 8);
  const n = L.layer_idx.length;

  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const cv = data.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(plotH * dpr);
    cv.style.width = `${w}px`; cv.style.height = `${plotH}px`;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, plotH);
    if (c.bg) {  // A1: the layer grade as a faint band behind the lines
      ctx.globalAlpha = 0.22;
      const half = Math.max(0.5, plotH / Math.max(1, n) / 2);
      for (let i = 0; i < n; i++) {
        const col = c.bg[i];
        if (!col) continue;
        ctx.fillStyle = col;
        const y = yOf(L.layer_idx[i]);
        ctx.fillRect(0, y - half, w, 2 * half + 0.5);
      }
      ctx.globalAlpha = 1;
    }
    // zero line
    if (lo < 0 && hi > 0) { ctx.fillStyle = ink('#D9DCE1'); ctx.fillRect(Math.round(xOf(0)), 0, 1, plotH); }
    const r = Math.max(0.9, Math.min(1.8, plotH / n / 1.6));
    for (const s of c.series) {
      if (s.kind === 'points') {
        const base = s.faint ? 0.25 : 1;
        for (let i = 0; i < n; i++) {
          const v = s.v[i];
          if (!Number.isFinite(v)) continue;
          if (keep && !keep[i] && !ghost) continue; // parity view: only that parity's points
          ctx.globalAlpha = keep && !keep[i] ? base * 0.15 : base; // ghost: the other parity faint
          const x = xOf(v), y = yOf(L.layer_idx[i]);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          if (isOdd(L, i)) { ctx.fillStyle = s.color; ctx.fill(); } else { ctx.strokeStyle = s.color; ctx.lineWidth = 0.7; ctx.stroke(); }
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = s.faint ? 0.35 : 1;
        ctx.lineWidth = s.kind === 'dash' ? 1.6 : 1.3;
        ctx.setLineDash(s.kind === 'dash' ? [5, 3] : s.kind === 'dot' ? [1.5, 2.5] : []);
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < n; i++) {
          const v = s.v[i];
          if (!Number.isFinite(v)) continue;
          const x = s.own ? xOwn(v) : xOf(v), y = yOf(L.layer_idx[i]);
          if (started) ctx.lineTo(x, y); else { ctx.moveTo(x, y); started = true; }
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }
    for (const mk of c.marks ?? []) {  // A2: the layer where the grade drops
      const y = Math.round(yOf(L.layer_idx[mk.i])) + 0.5;
      ctx.strokeStyle = '#B42318'; ctx.lineWidth = 1; ctx.setLineDash([4, 2]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#B42318'; ctx.font = '10px system-ui'; ctx.textAlign = 'right';
      ctx.fillText(`${num(L.layer_idx[mk.i])}층 ${mk.label}`, w - 2, y - 2);
    }
  }); // data redraw is cheap enough per render (≤ 600 layers × 4 series)

  useEffect(() => {
    const cv = over.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(plotH * dpr);
    cv.style.width = `${w}px`; cv.style.height = `${plotH}px`;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, plotH);
    if (hover != null && hover < n) {
      ctx.strokeStyle = ink('#1C1F24'); ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      const y = Math.round(yOf(L.layer_idx[hover])) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
    }
    if (k != null && k < n) {
      ctx.strokeStyle = K_COLOR; ctx.lineWidth = 2;
      const y = Math.round(yOf(L.layer_idx[k]));
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }, [cvEpoch, k, hover, w, plotH, yOf, L, n]);

  const show = k ?? hover;
  // points drawn at full strength (the main series): e2e checks the parity view against the layer count
  const main = c.series.find((x) => x.kind === 'points' && !x.faint);
  let nPoints = 0;
  if (main) for (let i = 0; i < n; i++) if (Number.isFinite(main.v[i]) && (!keep || keep[i])) nPoints++;
  return (
    <div className={`lp-col${focused ? ' focused' : ''}`} style={{ width: w }} data-testid={`profile-${c.key}`} data-points={nPoints} data-value-min={lo.toFixed(4)} data-value-max={hi.toFixed(4)} data-value-axis="horizontal" data-focused={focused ? 1 : 0} data-whatif={c.whatif ? 1 : undefined} data-seg-lines={c.segLines ? 1 : undefined} data-back-line={c.backLine ? 1 : undefined} data-chosen-seg={c.chosen ? 1 : undefined}
      data-marks={c.marks ? c.marks.map((m) => `${L.layer_idx[m.i]}${m.label}`).join(',') : undefined}>
      <div className="lp-head" style={{ height: head }}>
        <b className="lp-title" data-testid="profile-title" title={`${c.title}${c.sub ? ' · Datum 기준' : ''} — ${c.key === 'tx' || c.key === 'ty' ? (c.title.includes('보정값') ? ABS_TITLE : 'Datum 상대값') : DATUM_ONLY}`}>{SHORT[c.key] ?? c.title}</b>
        {c.sub ? <span className="muted small" data-testid="profile-sub" title={DATUM_ONLY}> · Datum</span> : SHORT[c.key] ? null : <span className="muted"> {c.unit}</span>}
        {c.ownNote && <span className="muted small"> · {c.ownNote}</span>}
        <div className="small" style={{ color: show === k ? '#174A97' : '#1C1F24' }}>{show != null && show < n ? `${num(L.layer_idx[show])}층 ${c.at(show)}` : ' '}</div>
      </div>
      <div style={{ position: 'relative', height: plotH }}
        onPointerMove={(e) => onLayer(e.clientY - e.currentTarget.getBoundingClientRect().top, false)}
        onPointerLeave={onLeave}>
        <canvas ref={data} style={{ position: 'absolute', inset: 0 }} />
        <canvas ref={over} style={{ position: 'absolute', inset: 0 }} data-testid="profile-overlay" />
      </div>
      <div className="lp-foot"><span>{fmt(lo, Math.abs(hi - lo) < 10 ? 1 : 0)}</span><span>{fmt(hi, Math.abs(hi - lo) < 10 ? 1 : 0)}</span></div>
    </div>
  );
}
