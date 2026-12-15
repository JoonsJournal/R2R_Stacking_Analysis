// ③ selected-roll layer heatmap: x = bar position in the roll (bar 1 left — roll 1.2, same columns as the
// matrix), y = layer number (layer 1 at the bottom, stacking direction). Views for several rolls:
// side by side (stacked panels, synchronised crosshair) | one at a time (◀ ▶, ←/→, play) |
// difference of exactly two rolls (later − earlier). One colour range for all selected rolls.
import { ink } from '../../lib/theme';
import { usePaint } from '../../lib/chartPaint';
import { detailOnDouble } from '../../shell/detailState';
import { TipWho } from '../../shell/TipWho';
import { ChartTools } from '../../components/ChartTools';
import { BarAxisHead } from '../../components/BarAxisHead';
import { AXIS_L, type BarAxis } from '../../lib/barAxis';
import { choose, useSelection } from '../../lib/link';
import { useAxisNav, useRollAxis } from '../../lib/useRollAxis';
import { keyName, wheelZooms } from '../../lib/interaction';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSessionState } from '../../lib/viewState';
import { useWinOptOr } from '../../lib/winOpt';
import { useWinHost, useWinWords, useWinWordsNode } from '../../lib/winStore';
import { useLinkSpanFollow, useWinLink } from '../../lib/winLink';
import { useWinView } from '../../lib/winView';
import { api, type FpLayers, type LayerParam, type RollLayers } from '../../api';
import { modesOf } from '../../lib/animDraw';
import { Lko } from '../../lib/labels';
import { appSettings, type LayerRange } from '../../lib/appSettings';
import { type Parity, useAnalysisSync } from '../../lib/analysisSettings';
import { heatRows } from '../../lib/parityView';
import { AnalysisBadges, ParitySelect, RangeSelect } from '../../components/AnalysisBar';
import { useAsync } from '../../hooks';
import { barHref, fmt, rollCode } from '../../lib/format';
import { DIV_STOPS, rgbAt, type Scale, SEQ_STOPS, type Stops } from '../../lib/matrixColor';
import { layerScale } from '../../lib/layerScale';
import { E_LEGEND, GRADE_COLORS, GRADES, marginRgb } from '../../lib/grade';

const hexRgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
import { fitKx } from './matrixUtil';
import { useAppNav } from '../../lib/nav';
import { LoadState } from '../../components/LoadState';
import { barPointMenu, barSpanMenu } from '../../lib/chartMenus';
import { barDiff, rank1, rowR2, toTimeGrid } from '../../lib/heatDecomp';
import { useUI } from '../../store';
import { gradeColor } from '../../lib/grade';
import { PositionLine } from '../../components/PositionLine';
import { useCanvasEpoch } from '../../lib/canvasKeep';

type Quality = 'grade' | 'margin';
/** The per-layer values and their ranges (display table, GET /settings). s̄ and θ here are layer values (#12). */
const cfg = (): Record<LayerParam, LayerRange> => appSettings().layers as Record<LayerParam, LayerRange>;
const optionLabel = (k: LayerParam, c: LayerRange) => (k === 's' || k === 'rot' ? `${c.label} (층값)` : c.label);
type HeatView = 'join' | 'side' | 'single' | 'diff'; // (RC8 B16: 이어 붙이기 = the rolls joined on the one axis, as the other tabs — first)
type HeatTx = 'raw' | 'bardiff' | 'shape' | 'rest';
const TX: [HeatTx, string, string][] = [['raw', '그대로', '가공하지 않은 층 값'], ['bardiff', '이웃 bar 차이', '각 bar − 바로 앞 bar (같은 층)'],
  ['shape', '모양 × 크기', '공통 층 모양 × bar 별 크기 (최적 1차 근사)'], ['rest', '나머지', '그대로 − 모양 × 크기']];
/** row = 1-based row of the grid (rows[row − 1] = its layer number) */
interface Hover { pos: number; row: number }

/** Dense grid of the shown layers (parity view, D2 2.8): row r (1-based) = layer number rows[r − 1] — all layers 1…L for
 *  전체, that parity's layer numbers for 홀수층 / 짝수층 (each row twice as tall, no blank rows); value of position p
 *  at row r = v[p * L + r − 1] (NaN = none), L = the number of rows. */
/** S5-31 §3 ③: a 2판 window shows rolls by name — never the server's key (`code@start`); the old frame: as it was. */
const rollShown = (title: string, hosted: boolean) => (hosted ? title.split(' − ').map(rollCode).join(' − ') : title);

interface Grid { nCols: number; L: number; rows: number[]; v: Float32Array; bars: (RollLayers['bars'][number] | null)[]; title: string; sub: string; q?: Quality; explained?: number | null }

/** RC6 7-2: the fp-layers of the rolls as the engine's per-roll layer grids — one value a bar · layer: a mode of the four
 *  corner cameras (modesOf) or one camera's X / Y, Datum-relative. The bars keep the engine's positions (by uid). */
function fromFpLayers(engine: RollLayers[], f: FpLayers, colour: 'mode' | 'cam', key: string): RollLayers[] {
  const MODES = ['Tx', 'Ty', 'Sx', 'Sy', 'Ax', 'By', 'Kx', 'Ky'];
  const ci = f.cams.findIndex((c) => key.startsWith(c.name) && key.length === c.name.length + 1), ai = key.endsWith('y') ? 1 : 0, mj = MODES.indexOf(key);
  const byUid = new Map(f.bars.map((b) => [b.uid, b]));
  return engine.map((e) => ({ ...e, values: e.bars.map((eb) => {
    const b = byUid.get(eb.uid), out: (number | null)[] = new Array(e.max_layer).fill(null);
    if (!b) return out;
    b.layer.forEach((L, k) => {
      if (L < 1 || L > e.max_layer) return;
      if (colour === 'cam') { out[L - 1] = ci >= 0 ? b.rel[k]?.[ci]?.[ai] ?? null : null; return; }
      const m = modesOf(f, f.cams.map((_c, c) => { const v = b.rel[k]?.[c]; return v && v[0] != null && v[1] != null ? [v[0], v[1]] as [number, number] : null; }));
      out[L - 1] = m && mj >= 0 ? m[mj] : null;
    });
    return out;
  }) }));
}

/** RC6 7-2 the pattern chip: the shown cells' spread split into the layers' means (horizontal bands — the same layer
 *  number again in every bar), the bars' means (vertical lines — the bar's start) and the rest (an additive two-way
 *  split; percent of the total). */
function patternShares(grids: Grid[]): [number, number, number] | null {
  let row = 0, col = 0, tot = 0;
  for (const g of grids) {
    const rs = new Float64Array(g.L), rn = new Float64Array(g.L), cs = new Float64Array(g.nCols), cn = new Float64Array(g.nCols);
    let sum = 0, n = 0;
    for (let p = 0; p < g.nCols; p++) for (let r = 0; r < g.L; r++) { const v = g.v[p * g.L + r]; if (Number.isFinite(v)) { rs[r] += v; rn[r]++; cs[p] += v; cn[p]++; sum += v; n++; } }
    if (n < 4) continue;
    const mu = sum / n;
    for (let p = 0; p < g.nCols; p++) for (let r = 0; r < g.L; r++) {
      const v = g.v[p * g.L + r]; if (!Number.isFinite(v)) continue;
      const a = rs[r] / rn[r] - mu, b = cs[p] / cn[p] - mu;
      row += a * a; col += b * b; tot += (v - mu) * (v - mu);
    }
  }
  if (!(tot > 0)) return null;
  const a = Math.min(100, Math.round((100 * row) / tot)), b = Math.min(100 - a, Math.round((100 * col) / tot));
  return [a, b, Math.max(0, 100 - a - b)];
}

function toGrid(d: RollLayers, nCols: number, rows: number[], parity: Parity, q?: Quality): Grid {
  const L = rows.length;
  const v = new Float32Array(nCols * L).fill(NaN);
  const bars: Grid['bars'] = new Array(nCols).fill(null);
  const want = parity === 'odd';
  d.bars.forEach((b, k) => {
    if (b.pos >= nCols) return;
    bars[b.pos] = b;
    rows.forEach((layer, r) => {
      const x = d.values[k][layer - 1];
      // a layer of the other parity in this bar (LAYER_NAME ≠ layer number, rare) stays empty
      if (x != null && (parity === 'all' || b.odd?.[layer - 1] === want)) v[b.pos * L + r] = x;
    });
  });
  return { nCols, L, rows, v, bars, title: d.roll_id, sub: d.start ? d.start.replace('T', ' ').slice(5, 16) : '', q };
}


export default function LayerHeatmaps({ eq, product, rolls, fallback, selUid = null, onBar }: {
  onBar?: (uid: string) => void; // RC5 2.2: a click = that bar chosen (the matrix outline, ④ follows)
  eq: string; product: string; rolls: string[]; fallback: boolean; selUid?: string | null; // R11 the bar chosen elsewhere: outlined
}) {
  const nav = useAppNav();
  const wd = useWinWords(), wn = useWinWordsNode(); // (5단계 차례 7 걸음 13: the terms' words in a 2판 window — rc8's nodes in the old frame)
  const Lk = useWinLink(); // (5단계 차례 7 걸음 9 ~ 11: a 2판 window — the frame's quick menu · detail pane; the old frame: openMenu · ④)
  // value · odd/even · colour range · view are in the URL with the rest of ③ (hm_*)
  const [sp, setSp] = useSearchParams();
  const pick = <T extends string>(key: string, ok: readonly T[], d: T): T => (ok.includes(sp.get(key) as T) ? sp.get(key) as T : d);
  const CFG = cfg();
  const PARAMS = Object.keys(CFG) as LayerParam[];
  const param0 = pick<LayerParam>('hm_p', PARAMS, 'tx');
  // parity view and colour range: the analysis settings shared with ② ③ ④ (lib/analysisSettings)
  const V = useWinView(); // (5단계 차례 7: the group's parity in a 2판 window — the old store's in the old frame)
  const parity = V.parity;
  const storeRange = useUI((s) => s.rangeMode);
  const [range] = useWinOptOr<string>('heat.range', [storeRange, (v) => useUI.getState().set({ rangeMode: v as typeof storeRange })]); // (S5-31 §3 ②: a 2판 window's option)
  const rangeMode = range === 'fixed' ? 'fixed' : 'auto';
  useAnalysisSync({ parity, range });
  const view0 = pick<HeatView>('hm_v', ['join', 'side', 'single', 'diff'], 'join');
  const tx0 = pick<HeatTx>('hm_t', ['raw', 'bardiff', 'shape', 'rest'], 'raw'); // C7 · C8: what each roll's grid shows
  const yAxis0 = pick<'layer' | 'time'>('hm_y', ['layer', 'time'], 'layer'); // C5: rows = layer number or minutes since the bar's start
  const setUrl = (key: string, v: string, d: string) => {
    const next = new URLSearchParams(window.location.search);
    if (v === d) next.delete(key); else next.set(key, v);
    setSp(next, { replace: true });
  };
  // (5단계 차례 7 걸음 4: in a 2판 window these are the window's options — the old frame's address keys otherwise, as before)
  const [param, setParam] = useWinOptOr<LayerParam>('heat.param', [param0, (v) => setUrl('hm_p', v, 'tx')]);
  const [tx, setTx] = useWinOptOr<HeatTx>('heat.tx', [tx0, (v) => setUrl('hm_t', v, 'raw')]);
  const [yAxis, setYAxis] = useWinOptOr<'layer' | 'time'>('heat.yAxis', [yAxis0, (v) => setUrl('hm_y', v, 'layer')]);
  // RC6 7-2 (design 9.2 층 히트맵 연결): the colour from [지금 값 | 모드(8) | 카메라별] — the modes and the cameras from the
  // layer values of fp-layers (Datum-relative), laid out like the engine's layer values
  const colour0 = pick<'now' | 'mode' | 'cam'>('hm_c', ['now', 'mode', 'cam'], 'now');
  const sub0 = sp.get('hm_m') ?? (colour0 === 'mode' ? 'Tx' : '');
  const [colour, setColour] = useWinOptOr<'now' | 'mode' | 'cam'>('heat.colour', [colour0, (v) => { const next = new URLSearchParams(window.location.search); if (v === 'now') next.delete('hm_c'); else next.set('hm_c', v); next.delete('hm_m'); setSp(next, { replace: true }); }]);
  const [sub, setSub] = useWinOptOr<string>('heat.sub', [sub0, (v) => setUrl('hm_m', v, colour0 === 'mode' ? 'Tx' : '')]);
  const [view, setView] = useWinOptOr<HeatView>('heat.view', [view0, (v) => setUrl('hm_v', v, 'join')]);
  const [hover, setHover] = useState<Hover | null>(null);
  const [zoom, setZoom] = useSessionState<[number, number] | null>('roll', 'heat.zoom', null); // S2
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useWinOptOr<number>('heat.speed', useState(1)); // (the kind's in a 2판 window)
  // same calculation reference as ④ (per-viewer view setting, shared selector)
  const ref = useUI((s) => s.ref);
  const viewReady = useUI((s) => s.viewReady) || V.hosted; // (a 2판 window: its body waited for the settings — the old roll screen sets this flag)
  // K3 반복 층 (the bars' recurring event layers per roll): a dashed line with its count
  const [recurring] = useAsync(() => (rolls.length ? api.recurring(eq, { product, rolls, dataset: V.dataset }).catch(() => []) : Promise.resolve([])), [eq, product, rolls.join(','), V.dataset]); // (S5-28 §3: another data set — asked again)
  const [engine, err, , retry] = useAsync(() => (!viewReady ? new Promise<never>(() => {})
    : Promise.all(rolls.map((r) => api.rollLayers(eq, r, product, colour === 'now' ? param : 'tx', 'all', ref, null, V.dataset)))), // every layer: the view dims
  [eq, product, rolls.join('|'), param, ref, viewReady, colour, V.dataset]);
  const [fpl] = useAsync(() => (colour !== 'now' && rolls.length ? api.fpLayers(eq, { product, rolls, dataset: V.dataset }) : Promise.resolve(null)), [eq, product, rolls.join('|'), colour, V.dataset]);
  const cams = fpl?.cams.map((cm) => cm.name) ?? [];
  const subKey = colour === 'cam' ? (sub || (cams[0] ? `${cams[0]}x` : '')) : sub;
  const data = useMemo<RollLayers[] | null>(() => (colour === 'now' ? engine ?? null : engine && fpl ? fromFpLayers(engine, fpl, colour, subKey) : null), [engine, fpl, colour, subKey]);
  useEffect(() => { setIdx((i) => Math.min(i, Math.max(0, rolls.length - 1))); }, [rolls.length]);
  useEffect(() => { if (view === 'diff' && rolls.length !== 2) setView('join'); }, [rolls.length, view]); // eslint-disable-line react-hooks/exhaustive-deps

  const nCols = data?.[0]?.n_cols ?? 1;
  const maxLayer = Math.max(1, ...(data ?? []).map((d) => d.max_layer));
  const c = useMemo(() => (colour === 'now' ? CFG[param] : { ...CFG.tx, label: colour === 'mode' ? Lko(`rtmode_${subKey}`) : subKey.replace(/([xy])$/, (m) => ` ${m.toUpperCase()}`) }), [colour, param, subKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const q: Quality | undefined = c.kind === 'grade' || c.kind === 'margin' ? c.kind : undefined;
  // one row list for every selected roll (the 차이 view compares the same layers)
  const rows = useMemo(() => heatRows((data ?? []).flatMap((d) => d.bars.map((b) => b.odd)), maxLayer, parity), [data, maxLayer, parity]);
  const L = Math.max(1, rows.length);
  const grids = useMemo(() => (data ? data.map((d) => toGrid(d, nCols, rows, parity, q)) : []), [data, nCols, rows, parity, q]);
  const noQuality = !!q && !!data && data.every((d) => d.values.every((col) => col.every((x) => x == null)));
  // C7 · C8: the grids as shown (the 차이 view compares the rolls' values as they are)
  const shown = useMemo<Grid[]>(() => (tx === 'raw' || q ? grids : grids.map((g) => {
    if (tx === 'bardiff') return { ...g, v: barDiff(g.v, g.nCols, g.L), sub: `${g.sub} · 이웃 bar 차이` };
    const r = rank1(g.v, g.nCols, g.L);
    const pct = r.explained == null ? '' : ` — 모양 × 크기가 ${Math.round(r.explained * 100)} % 설명`;
    return { ...g, v: tx === 'shape' ? r.fit : r.rest, sub: `${g.sub} · ${tx === 'shape' ? '모양 × 크기' : '나머지'}${pct}`, explained: r.explained };
  })), [grids, tx, q]);
  const pattern = useMemo(() => (q || !shown.length ? null : patternShares(shown)), [shown, q]);
  // C5: the same cells on the minutes axis, and which axis explains the pattern (R² of the row means)
  const timeAxis = useMemo(() => {
    const tOf = (g: Grid) => (p: number, r: number) => g.bars[p]?.t_min?.[g.rows[r] - 1] ?? null;
    // (v0.7.0 B-25: a loop — five rolls × bars × layers as spread arguments overflowed the stack: "Maximum call stack size exceeded")
    let maxT = 0;
    for (const g of shown) for (const b of g.bars) for (const x of b?.t_min ?? []) if (x != null && x > maxT) maxT = x;
    if (!(maxT > 0)) return null;
    const tg = shown.map((g) => ({ ...g, v: toTimeGrid(g.v, g.nCols, g.L, tOf(g), maxT), rows: g.rows.map((_, r) => Math.round((r * maxT) / g.L)),
      sub: `${g.sub} · 세로 = 경과 분 (0~${Math.round(maxT)})` }));
    return { grids: tg, r2Layer: rowR2(shown.map((g) => g.v), nCols, L), r2Time: rowR2(tg.map((g) => g.v), nCols, L) };
  }, [shown, nCols, L]);
  const panels = yAxis === 'time' && timeAxis ? timeAxis.grids : shown;
  // RC8 B16: the rolls joined — one grid whose columns are every roll's (each bar at its slot on the common axis)
  const joined = useMemo<Grid | null>(() => {
    if (!panels.length) return null;
    if (panels.length === 1) return panels[0];
    const n = panels.reduce((s, g) => s + g.nCols, 0), Lr = panels[0].L;
    const v = new Float32Array(n * Lr).fill(NaN);
    const bars: Grid['bars'] = [];
    let off = 0;
    for (const g of panels) { v.set(g.v.subarray(0, g.nCols * Lr), off * Lr); bars.push(...g.bars); off += g.nCols; }
    return { ...panels[0], nCols: n, v, bars, title: panels.map((g) => g.title.split('@')[0]).join(' · '), sub: `롤 ${panels.length}개 이어 붙임` };
  }, [panels]);
  const diff = useMemo<Grid | null>(() => {
    if (grids.length !== 2) return null;
    const [a, b] = grids; // production order: b is the later roll
    const v = new Float32Array(a.v.length).fill(NaN);
    for (let i = 0; i < v.length; i++) if (Number.isFinite(a.v[i]) && Number.isFinite(b.v[i])) v[i] = b.v[i] - a.v[i];
    return { nCols, L, rows, v, bars: b.bars.map((x, p) => (x && a.bars[p] ? x : null)), title: `${b.title} − ${a.title}`, sub: '같은 위치·같은 층의 차' };
  }, [grids, nCols, L, rows]);

  // one colour range for every selected roll (never per roll)
  const scale = useMemo<Scale>(() => layerScale(shown.map((g) => g.v), c.kind === 'diverging' || tx === 'bardiff' || tx === 'rest' ? 'diverging' : 'sequential',
    tx === 'raw' ? rangeMode : 'auto', c.max, view === 'diff' && diff ? diff.v : null), [shown, diff, view, rangeMode, c, tx]);

  // keyboard ←/→ and play in the one-at-a-time view
  useEffect(() => {
    if (view !== 'single') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
      if (e.key === 'ArrowRight') { setIdx((i) => (i + 1) % Math.max(1, rolls.length)); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { setIdx((i) => (i - 1 + rolls.length) % Math.max(1, rolls.length)); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, rolls.length]);
  useEffect(() => {
    if (!playing || view !== 'single') return;
    const id = window.setInterval(() => setIdx((i) => (i + 1) % Math.max(1, rolls.length)), speed * 1000);
    return () => window.clearInterval(id);
  }, [playing, speed, view, rolls.length]);

  const open = (g: Grid, h: Hover) => {
    const b = g.bars[h.pos];
    if (b && view !== 'diff') { if (Lk.look) { Lk.look(b.uid); return; } nav(yAxis === 'time' ? barHref(b.uid) : `${barHref(b.uid)}?layer=${g.rows[h.row - 1]}`); } // the cell's own layer number (the minutes axis: the bar)
  };
  const { axis, box } = useRollAxis(eq, product, rolls); // RC5 4: the bars on the analysis tabs' common axis (the 차이 view: by position)
  // RC7 3-3: [색 맞춤] — the colour range from the cells in view (the bars in the zoom × the layers in the layer zoom), and it
  // follows the zoom while on; off = the selected rolls' whole range (as before)
  const [fitVis, setFitVis] = useWinOptOr<boolean>('heat.fitVis', useState(false)); // (the kind's in a 2판 window)
  const axisTool = useUI((st) => st.axisTool);
  const rollZoom = useUI((st) => st.rollZoom);
  const fitScale = useMemo<Scale | null>(() => {
    if (!fitVis || view === 'diff' || !axis) return null;
    const [r0, r1] = zoom ?? [1, L];
    const sub = shown.map((g) => {
      const out: number[] = [];
      g.bars.forEach((b, p) => {
        const sl = b ? axis.slot(b.uid) : null;
        if (!sl || sl[1] <= 0 || sl[0] >= axis.plotW) return;
        for (let l = r0; l <= r1; l++) { const v = g.v[p * g.L + l - 1]; if (Number.isFinite(v)) out.push(v); }
      });
      return Float32Array.from(out);
    });
    if (scale.kind !== 'diverging' && scale.kind !== 'sequential') return null; // (the grade colours: no range to fit)
    return layerScale(sub, scale.kind, 'auto', c.max, null);
  }, [fitVis, view, axis, zoom, L, shown, scale.kind, c.max, rollZoom]); // eslint-disable-line react-hooks/exhaustive-deps
  const sc = fitScale ?? scale;
  // RC7 3-2 · 3-4: drag = a bar range (the one selection), right click = the menu (lib/chartMenus), Esc = let it go
  const [span, setSpan] = useState<[string, string] | null>(null);
  const letGo = useLinkSpanFollow(Lk, span, setSpan); // (RC8 묶음 B · U-7: the one selection's span — let go everywhere) (검토 S7-147 §2: through the window's link — the group's span in a 2판 window)
  const spanUids = (sp: [string, string]) => { if (!axis) return []; const a = axis.index.get(sp[0]), e = axis.index.get(sp[1]); return a == null || e == null ? [] : axis.bars.slice(Math.min(a, e), Math.max(a, e) + 1).map((b) => b.uid); };
  const lab = (u: string) => axis?.bars.find((b) => b.uid === u)?.label ?? u.split('|')[3] ?? u;
  const zoomTo = (sp: string[]) => { const ka = axis?.index.get(sp[0]), kz = axis?.index.get(sp[sp.length - 1]); if (ka != null && kz != null) useUI.getState().set({ rollZoom: [ka, kz + 1] }); };
  const menuAt = (uid: string, x: number, y: number, layer: number | null) => {
    if (span) {
      const sp = spanUids(span);
      if (!sp.includes(uid)) { letGo(); return true; }
      Lk.menu({ uid, ...barSpanMenu({ first: lab(sp[0]), last: lab(sp[sp.length - 1]), n: sp.length, open: () => (Lk.look ? Lk.look(sp[0]) : nav(barHref(sp[0]))), zoom: () => zoomTo(sp), clear: () => letGo() }, x, y, 'heatmap') });
      return true;
    }
    Lk.menu({ uid, ...barPointMenu({ label: `${lab(uid)}${layer != null ? ` · ${layer}층` : ''}`, open: () => (Lk.look ? Lk.look(uid) : nav(`${barHref(uid)}${layer != null ? `?layer=${layer}` : ''}`)), fit: () => setFitVis(true),
      full: () => { useUI.getState().set({ rollZoom: null }); setZoom(null); }, layers: false }, x, y, 'heatmap') });
    return true;
  };
  const panelProps = { scale: sc, hover, setHover, zoom, setZoom, L, nCols, unit: view === 'diff' ? `Δ ${c.unit}` : c.unit, onOpen: open, selUid, recurring: recurring ?? [],
    axis: view === 'diff' ? null : axis, onBar, span, menuAt,
    onSpan: (a: string, b: string) => { setSpan([a, b]); Lk.choose({ uid: a, span: { bars: [a, b], layers: null } }); }, hasSel: () => !!span, clearSel: () => letGo() };
  const H_AVAIL = 560;
  const sideH = Math.max(160, Math.floor(H_AVAIL / Math.max(1, grids.length)));

  return (
    <div className="lh" data-testid="layer-heatmaps" data-parity={parity} ref={box}>
      <PositionLine eq={eq} product={product} rolls={rolls} testid="lh-position" />
      <div className="row lh-bar">
        {V.hosted ? ( // (S5-31 §3 ②: a 2판 window — the window's head names it · the description is the reference's tooltip; the reference stays)
          <span className="small muted" title={wd('baro.hm.desc', {}, 'x = 롤 안 bar 위치(bar 1 왼쪽, 매트릭스와 같은 열) · y = 층(1층 아래) · 설계 홀짝 오프셋 제거 후 ')}><b data-testid="heatmap-ref">{data?.[0]?.reference ?? '…'}</b></span>
        ) : (<>
        <span className="panel-title">{wd('baro.hm.title', {}, '선택 롤 층 히트맵')}</span>
        <span className="small muted">{wn('baro.hm.desc', {}, 'x = 롤 안 bar 위치(bar 1 왼쪽, 매트릭스와 같은 열) · y = 층(1층 아래) · 설계 홀짝 오프셋 제거 후 ')}<b data-testid="heatmap-ref">{data?.[0]?.reference ?? '…'}</b></span>
        </>)}
        {recurring && <span className="small" data-testid="lh-recurring" data-n={recurring.length} title="같은 신호의 계단·꺾임이 ±5층 안에 bar 3개 이상·롤의 30 % 이상 — 보라 점선"
          style={{ color: recurring.length ? '#7A4FD0' : 'var(--muted)' }}>{recurring.length ? wd('baro.hm.recur', { n: recurring.length }, `◎ 반복 층 ${recurring.length}`) : wd('baro.hm.recurNone', {}, '반복 층 없음')}</span>}
        {!V.hosted && timeAxis && view !== 'diff' && ( // (5단계 차례 7 걸음 7: a 2판 window — its tool row · options have these)
          <div className="seg" role="group" aria-label="세로축" data-testid="hm-y" data-y={yAxis}>
            {([['layer', '층'], ['time', '경과 시간']] as const).map(([k, l]) => <button key={k} type="button" className={yAxis === k ? 'on' : ''} data-testid={`hm-y-${k}`}
              title={k === 'time' ? '세로 = bar 의 첫 층부터 지난 분 (쌓는 속도가 다르면 층 번호와 다름)' : undefined} onClick={() => setYAxis(k)}>{l}</button>)}
          </div>)}
        {timeAxis && timeAxis.r2Layer != null && timeAxis.r2Time != null && (
          <span className="small muted" data-testid="hm-y-verdict" title="행(층 또는 시간 구간) 평균이 칸 값의 변동을 설명하는 몫 R²">
            {Math.max(timeAxis.r2Layer, timeAxis.r2Time) < 0.05 ? wd('baro.hm.yNone', {}, '세로축: 어느 쪽으로도 뚜렷한 무늬 없음')
              : timeAxis.r2Layer >= timeAxis.r2Time ? wd('baro.hm.yLayer', { a: timeAxis.r2Layer.toFixed(2), b: timeAxis.r2Time.toFixed(2) }, `세로축: 층 번호가 무늬를 더 설명 (R² 층 ${timeAxis.r2Layer.toFixed(2)} · 시간 ${timeAxis.r2Time.toFixed(2)}) — 높이에 따른 원인 가능성`)
                : wd('baro.hm.yTime', { a: timeAxis.r2Time.toFixed(2), b: timeAxis.r2Layer.toFixed(2) }, `세로축: 경과 시간이 무늬를 더 설명 (R² 시간 ${timeAxis.r2Time.toFixed(2)} · 층 ${timeAxis.r2Layer.toFixed(2)}) — 시간에 따른 원인(온도·정지 뒤) 가능성`)}</span>)}
        {!V.hosted && !q && view !== 'diff' && (
          <div className="seg" role="group" aria-label="가공" data-testid="hm-tx" data-tx={tx} style={{ marginLeft: 'auto' }}>
            {TX.map(([k, l, t]) => <button key={k} type="button" className={tx === k ? 'on' : ''} data-testid={`hm-tx-${k}`} title={t || undefined}
              onClick={() => setTx(k)}>{l}</button>)}
          </div>)}
        {!V.hosted && <div className="seg" role="group" aria-label="보기 방식" style={{ marginLeft: !q && view !== 'diff' ? 6 : 'auto' }}>
          {([['join', '이어 붙이기'], ['side', '롤마다'], ['single', '한 장씩'], ['diff', '차이']] as [HeatView, string][]).map(([k, l]) => (
            <button key={k} type="button" className={view === k ? 'on' : ''} disabled={k === 'diff' && rolls.length !== 2}
              title={k === 'diff' && rolls.length !== 2 ? '롤을 정확히 2개 선택하면 쓸 수 있습니다' : undefined} onClick={() => setView(k)}>{l}</button>
          ))}
        </div>}
      </div>
      {!V.hosted && <div className="row lh-bar">
        <AnalysisBadges screen="heatmap" />
      </div>}
      <div className="row lh-bar">
        {!V.hosted && <><label className="small muted" htmlFor="lhp">값</label>
        <span className="seg" role="group" aria-label="색" data-testid="lh-colour" data-colour={colour}>
          {([['now', '지금 값'], ['mode', '모드(8)'], ['cam', '카메라별']] as const).map(([k, l]) => (
            <button key={k} type="button" className={colour === k ? 'on' : ''} data-testid={`lh-colour-${k}`} onClick={() => setColour(k)}>{l}</button>))}
        </span>
        {colour === 'now' && <select id="lhp" className="select sm" value={param} onChange={(e) => setParam(e.target.value as LayerParam)}>
          {PARAMS.map((k) => <option key={k} value={k}>{optionLabel(k, CFG[k])}</option>)}
        </select>}</>}
        {colour === 'mode' && <select className="select sm" data-testid="lh-mode" value={subKey} onChange={(e) => setSub(e.target.value)}>
          {['Tx', 'Ty', 'Sx', 'Sy', 'Ax', 'By', 'Kx', 'Ky'].map((m) => <option key={m} value={m}>{Lko(`rtmode_${m}`)}</option>)}</select>}
        {colour === 'cam' && <select className="select sm" data-testid="lh-cam" value={subKey} onChange={(e) => setSub(e.target.value)}>
          {cams.flatMap((n) => [`${n}x`, `${n}y`]).map((k) => <option key={k} value={k}>{k.replace(/([xy])$/, (m) => ` ${m.toUpperCase()}`)}</option>)}</select>}
        {pattern && <span className="chip" data-testid="lh-pattern" title="보이는 칸 값의 분산을 나눔: 층마다의 평균(가로 띠 — 같은 층 번호에서 되풀이) · bar 마다의 평균(세로 줄 — bar 의 시작값) · 나머지">
          {wn('baro.hm.pattern', { a: pattern[0], b: pattern[1], c: pattern[2] }, <>가로 띠 {pattern[0]} % · 세로 줄 {pattern[1]} % · 나머지 {pattern[2]} %</>)}</span>}
        {!V.hosted && <ParitySelect />}
        {!q && !V.hosted && <RangeSelect id="lhr" autoNote="p2–p98, 선택 롤 전체" fixedNote={`${c.kind === 'diverging' ? '±' : '0…'}${c.max} ${c.unit}`} />}
        {q && view !== 'diff' ? <QualityBar q={q} limits={grids.find((g) => g.bars.some((b) => b?.limits))?.bars.find((b) => b?.limits)?.limits ?? null} />
          : <ColorBar scale={sc} unit={view === 'diff' ? `Δ ${c.unit}` : c.unit} />}
        {data && data.length > 0 && data.every((d) => d.bars.length > 0 && !d.max_layer) && <span className="small warn-txt" data-testid="lh-nolayers">고른 롤에 셈한 층 값이 없음 — bar 모두 쓸 수 있는 bar 가 아님(층 수 모자람 따위 · 롤 매트릭스의 줄)</span>}{/* (검토 S8-13b §2-2: not 1-layer columns with no word) */}
        {noQuality && <span className="small warn-txt" data-testid="lh-quality-none">{wd('baro.hm.qualityNone', {}, 'GRADE·마진율은 DB 데이터셋만 (이 데이터셋에는 값 없음)')}</span>}
        {!V.hosted && <ChartTools name="heatmap" tool={axisTool} setTool={(t) => useUI.getState().set({ axisTool: t })} onFullRange={() => useUI.getState().set({ rollZoom: null })} onValueFit={() => setFitVis(true)} noParity />}
        {!V.hosted && view !== 'diff' && <button type="button" className={`btn sm${fitVis ? ' on' : ''}`} aria-pressed={fitVis} data-testid="lh-fit" title="색 범위를 보이는 칸(확대한 bar · 층)에 맞춤 — 다시 누르면 고른 롤 전체" onClick={() => setFitVis(!fitVis)}>색 맞춤</button>}
        {zoom && <button type="button" className="btn sm" onClick={() => setZoom(null)}>{wn('baro.hm.unzoom', { a: rows[zoom[0] - 1], b: rows[zoom[1] - 1] }, <>층 확대 해제 ({rows[zoom[0] - 1]}–{rows[zoom[1] - 1]}층)</>)}</button>}
        {span && <span className="row" style={{ gap: 6 }} data-testid="lh-span">{wn('baro.hm.sel', {}, '선택: ')}<b>{lab(spanUids(span)[0] ?? span[0])} ~ {lab(spanUids(span).slice(-1)[0] ?? span[1])}</b> ({spanUids(span).length}개)
          <button type="button" className="btn sm" onClick={() => (Lk.look ? Lk.look(spanUids(span)[0] ?? span[0]) : nav(barHref(spanUids(span)[0] ?? span[0])))}>{wd('baro.hm.openBar', {}, 'Bar 보기에서 열기')}</button>
          <button type="button" className="btn sm" onClick={() => zoomTo(spanUids(span))}>{wd('baro.hm.zoomSpan', {}, '이 구간 확대')}</button>
          <button type="button" className="btn sm" aria-label="선택 해제" onClick={() => letGo()}>{wd('baro.hm.clear', {}, '해제')}</button></span>}
        {!V.hosted && <span className="small muted" data-testid="lh-hint">휠 = 페이지 · {keyName()}+휠 = bar 확대 (왼쪽 층 눈금 위 = 층 확대) · Shift+휠·끌기 = 이동 · 클릭 = 선택 · 두 번 클릭 = ④ Bar 보기(그 층)</span>}
      </div>
      {fallback && !V.hosted && <div className="small warn-txt">행 머리글을 클릭해 롤 선택 — 지금은 첫 롤 {rolls[0]} 을 보여 줍니다</div>}
      {!data && <LoadState err={err} onRetry={retry} compact />}

      {data && view !== 'diff' && axis && <BarAxisHead axis={axis} selUid={selUid} testid="lh-axis-head" />}
      {data && view === 'join' && joined && <HeatPanel g={joined} height={H_AVAIL - 60} {...panelProps} nCols={joined.nCols} />}
      {data && view === 'side' && (
        <div className="lh-stack" style={{ maxHeight: H_AVAIL + 40 }}>
          {panels.map((g) => <HeatPanel key={g.title} g={g} height={sideH} {...panelProps} />)}
        </div>
      )}
      {data && view === 'single' && panels[idx] && (
        <>
          <div className="row lh-bar">
            <button type="button" className="btn sm" aria-label="이전 롤" onClick={() => setIdx((i) => (i - 1 + grids.length) % grids.length)}>◀</button>
            <span className="panel-title" data-testid="lh-index">{rollShown(grids[idx].title, V.hosted)} ({idx + 1}/{grids.length})</span>
            <button type="button" className="btn sm" aria-label="다음 롤" onClick={() => setIdx((i) => (i + 1) % grids.length)}>▶</button>
            <button type="button" className={`btn sm${playing ? ' primary' : ''}`} onClick={() => setPlaying(!playing)}>{playing ? '■ 정지' : '▶ 재생'}</button>
            <select className="select sm" aria-label="재생 간격" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {[0.5, 1, 2].map((s) => <option key={s} value={s}>{s} s</option>)}
            </select>
            <span className="small muted">←/→ 키로 넘기기 · 생산 순서</span>
          </div>
          <div className="lh-thumbs">
            {grids.map((g, i) => (
              <button key={g.title} type="button" className={i === idx ? 'on' : ''} onClick={() => setIdx(i)} title={g.sub}>
                <Thumb g={g} scale={scale} /><span>{rollShown(g.title, V.hosted)}</span>
              </button>
            ))}
          </div>
          <HeatPanel g={panels[idx]} height={H_AVAIL - 80} {...panelProps} />
        </>
      )}
      {data && view === 'diff' && diff && <HeatPanel g={diff} height={H_AVAIL - 60} {...panelProps} />}
    </div>
  );
}

/** Legend of the GRADE / min 마진율 values (lib/grade colours, the first bar's A / B / C bands). */
function QualityBar({ q, limits }: { q: Quality; limits: [number | null, number | null, number | null] | null }) {
  if (q === 'grade') {
    return (
      <span className="row small" style={{ gap: 4 }} data-testid="lh-legend-grade">
        {GRADES.map((g) => (
          <span key={g} className="row" style={{ gap: 2 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: GRADE_COLORS[g], display: 'inline-block' }} />{g === 'E' ? E_LEGEND : g}
          </span>
        ))}
      </span>
    );
  }
  const [a, b, cc] = limits ?? [null, null, null];
  const stops = Array.from({ length: 21 }, (_, i) => { const [r, g, bb] = marginRgb(i * 5, a, b, cc); return `rgb(${r | 0},${g | 0},${bb | 0})`; });
  return (
    <span className="row small" style={{ gap: 4 }} data-testid="lh-legend-margin">
      <span className="muted">0</span>
      <span style={{ position: 'relative', width: 100, height: 10, display: 'inline-block' }}>
        <span style={{ position: 'absolute', inset: 0, borderRadius: 3, background: `linear-gradient(90deg, ${stops.join(', ')})`, border: '1px solid var(--border)' }} />
        {[cc, b, a].map((x, i) => (x == null ? null : <span key={i} style={{ position: 'absolute', left: `${x}%`, top: -2, bottom: -2, width: 1, background: '#1C1F24' }} />))}
      </span>
      <span className="muted">100 % · C/B/A 하한 {a == null ? '없음' : `${fmt(cc, 0)}/${fmt(b, 0)}/${fmt(a, 0)}`} · bar 마다 자기 하한</span>
    </span>
  );
}

/** S5-31 §3 ①: a 2판 window's colour stops in its theme (the heat body names them); the old frame: none — as it was. */
function useStops(): Stops | undefined {
  const { pc, on } = usePaint();
  return on ? { div: DIV_STOPS.map((x, i) => pc(`heat-div-${i}`, x)), seq: SEQ_STOPS.map((x, i) => pc(`heat-seq-${i}`, x)) } : undefined;
}

function ColorBar({ scale, unit }: { scale: Scale; unit: string }) {
  const st = useStops();
  const stops = scale.kind === 'diverging' ? (st?.div ?? DIV_STOPS) : (st?.seq ?? SEQ_STOPS);
  return (
    <span className="row small" style={{ gap: 4 }} data-testid="lh-range" data-lo={scale.lo} data-hi={scale.hi}>
      <span className="muted">{fmt(scale.lo, 1)}</span>
      <span style={{ width: 90, height: 10, borderRadius: 3, background: `linear-gradient(90deg, ${stops.join(', ')})`, border: '1px solid var(--border)' }} />
      <span className="muted">{fmt(scale.hi, 1)} {unit}</span>
    </span>
  );
}

/** Offscreen image: one pixel per (column, layer) in the visible layer range; bar 1 leftmost (roll 1.2). */
function gridImage(g: Grid, scale: Scale, l0: number, l1: number, stops?: Stops): HTMLCanvasElement {
  const rows = l1 - l0 + 1;
  const img = document.createElement('canvas');
  img.width = g.nCols; img.height = rows;
  const ctx = img.getContext('2d')!;
  const id = ctx.createImageData(g.nCols, rows);
  for (let p = 0; p < g.nCols; p++) {
    const xi = p;
    for (let l = l0; l <= l1; l++) {
      const v = g.v[p * g.L + l - 1];
      const o = ((l1 - l) * g.nCols + xi) * 4; // top row = highest layer
      if (!Number.isFinite(v)) { id.data[o + 3] = 0; continue; }
      const lim = g.bars[p]?.limits;
      const [r, gg, b] = g.q === 'grade' ? hexRgb(GRADE_COLORS[GRADES[Math.round(v) - 1] ?? 'none'])
        : g.q === 'margin' ? marginRgb(v, lim?.[0], lim?.[1], lim?.[2]) : rgbAt(scale, v, stops);
      id.data[o] = r; id.data[o + 1] = gg; id.data[o + 2] = b; id.data[o + 3] = 255;
    }
  }
  ctx.putImageData(id, 0, 0);
  return img;
}

function Thumb({ g, scale }: { g: Grid; scale: Scale }) {
  const st = useStops(), stKey = st ? st.div.join() + st.seq.join() : '';
  const ref = useRef<HTMLCanvasElement>(null);
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(gridImage(g, scale, 1, g.L, st), 0, 0, c.width, c.height);
  }, [cvEpoch, g, scale, stKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} width={96} height={48} />;
}

function HeatPanel({ g, height, scale, hover, setHover, zoom, setZoom, L, nCols, unit, onOpen, selUid = null, recurring = [], axis = null, onBar, span = null, menuAt, onSpan, hasSel, clearSel }: {
  axis?: BarAxis | null; onBar?: (uid: string) => void; // RC5 4: each bar at its slot on the common axis (null: by position, the 차이 view)
  span?: [string, string] | null; menuAt?: (uid: string, x: number, y: number, layer: number | null) => boolean; onSpan?: (a: string, b: string) => void; hasSel?: () => boolean; clearSel?: () => void; // (RC7 3-2 · 3-4)
  g: Grid; height: number; scale: Scale; hover: Hover | null; setHover: (h: Hover | null) => void;
  zoom: [number, number] | null; setZoom: (z: [number, number] | null) => void; L: number; nCols: number; unit: string;
  onOpen: (g: Grid, h: Hover) => void; selUid?: string | null;
  recurring?: { roll_id: string; layer: number; signal: string; kind: string; n_bars: number; n_roll: number }[];
}) {
  const Lk = useWinLink(); // (검토 S7-144a: the pointer through the window's link — the group's ptr in a 2판 window, the global one in the old frame)
  const host = useWinHost(); // (5단계 차례 7 걸음 9: a 2판 window gives the frame's tooltip)
  const { pc } = usePaint(); // (S5-31 §3 ①: a 2판 window's empty cells · gaps in its theme — the old frame: ink as it was)
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const leftEl = useRef<HTMLDivElement>(null);
  const picked = useSelection(); // (RC7 2-2: redrawn when the selection changes)
  const lastHover = useRef<Hover | null>(null);
  const { ref: navRef } = useAxisNav(axis, 'heatmap', () => cv.current?.getBoundingClientRect().left ?? 0, {
    span,
    onPick: (u) => {  // RC7 2-2: the cell's bar and its layer are the one selection (the animation and the other windows follow)
      onBar?.(u);
      const h = lastHover.current, L = h && g.bars[h.pos]?.uid === u ? g.rows[h.row - 1] : null;
      if (L != null) choose({ uid: u, layer: L, span: null });
    }, onOpen: () => { if (lastHover.current) onOpen(g, lastHover.current); }, onSpan: (a, b) => onSpan?.(a, b) }, {
    onContext: (u, x, y) => { const b = axis?.bars[Math.max(0, Math.min(axis.bars.length - 1, Math.floor(u)))]; const h = lastHover.current;
      return b ? menuAt?.(b.uid, x, y, h && g.bars[h.pos]?.uid === b.uid ? g.rows[h.row - 1] : null) ?? false : false; },
    hasSelection: () => hasSel?.() ?? false, onClear: () => clearSel?.(),
    // RC7 3-2: Shift + wheel = the vertical (layer) axis about the mouse, as the value axis of the other charts (the
    // layer numbers at the left keep the zoom key + wheel)
    valueAt: (_x, y) => { const r = cv.current?.getBoundingClientRect(), g0 = geo.current; return r ? g0.l0 + (g0.height - (y - r.top)) / g0.ky : 1; },
    onValueZoom: (f, at) => {
      const { l0: a0, l1: b0 } = geo.current, c0 = at ?? (a0 + b0) / 2, span = Math.max(10, Math.min(L, (b0 - a0 + 1) * f));
      let a = Math.round(c0 - (c0 - a0) * (span / (b0 - a0 + 1)));
      a = Math.max(1, Math.min(L - Math.round(span) + 1, a));
      const b = Math.min(L, a + Math.round(span) - 1);
      setZoom(a <= 1 && b >= L ? null : [a, b]);
    } });
  const hasAxis = !!axis;
  const setCanvas = useCallback((el: HTMLCanvasElement | null) => { cv.current = el; navRef(hasAxis ? el : null); }, [navRef, hasAxis]);
  const [W, setW] = useState(800);
  const [local, setLocal] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, []);
  const [l0, l1] = zoom ?? [1, L];
  const kx = fitKx('bar', W, nCols);
  const ky = height / (l1 - l0 + 1);
  const st = useStops(), stKey = st ? st.div.join() + st.seq.join() : '';
  const img = useMemo(() => gridImage(g, scale, l0, l1, st), [g, scale, l0, l1, stKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const slotOf = (p: number): [number, number] | null => {  // a column's [x, width] — on the common axis or by position
    if (!axis) return [p * kx, kx]; // roll 1.2: left = stacked first
    const uid = g.bars[p]?.uid, sl = uid ? axis.slot(uid) : null;
    return sl && sl[1] > 0 && sl[0] < axis.plotW ? [Math.max(0, sl[0]), Math.min(axis.plotW, sl[1]) - Math.max(0, sl[0])] : null;
  };
  const colX = (p: number) => slotOf(p)?.[0] ?? -1e6;
  const colW = (p: number) => slotOf(p)?.[1] ?? 0;
  const cols = Array.from({ length: nCols }, (_, p) => p).filter((p) => slotOf(p) != null);
  const xMin = cols.length ? Math.min(...cols.map(colX)) : 0, xMax = cols.length ? Math.max(...cols.map((p) => colX(p) + colW(p))) : 0;
  const layerY = (l: number) => height - (l - l0 + 1) * ky; // top of layer l's row
  // (RC7 묶음 7 B17: a layer NUMBER → its row — 홀수층 · 짝수층 grids hold every other layer, so number ≠ row; the nearest row)
  const rowOfLayer = (n: number) => { let best = 1, d = Infinity; g.rows.forEach((x, i) => { const e = Math.abs(x - n); if (e < d) { d = e; best = i + 1; } }); return best; };

  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(W * dpr); c.height = Math.round(height * dpr);
    c.style.width = `${W}px`; c.style.height = `${height}px`;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, height);
    ctx.imageSmoothingEnabled = false;
    cols.forEach((p) => {  // each column into its slot
      ctx.fillStyle = pc('heat-empty', ink('#F4F5F7')); ctx.fillRect(colX(p), 0, colW(p), height);
      ctx.drawImage(img, p, 0, 1, img.height, colX(p), 0, colW(p), height);
    });
    ctx.fillStyle = pc('heat-gap', ink('#FFFFFF'));
    cols.forEach((p) => { if (colW(p) >= 6) ctx.fillRect(colX(p) - 0.5, 0, 1, height); });
    g.bars.forEach((b, p) => {
      if (!b?.restarts || !slotOf(p)) return;
      const s = Math.min(9, colW(p) / 2);
      ctx.fillStyle = ink('#5B6470');
      ctx.beginPath();
      ctx.moveTo(colX(p) + 1, 0); ctx.lineTo(colX(p) + 1 + s, 0); ctx.lineTo(colX(p) + 1, s); ctx.closePath();
      ctx.fill();
    });
    // C4: per grade, a line through the layer where each bar dropped to it (broken where a bar did not)
    let dropPts = 0;
    for (const to of ['B', 'C', 'D'] as const) {
      ctx.strokeStyle = gradeColor(to);
      ctx.lineWidth = 2;
      ctx.beginPath();
      let on = false;
      g.bars.forEach((b, p) => {
        const d = b?.drops?.find((x) => x.to === to);
        const dr = d ? rowOfLayer(d.layer) : 0;
        if (!d || dr < l0 || dr > l1 || !slotOf(p)) { on = false; return; }
        const x = colX(p) + colW(p) / 2, y = layerY(dr) + ky / 2;
        if (on) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        on = true;
        dropPts++;
        ctx.fillStyle = gradeColor(to);
        ctx.fillRect(x - 2, y - 2, 4, 4);
      });
      ctx.stroke();
    }
    c.dataset.dropPoints = String(dropPts);
    const sp = selUid ? g.bars.findIndex((b) => b?.uid === selUid) : -1;  // R11: the bar chosen on the run chart / ④
    c.dataset.selCol = String(sp);
    // K3 반복 층: an event layer recurring in this roll's bars — a dashed line across with its count
    const rec = recurring.filter((r) => r.roll_id === g.title && rowOfLayer(r.layer) >= l0 && rowOfLayer(r.layer) <= l1);
    c.dataset.recurring = String(rec.length);
    rec.forEach((r) => {
      const y = layerY(rowOfLayer(r.layer)) + ky / 2;
      ctx.strokeStyle = '#7A4FD0'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(xMin, y); ctx.lineTo(xMax, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#7A4FD0'; ctx.font = '10px system-ui'; ctx.textBaseline = 'bottom';
      ctx.fillText(`◎ ${r.layer}층 ${r.kind === 'step' ? '계단' : '꺾임'} ${r.n_bars}/${r.n_roll} bar`, xMin + 3, y - 2);
    });
    // RC7 3-2 · 2-2: the chosen bar range — this chart's own, else the one selection's (chosen on the run chart, the trend band,
    // a separate window); a layer range of one bar is a band across its rows
    const spanShown = span ?? picked.span?.bars ?? (picked.span?.layers && picked.uid ? [picked.uid, picked.uid] as [string, string] : null); // (④'s layer range: on its bar)
    if (spanShown && axis) {
      const a = axis.slot(spanShown[0]), z = axis.slot(spanShown[1]);
      if (a && z) {
        const l = Math.max(0, Math.min(a[0], z[0])), r = Math.min(axis.plotW, Math.max(a[1], z[1]));
        const ly = !span && picked.span?.layers ? [layerY(Math.min(rowOfLayer(picked.span.layers[1]), l1)), layerY(Math.max(rowOfLayer(picked.span.layers[0]), l0)) + ky] : [0, height];
        ctx.fillStyle = 'rgba(31,95,191,0.15)'; ctx.fillRect(l, ly[0], Math.max(1, r - l), Math.max(1, ly[1] - ly[0]));
      }
    }
    c.dataset.span = spanShown ? spanShown.join('~') : '';
    if (sp >= 0 && slotOf(sp)) { ctx.strokeStyle = '#1F5FBF'; ctx.lineWidth = 2; ctx.strokeRect(colX(sp) + 1, 1, Math.max(2, colW(sp) - 2), height - 2); }
    // RC7 2-2: the chosen layer of that bar (from any view or window) — a line across its column
    const base = (u: string | null | undefined) => (u ?? '').replace(/\|S\d+$/, '');
    const slRow = sp >= 0 && picked.layer != null && base(picked.uid) === base(g.bars[sp]?.uid) ? rowOfLayer(picked.layer) : null;
    const sl = slRow != null && slRow >= l0 && slRow <= l1 ? picked.layer : null;
    c.dataset.selLayer = sl == null ? '' : String(sl);
    if (sl != null && slotOf(sp)) { const y = layerY(slRow!) + ky / 2; ctx.strokeStyle = '#1F5FBF'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(colX(sp) - 3, y); ctx.lineTo(colX(sp) + colW(sp) + 3, y); ctx.stroke(); }
    c.dataset.drawn = String(Number(c.dataset.drawn ?? 0) + 1);
    if (!axis && hover && slotOf(hover.pos)) {  // (the 차이 view: its own hover; the axis mode: the marks layer)
      ctx.strokeStyle = ink('rgba(28,31,36,.75)');
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      const x = colX(hover.pos) + colW(hover.pos) / 2, y = layerY(hover.row) + ky / 2;
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x, height);
      if (hover.row >= l0 && hover.row <= l1) { ctx.moveTo(xMin, y); ctx.lineTo(xMax, y); }
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }); // cheap: redraw on every render (hover is shared across panels)

  // RC6 MULTIWINDOW 4.1 표시 겹 (the axis mode): the pointer's bar · layer — this panel's mouse, another panel's, another
  // window's — on a canvas over the map, redrawn once per frame from the pointer store; the map itself is not redrawn
  const ov = useRef<HTMLCanvasElement>(null);
  const geo = useRef({ slotOf, colX, colW, layerY, l0, l1, ky, xMin, xMax, W, height, g });
  geo.current = { slotOf, colX, colW, layerY, l0, l1, ky, xMin, xMax, W, height, g };
  const drawMarks = useCallback(() => {
    const c = ov.current, q = geo.current;
    if (!c || !hasAxis) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(q.W * dpr) || c.height !== Math.round(q.height * dpr)) { c.width = Math.round(q.W * dpr); c.height = Math.round(q.height * dpr); c.style.width = `${q.W}px`; c.style.height = `${q.height}px`; }
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, q.W, q.height);
    const pt = Lk.getPointer(); // (검토 S7-144a: the group's pointer — a 2판 window's link; the old frame's link is the global one)
    const pos = pt.uid ? q.g.bars.findIndex((b) => b?.uid === pt.uid) : -1;
    const row = pos >= 0 && pt.layer != null ? q.g.rows.indexOf(pt.layer) + 1 : 0;
    c.dataset.pointer = pos >= 0 ? `${pos}|${row}` : '';
    c.dataset.drawn = String(Number(c.dataset.drawn ?? 0) + 1);
    if (pos < 0 || !q.slotOf(pos)) return;
    ctx.strokeStyle = ink('rgba(28,31,36,.75)'); ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
    const x = q.colX(pos) + q.colW(pos) / 2;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, q.height);
    if (row >= q.l0 && row <= q.l1) { const y = q.layerY(row) + q.ky / 2; ctx.moveTo(q.xMin, y); ctx.lineTo(q.xMax, y); }
    ctx.stroke(); ctx.setLineDash([]);
  }, [cvEpoch, hasAxis, Lk]);
  useEffect(() => { drawMarks(); }); // (this panel's own changes: zoom, size, data)
  useEffect(() => {
    let raf = 0;
    const off = Lk.subscribePointer(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawMarks(); }); });
    return () => { off(); if (raf) cancelAnimationFrame(raf); };
  }, [drawMarks, Lk]);
  const tipSet = useRef<((t: { text: string; x: number; y: number } | null) => void) | null>(null);

  useEffect(() => {
    const c = cv.current, left = leftEl.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      if (!wheelZooms(e)) return; // a plain wheel scrolls the page (RC5 2.2)
      if (axis && e.currentTarget !== left) return; // on the common axis the plot zooms the bars (useAxisNav); the layer numbers zoom the layers
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const at = l0 + (height - (e.clientY - r.top)) / ky;
      const f = Math.exp(e.deltaY * 0.003);
      const span = Math.max(10, Math.min(L, (l1 - l0 + 1) * f));
      let a = Math.round(at - (at - l0) * (span / (l1 - l0 + 1)));
      a = Math.max(1, Math.min(L - Math.round(span) + 1, a));
      const b = Math.min(L, a + Math.round(span) - 1);
      setZoom(a <= 1 && b >= L ? null : [a, b]);
    };
    const els = [c, left].filter(Boolean) as HTMLElement[];
    els.forEach((el) => el.addEventListener('wheel', onWheel, { passive: false }));
    return () => els.forEach((el) => el.removeEventListener('wheel', onWheel));
  }, [l0, l1, ky, height, L, setZoom, axis]);

  const at = (e: React.MouseEvent): Hover | null => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let pos = cols.find((p) => x >= colX(p) && x < colX(p) + colW(p)) ?? -1;
    if (pos < 0 && cols.length && x >= xMax && x < xMax + 12) pos = cols[cols.length - 1]; // the right margin: the last column
    const row = Math.floor(l0 + (height - y) / ky);
    if (pos < 0 || pos >= nCols || row < l0 || row > l1) return null;
    return { pos, row };
  };
  const tipOf = (hover: Hover | null) => {
    if (!hover) return null;
    const b = g.bars[hover.pos];
    const v = g.v[hover.pos * g.L + hover.row - 1];
    const val = !Number.isFinite(v) ? '값 없음' : g.q === 'grade' ? `GRADE ${GRADES[Math.round(v) - 1]} (DB, 없으면 계산: 로드 시 N=20 기준)`
      : g.q === 'margin' ? `${fmt(v, 2)} % (DB, 없으면 계산: 로드 시 N=20 기준)` : `${fmt(v, 2)} ${unit}`;
    return `${b?.label ?? `위치 ${hover.pos + 1}`} · ${g.rows[hover.row - 1]}층 · ${val}${b?.layer_mismatch ? ` · 층수 불일치 ${b.n_layers}/${b.ref_layers ?? '?'}` : ''}${b?.restarts ? ` · 재시작(중단 ${b.aborted.map((a) => `${a.label} ${a.n_layers}층`).join(', ')})` : ''}`;
  };
  const tip = local ? tipOf(hover) : null;

  return (
    <div className="lh-panel" data-testid="lh-panel" data-roll={g.title} data-rows={g.L} data-first={g.rows[0]} data-last={g.rows[g.L - 1]}
      style={{ gridTemplateColumns: `${AXIS_L}px minmax(0, 1fr)`, columnGap: 0 }}>  {/* RC5 4: the name column of the common axis */}
      <div className="small muted lh-sub" style={{ gridColumn: '1 / -1' }} data-testid="lh-sub">{g.sub}</div>
      <div ref={leftEl} className="lh-left" style={{ display: 'flex', flexDirection: 'column', gap: 4, height, paddingRight: 6, minWidth: 0 }}>
      <div className="lh-head" title={g.sub}>
        <b>{rollShown(g.title, !!host)}</b><span className="small muted">{g.bars.filter(Boolean).length} bar</span>
      </div>
      <div className="lh-axis small muted" style={{ flex: 1, textAlign: 'right' }}>
        <span>{g.rows[l1 - 1]}층</span>
        <span>{g.rows[Math.round((l0 + l1) / 2) - 1]}층</span>
        <span>{g.rows[l0 - 1]}층</span>
      </div>
      </div>
      <div ref={wrap} style={{ position: 'relative', minWidth: 0 }}>
        <canvas ref={setCanvas} style={{ display: 'block', cursor: 'crosshair', touchAction: axis ? 'none' : undefined }}
          data-bar-x={JSON.stringify(cols.map((p) => [g.bars[p]?.uid ?? '', Math.round(colX(p) * 10) / 10]))} /* RC5 4: each bar's x (px from the canvas' left) */
          onPointerMove={(e) => {
            const h = at(e);
            lastHover.current = h;
            const r = e.currentTarget.getBoundingClientRect();
            if (axis) {  // RC6 MULTIWINDOW 4.1: no state of this panel — the marks layers and the tip listen
              Lk.setPointer(h ? g.bars[h.pos]?.uid ?? null : null, h ? g.rows[h.row - 1] ?? null : null);
              const t = tipOf(h);
              if (host?.tip) host.tip(t ? t.split('\n') : null, e.clientX, e.clientY); // (a 2판 window: the frame's tooltip — 걸음 9)
              else tipSet.current?.(t ? { text: t, x: e.clientX - r.left, y: e.clientY - r.top } : null);
              return;
            }
            setHover(h);
            setLocal(h ? { x: e.clientX - r.left, y: e.clientY - r.top } : null);
          }}
          onPointerLeave={() => { if (axis) { Lk.setPointer(null); if (host?.tip) host.tip(null, 0, 0); else tipSet.current?.(null); return; } setHover(null); setLocal(null); }}
          onClick={axis ? undefined : (e) => { const h = at(e); if (h) onOpen(g, h); }} // (the 차이 view: as before)
          onDoubleClick={axis ? undefined : () => { if (!detailOnDouble()) setZoom(null); }} />{/* (v0.7.0 new frame: the detail window — Home lets the zoom go) */}
        <canvas ref={ov} data-testid="lh-marks" style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} />
        {tip && local && <div className="mx-tip" style={{ left: Math.min(local.x + 12, W - 300), top: local.y + 12 }}><TipWho />{tip}</div>}
        {!host?.tip && <HeatTip bind={(f) => { tipSet.current = f; }} W={W} />}
      </div>
      <div />
      <div className="lh-ticks small muted" style={{ position: 'relative', height: 14 }}>
        {cols.filter((p) => colW(p) >= 22 || p % Math.ceil(22 / Math.max(1, colW(p))) === 0).map((p) => (
          <span key={p} style={{ position: 'absolute', left: colX(p) + colW(p) / 2, transform: 'translateX(-50%)' }}>{p + 1}</span>
        ))}
      </div>
      <div className="small" style={{ fontWeight: 700, fontSize: 10 }}>◂ bar 1 (먼저 쌓음) · 최근 ▸</div>
    </div>
  );
}

/** The heatmap's tip in the axis mode — its own small state, set from the panel's mouse (the panel never re-renders). */
function HeatTip({ bind, W }: { bind: (f: (t: { text: string; x: number; y: number } | null) => void) => void; W: number }) {
  const [t, setT] = useState<{ text: string; x: number; y: number } | null>(null);
  useEffect(() => { bind(setT); }, [bind]);
  return t ? <div className="mx-tip" data-testid="lh-tip" style={{ left: Math.min(t.x + 12, W - 300), top: t.y + 12 }}><TipWho />{t.text}</div> : null;
}
