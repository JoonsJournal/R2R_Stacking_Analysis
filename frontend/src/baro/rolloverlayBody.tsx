// rc5 #4 ③ (S9d 걸음 0 §3-3 · 검토 S7-81 — U-165 L8): 겹쳐 보기 — every bar of the picked rolls on one layer axis (the layer
// within its bar across, the Datum-relative value up — rc8's OverlayView, moved into a window): rows [카메라별 | 모드별] · up to
// four groups (equipment × model), each its colour (groupColor) — its bars thin, its middle line (the median of its bars at each
// layer) thick and its middle half a band · the current bar (the group's `sel`) bold · a click picks the nearest bar there.
// The data: each group's /fp-layers (a question of the store — nothing new reckoned). Up to ten rolls a group and 600 bars
// (검토 S7-81 Q1 · measured 12/3: one group of 10 rolls — 2.8 s · 9.8 MB); what is not drawn is said.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DetailRows } from '../core/frame';
import type { FpLayers } from '../api';
import { alignCams } from '../lib/fpLayersAlign';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { keyOf } from '../core/targets/types';
import { t } from '../core/terms';
import type { BodyProps, OptionDef } from '../core/windows/kind';
import { Ridge } from '../lib/ridge';
import { MANY_CURVES, STACK_OPTION } from './stackOption';
import { modesOf } from '../lib/animDraw';
import { fmt } from '../lib/format';
import type { Selection } from '../lib/link';
import { groupsOf } from './groupColor';
import { farBars, groupLayerN, layerX } from './rolloverlayPic';
import { FPRUN_OPTIONS } from './fprunOptions';
import { lastPointer, useChartNav } from '../lib/useChartNav';
import type { Tool } from '../lib/interaction';
import type { CommandDef } from '../core/commands/types';
import { kindTab } from '../core/windows/optionCommands';
import { useWindowHandlers } from '../core/app/handlers';
import { useCanvasEpoch } from '../lib/canvasKeep';

export const OVER_GROUPS = 4, OVER_ROLLS = 10, OVER_BARS = 600;
export const ROLLOVERLAY_OPTIONS: OptionDef[] = [
  { key: 'rowsBy', term: 'baro.opt.rolloverlay.rowsBy', scope: 'window', type: 'pick', toolsOne: true, initial: 'bycam', calc: false, onTarget: 'keep', place: { tools: 10, menu: true },
    values: [{ id: 'bycam', term: 'baro.opt.rolloverlay.rowsBy.bycam' }, { id: 'bymode', term: 'baro.opt.rolloverlay.rowsBy.bymode' }] },
  // (S9d §2: groups of different layer counts — the layer number, or the same length (each bar's layers stretched to the width))
  { key: 'xby', term: 'baro.opt.rollcmp.xby', scope: 'window', type: 'pick', toolsOne: true, initial: 'xpos', calc: false, onTarget: 'keep', place: { tools: 20, menu: true },
    values: [{ id: 'xpos', term: 'baro.opt.rolloverlay.xby.xpos' }, { id: 'xpct', term: 'baro.opt.rollcmp.xby.xpct' }] },
  // (S9d §3-3 '이 구간 겹쳐 보기': the group's span of bars (the FP 연속 차트's) — only those bars while on · off: all)
  // (검토 S7-83 §1 ①: a few far bars widened the axis — [가운데] the 1 ~ 99 % of the values (cut at the edge, marked) · [전체] all)
  { key: 'vfit', term: 'baro.opt.rolloverlay.vfit', scope: 'window', type: 'pick', toolsOne: true, initial: 'vmid', calc: false, onTarget: 'keep', place: { tools: 25, menu: true },
    values: [{ id: 'vmid', term: 'baro.opt.rolloverlay.vfit.vmid' }, { id: 'vall', term: 'baro.opt.rolloverlay.vfit.vall' }] },
  { key: 'spanOnly', term: 'baro.opt.rolloverlay.spanOnly', scope: 'window', type: 'flag', initial: true, calc: false, onTarget: 'keep', place: { tools: 30, menu: true } },
  // (U-185 · 검토 S7-95a §2-1: the FP continuous chart's controls — its options exactly · the rows keep their own value axes)
  ...['tool', 'autoFit'].map((k) => FPRUN_OPTIONS.find((o) => o.key === k)!), STACK_OPTION]; // (능선 걸음 4 · 자리 6)
/** U-185: 전체 보기 · 값 맞춤 (the FP continuous chart's words · the window's handlers). */
export const ROLLOVERLAY_COMMANDS: CommandDef[] = [
  { id: 'rolloverlay.full', term: 'baro.cmd.fprun.full', one: 'baro.cmd.fprun.fullOne', icon: 'fit', scope: 'window', needs: 'view', place: { ribbon: { tab: kindTab('rolloverlay'), group: 'baro.cmd.fprun.g.look' }, tools: 60, search: true } },
  { id: 'rolloverlay.valueFit', term: 'baro.cmd.fprun.valueFit', one: 'baro.cmd.fprun.valueFitOne', icon: 'fity', scope: 'window', needs: 'view', place: { ribbon: { tab: kindTab('rolloverlay'), group: 'baro.cmd.fprun.g.look' }, menu: 'other', tools: 70, search: true } },
];
/** U-185: what a row is given — the X window (the layer position 0 ~ 1 — every row the same) · its own value window · the tool. */
type OverNav = { xr: [number, number] | null; setXr: (r: [number, number] | null) => void; ym: [number, number] | null; setYm: (r: [number, number] | null) => void; tool: Tool; setTool: (t: Tool) => void; autoFit: boolean; home: () => void };

/** The bars of a span (first · last uid — in the data's order) of the group that has both; the others none. null: no span. */
export function spanBars(d: FpLayers, span: [string, string] | null | undefined): FpLayers['bars'] | null {
  if (!span) return null;
  const a = d.bars.findIndex((b) => b.uid === span[0]), z = d.bars.findIndex((b) => b.uid === span[1]);
  if (a < 0 || z < 0) return [];
  return d.bars.slice(Math.min(a, z), Math.max(a, z) + 1);
}
const MODES = ['Tx', 'Ty', 'Sx', 'Sy', 'Ax', 'By', 'Kx', 'Ky'];
const NO_SEL: Selection = { roll: null, uid: null, layer: null, span: null, from: '', at: 0, n: 0 };

type Group = ReturnType<typeof groupsOf<BodyProps['resolved']['units'][number]>>[number];
export type OverBar = { uid: string; label: string; roll: string; v: (number | null)[] };
export type OverRow = { key: string; name: string; groups: { key: string; color: string; name: string; bars: OverBar[] }[] };

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const quant = (xs: number[], q: number) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

/** A group's rows: per camera (x · y) or per mode (rc8's rowsOf) — each bar's values along its layers. */
export function rowsOfGroup(d: FpLayers, by: 'bycam' | 'bymode'): { key: string; name: string; bars: OverBar[] }[] {
  if (by === 'bymode') {
    const per = d.bars.map((b) => b.layer.map((_, k) => modesOf(d, d.cams.map((_c, c) => { const m = b.rel[k]?.[c]; return m && m[0] != null && m[1] != null ? [m[0], m[1]] as [number, number] : null; }))));
    if (per.every((bar) => bar.every((x) => x == null))) return [];
    return MODES.map((m, j) => ({ key: m, name: m, bars: d.bars.map((b, i) => ({ uid: b.uid, label: b.label, roll: b.roll, v: per[i].map((x) => (x ? x[j] : null)) })) }));
  }
  return d.cams.flatMap((c, ci) => (['x', 'y'] as const).map((ax, ai) => ({ key: `${c.name}${ax}`, name: `${c.name} ${ax.toUpperCase()}`,
    bars: d.bars.map((b) => ({ uid: b.uid, label: b.label, roll: b.roll, v: b.layer.map((_, k) => b.rel[k]?.[ci]?.[ai] ?? null) })) })));
}

/** The rows the groups share (a camera every group has — the rest said) and the bars cut at OVER_BARS (the later groups' first). */
export function overRows(gs: { g: Pick<Group, 'key' | 'color' | 'eq' | 'product'>; d: FpLayers }[], by: 'bycam' | 'bymode'): { rows: OverRow[]; cut: number; notCommon: number } {
  let left = OVER_BARS, cut = 0;
  const kept = gs.map(({ g, d }) => { const n = Math.min(d.bars.length, Math.max(0, left)); cut += d.bars.length - n; left -= n; return { g, rows: rowsOfGroup({ ...d, bars: d.bars.slice(0, n) }, by) }; });
  const keys = kept.length ? kept.map((k) => new Set(k.rows.map((r) => r.key))).reduce((a, b) => new Set([...a].filter((x) => b.has(x)))) : new Set<string>();
  const all = new Set(kept.flatMap((k) => k.rows.map((r) => r.key)));
  const order = kept[0]?.rows.map((r) => r.key).filter((k) => keys.has(k)) ?? [];
  return { cut, notCommon: all.size - keys.size,
    rows: order.map((key) => ({ key, name: kept[0].rows.find((r) => r.key === key)!.name,
      groups: kept.map(({ g, rows }) => ({ key: g.key, color: g.color, name: `${g.eq} · ${g.product}`, bars: rows.find((r) => r.key === key)?.bars ?? [] })) })) };
}

/** Each bar's distance from its group's middle line (the mean |value − median| over its layers and the rows) — the 튐 of a bar. */
export function deviations(rows: OverRow[]): Map<string, { dev: number; group: string; label: string; roll: string }> {
  const acc = new Map<string, { s: number; n: number; group: string; label: string; roll: string }>();
  for (const r of rows) for (const g of r.groups) {
    const nL = g.bars.reduce((a, b) => Math.max(a, b.v.length), 0);
    const med = Array.from({ length: nL }, (_, k) => median(g.bars.map((b) => b.v[k]).filter((x): x is number => x != null && Number.isFinite(x))));
    for (const b of g.bars) { const a = acc.get(b.uid) ?? { s: 0, n: 0, group: g.key, label: b.label, roll: b.roll };
      b.v.forEach((x, k) => { const m = med[k]; if (x != null && Number.isFinite(x) && m != null) { a.s += Math.abs(x - m); a.n += 1; } }); acc.set(b.uid, a); }
  }
  return new Map([...acc.entries()].map(([u, a]) => [u, { dev: a.n ? a.s / a.n : 0, group: a.group, label: a.label, roll: a.roll }]));
}

/** The body's rows shared with the detail pane's parts in this page (computed once — nothing asked again; never sent out). */
const shared = new Map<string, OverRow[]>(), heard = new Map<string, Set<() => void>>();
const publish = (win: string, rows: OverRow[]) => { shared.set(win, rows); heard.get(win)?.forEach((f) => f()); };
function useShared(win: string): OverRow[] | null {
  return useSyncExternalStore((f) => { if (!heard.has(win)) heard.set(win, new Set()); heard.get(win)!.add(f); return () => { heard.get(win)?.delete(f); }; }, () => shared.get(win) ?? null);
}

/** A row's value range: [가운데] the 1 ~ 99 % of the groups' bar values (no room added — the far few are cut at the edge) ·
 *  [전체] all of them (검토 S7-83 §1 ①). */
export function valueRange(r: OverRow, all: boolean): [number, number] {
  const vs = r.groups.flatMap((g) => g.bars.flatMap((b) => b.v)).filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!vs.length) return [-1, 1];
  const a = all ? vs[0] : vs[Math.floor(vs.length * 0.01)], b = all ? vs[vs.length - 1] : vs[Math.min(vs.length - 1, Math.floor(vs.length * 0.99))];
  return a === b ? [a - 0.5, b + 0.5] : [a, b];
}

function Ask({ win, g, q, onData }: { win: string; g: Group; q: Question; onData: (key: string, d: FpLayers | null) => void }) {
  const r = useResult(`${win}:g:${g.key}`, q, 'sum');
  // (검토 S7-85b §2-3: each bar's cameras by name — a bar may lack one or have another order · alignCams keeps the same object when nothing moves)
  const raw = r.cell && !r.cell.old ? ((r.cell.data ?? null) as FpLayers | null) : null;
  const d = useMemo(() => (raw ? alignCams(raw) : null), [raw]);
  useEffect(() => { onData(g.key, d); }, [g.key, d]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const ROW_H = 110, AXIS_L = 92;

function Row({ r, nL, W, sel, col, pct, all, onPick, onTip, nav }: { r: OverRow; nL: number; W: number; sel: string | null; col: (n: string) => string; pct: boolean; all: boolean;
  onPick: (b: OverBar) => void; onTip: (lines: string[] | null, x: number, y: number) => void; nav: OverNav }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const CW = Math.max(200, W - AXIS_L - 16), H = ROW_H;
  // (a group's own layer count — under [같은 길이] its layers stretch to the width; else the layer number on one axis)
  const nOf = r.groups.map((g) => g.bars.reduce((a, b) => Math.max(a, b.v.length), 1));
  // (U-185: the X window in layer position 0 ~ 1 · [값 맞춤] — the row's range from the values inside it (the same 1 ~ 99 % rule) · a value zoom its own)
  const [xa, xb] = nav.xr ?? [0, 1];
  const pos = (gi: number, k: number) => (pct ? (k + 0.5) / nOf[gi] : (k + 0.5) / nL);
  const inWin = useMemo(() => (nav.xr && nav.autoFit ? { ...r, groups: r.groups.map((g, gi) => ({ ...g, bars: g.bars.map((b) => ({ ...b, v: b.v.map((v, k) => (pos(gi, k) >= xa && pos(gi, k) <= xb ? v : null)) })) })) } : r), [r, nav.xr?.[0], nav.xr?.[1], nav.autoFit, pct, nL]); // eslint-disable-line react-hooks/exhaustive-deps
  const [lo, hi] = useMemo(() => nav.ym ?? valueRange(inWin, all), [inWin, all, nav.ym?.[0], nav.ym?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => r.groups.map((g, gi) => Array.from({ length: nOf[gi] }, (_, k) => { const xs = g.bars.map((b) => b.v[k]).filter((x): x is number => x != null && Number.isFinite(x));
    return { m: median(xs), q1: quant(xs, 0.25), q3: quant(xs, 0.75) }; })), [r]); // eslint-disable-line react-hooks/exhaustive-deps
  const xg = (gi: number) => (k: number) => ((pos(gi, k) - xa) / Math.max(1e-9, xb - xa)) * CW, y = (v: number) => H - ((v - lo) / (hi - lo || 1)) * H;
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(CW * dpr); c.height = Math.round(H * dpr); c.style.width = `${CW}px`; c.style.height = `${H}px`;
    const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, CW, H);
    const line = (x: (k: number) => number, vs: (number | null)[], stroke: string, width: number, alpha: number) => {
      g.strokeStyle = stroke; g.lineWidth = width; g.globalAlpha = alpha; g.beginPath(); let on = false;
      vs.forEach((v, k) => { if (v == null || !Number.isFinite(v)) { on = false; return; } if (on) g.lineTo(x(k), y(v)); else { g.moveTo(x(k), y(v)); on = true; } });
      g.stroke(); };
    r.groups.forEach((gr, gi) => { const c0 = col(gr.color), n = gr.bars.length, x = xg(gi), top = Math.min(0.45, 10 / Math.max(1, n)); // (many bars: each fainter — the middle line stays seen)
      gr.bars.forEach((b, i) => line(x, b.v, c0, 1, top * (0.3 + (0.7 * i) / Math.max(1, n - 1)))); // (earlier faint → later darker — rc8's order)
      g.globalAlpha = 0.22; g.fillStyle = c0; g.beginPath(); let started = false;
      stats[gi].forEach((s, k) => { if (s.q3 == null) return; if (started) g.lineTo(x(k), y(s.q3)); else { g.moveTo(x(k), y(s.q3)); started = true; } });
      [...stats[gi]].map((s, k) => ({ s, k })).reverse().forEach(({ s, k }) => { if (s.q1 != null) g.lineTo(x(k), y(s.q1)); });
      if (started) { g.closePath(); g.fill(); } });
    r.groups.forEach((gr, gi) => { const ms = stats[gi].map((s) => s.m); line(xg(gi), ms, col('surface-0'), 4.5, 0.9); line(xg(gi), ms, col(gr.color), 2.5, 1); }); // (the middle lines on top — outlined)
    r.groups.forEach((gr, gi) => { const b = gr.bars.find((z) => z.uid === sel); if (b) line(xg(gi), b.v, col('text-1'), 2.5, 1); }); // (the current bar — U-154's bold)
    if (!all) { g.globalAlpha = 1; g.fillStyle = col('text-3'); // (the cut: a short mark on the edge where a bar goes past it — S7-83 §1 ①)
      r.groups.forEach((gr, gi) => { const x = xg(gi), n = gr.bars.reduce((a, b) => Math.max(a, b.v.length), 0);
        for (let k = 0; k < n; k++) { let up = false, dn = false; for (const b of gr.bars) { const v = b.v[k]; if (v == null) continue; if (v > hi) up = true; else if (v < lo) dn = true; if (up && dn) break; }
          if (up) g.fillRect(x(k) - 0.5, 0, 1, 3); if (dn) g.fillRect(x(k) - 0.5, H - 3, 1, 3); } }); }
    g.globalAlpha = 1;
  }, [cvEpoch, r, nL, CW, lo, hi, sel, stats, pct, all, xa, xb]); // eslint-disable-line react-hooks/exhaustive-deps
  const atXY = (cx: number, cy: number) => { const rc = cv.current?.getBoundingClientRect(); const px = cx - (rc?.left ?? 0), py = cy - (rc?.top ?? 0), f = xa + (px / CW) * (xb - xa);
    let best: { b: OverBar; g: OverRow['groups'][number]; gi: number; k: number; d: number } | null = null;
    r.groups.forEach((gr, gi) => { const n = pct ? nOf[gi] : nL, k = Math.max(0, Math.min(n - 1, Math.floor(f * n)));
      gr.bars.forEach((b) => { const v = b.v[k]; if (v == null || !Number.isFinite(v)) return; const d = Math.abs(y(v) - py); if (!best || d < best.d) best = { b, g: gr, gi, k, d }; }); });
    const bb = best as { b: OverBar; g: OverRow['groups'][number]; gi: number; k: number; d: number } | null;
    return { k: bb?.k ?? 0, best: bb }; };
  const at = (e: React.MouseEvent<HTMLCanvasElement>) => atXY(e.clientX, e.clientY);
  const cvRect = () => cv.current?.getBoundingClientRect() ?? null;
  const { ref } = useChartNav({ axis: 'x', full: [0, 1], range: nav.xr, setRange: nav.setXr, minSpan: 0.005, tool: nav.tool, setTool: nav.setTool, name: 'rolloverlay',
    unitAt: (cx) => { const rc = cvRect(); return rc ? xa + ((cx - rc.left) / Math.max(1, CW)) * (xb - xa) : xa; },
    valueZone: (_t, cx) => { const rc = cvRect(); return !!rc && cx < rc.left; },
    valueAt: (_cx, cy) => { const rc = cvRect(); return rc ? lo + (1 - (cy - rc.top) / Math.max(1, H)) * (hi - lo) : (lo + hi) / 2; },
    onValueZoom: (f, c0) => { const c = c0 ?? (lo + hi) / 2, k = Math.max(0.05, Math.min(20, f)); nav.setYm([c - (c - lo) * k, c + (hi - c) * k]); },
    onValuePan: (dPx) => { if (!dPx) return; const du = (dPx / Math.max(1, H)) * (hi - lo); nav.setYm([lo + du, hi + du]); },
    onHomeAll: nav.home, onPoint: () => { const pt = lastPointer; if (!pt) return; const { best } = atXY(pt.x, pt.y); if (best && best.d < 14) onPick(best.b); } }); // (the drag takes the pointer — the click is the chart's)
  return (
    <div ref={ref} data-zoom-guard style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, touchAction: 'none' }} data-testid="overlay-row" data-row={r.key} data-x={nav.xr ? nav.xr.map((v) => v.toFixed(3)).join('~') : ''} data-y={`${lo.toFixed(3)}~${hi.toFixed(3)}`}>
      <div className="t-label" style={{ width: AXIS_L, textAlign: 'right', color: col('text-2') }}>{r.name}<div className="muted">{fmt(hi, 1)} ~ {fmt(lo, 1)}</div></div>
      <canvas ref={cv} data-testid="overlay-canvas" style={{ border: `1px solid ${col('stroke-1')}`, cursor: 'pointer' }}
        onMouseMove={(e) => { const { k, best } = at(e); if (!best) { onTip(null, 0, 0); return; } const m = stats[best.gi][k]?.m ?? null;
          onTip([`${r.name} · ${t('baro.rolloverlay.layer', { n: k + 1 })}`, `${best.g.name} · ${best.b.label}: ${fmt(best.b.v[k] ?? NaN, 2)}`, `${t('baro.rolloverlay.mid')}: ${m == null ? '–' : fmt(m, 2)}`], e.clientX, e.clientY); }}
        onMouseLeave={() => onTip(null, 0, 0)} />
    </div>
  );
}

export function RolloverlayBody({ resolved, opt, win, report, view, tip, menu, lead, setOpt }: BodyProps) {
  const th = theme();
  const col = (n: string) => color(n, th);
  const all = useMemo(() => groupsOf(resolved.units), [resolved.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = all.slice(0, OVER_GROUPS);
  const by = opt.rowsBy === 'bymode' ? 'bymode' : 'bycam', pct = opt.xby === 'xpct';
  const taken = groups.map((g) => { const rolls = g.units.filter((u) => u.ref.kind === 'roll').map((u) => u.ref.id.split('|').slice(2).join('|'));
    return { g, rolls: rolls.slice(0, OVER_ROLLS), more: Math.max(0, rolls.length - OVER_ROLLS) }; });
  const qOf = (g: Group, rolls: string[]): Question => ({ what: 'fplayers', root: g.units[0].ref.root, target: `ok|whole|${keyOf({ root: g.units[0].ref.root, kind: 'product', id: g.key })}[]`,
    opt: { eq: g.eq, product: g.product, rolls } });
  const [data, setData] = useState<Record<string, FpLayers | null>>({});
  const onData = useMemo(() => (key: string, d: FpLayers | null) => setData((s) => (s[key] === d ? s : { ...s, [key]: d })), []);
  const span = opt.spanOnly !== false ? ((view.get('sel') as Selection | undefined) ?? NO_SEL).span?.bars ?? null : null;
  const have = taken.filter((x) => data[x.g.key]).map((x) => { const d = data[x.g.key]!, sb = spanBars(d, span); return { g: x.g, d: sb ? { ...d, bars: sb } : d }; })
    .filter((h) => !span || h.d.bars.length > 0); // (a span: only the group that holds it — the others said)
  const spanN = span ? have.reduce((a, h) => a + h.d.bars.length, 0) : 0;
  const { rows, cut, notCommon } = useMemo(() => overRows(have, by), [have.map((h) => h.g.key).join(','), have.map((h) => h.d.bars.length).join(','), by, span?.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const nL = rows.reduce((a, r) => r.groups.reduce((a2, g) => g.bars.reduce((a3, b) => Math.max(a3, b.v.length), a2), a), 1); // (K-1: no spread)
  const nBars = have.reduce((a, h) => a + h.d.bars.length, 0) - cut;
  useEffect(() => { publish(win, rows); }, [win, rows]);
  // (S7-83 §1: groups whose layer counts differ more than twice — the short one is crowded at the start under '층 번호')
  const nLs = have.map((h) => h.d.bars.reduce((a, b) => Math.max(a, b.layer.length), 0)).filter((n) => n > 0);
  const layersApart = nLs.length > 1 && nLs.reduce((a, b) => Math.max(a, b)) > 2 * nLs.reduce((a, b) => Math.min(a, b));
  const sel = ((view.get('sel') as Selection | undefined) ?? NO_SEL).uid;
  const moreRolls = taken.reduce((a, x) => a + x.more, 0);
  useEffect(() => { report?.({ line: [span ? t('baro.rolloverlay.span', { n: spanN }) : null, t('baro.rolloverlay.line', { g: groups.length, b: nBars }), all.length > OVER_GROUPS ? t('baro.rollcmp.moreGroups', { n: all.length, m: OVER_GROUPS }) : null,
    moreRolls ? t('baro.rollcmp.moreRolls', { n: moreRolls, m: OVER_ROLLS }) : null, cut ? t('baro.rolloverlay.cut', { n: cut, m: OVER_BARS }) : null,
    notCommon ? t('baro.rolloverlay.notCommon', { n: notCommon }) : null, layersApart && !pct ? t('baro.rolloverlay.layersApart') : null].filter(Boolean).join(' · ') }); }, [groups.length, nBars, all.length, moreRolls, cut, notCommon, spanN, !!span, layersApart, pct]); // eslint-disable-line react-hooks/exhaustive-deps
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(360, el.clientWidth - 20))); ro.observe(el); return () => ro.disconnect(); }, []);
  // (U-185: the X window · each row's value window — the window's view (kept) · 전체 보기 · 값 맞춤)
  const overX = (view.get('overX') as [number, number] | null | undefined) ?? null, overY = (view.get('overY') as Record<string, [number, number]> | null | undefined) ?? {};
  useWindowHandlers(win, { 'rolloverlay.full': () => { view.set('overX', null); view.set('overY', null); }, 'rolloverlay.valueFit': () => { view.set('overY', null); } });
  const pick = (b: OverBar) => { const was = (view.get('sel') as Selection | undefined) ?? NO_SEL; // (the group's current bar — the other windows follow: rc8's onBar)
    view.set('sel', { ...was, roll: b.roll, uid: b.uid, layer: null, span: null, from: win, at: Date.now(), n: (was.n ?? 0) + 1 } satisfies Selection);
    const root = resolved.units[0]?.ref.root; if (root) lead?.({ root, kind: 'bar', id: b.uid }); }; // (잇기 대조표 R16: the Bar windows outside the group follow too — '지금 묶음')
  const nRolls = new Set(rows[0]?.groups.flatMap((g) => g.bars.map((b) => `${g.key}|${b.roll}`)) ?? []).size;
  return (
    <div ref={box} className="t-label" data-testid="rolloverlay-body" data-groups={groups.length} data-bars={nBars} data-rows={rows.length} data-by={by} data-xby={pct ? 'xpct' : 'xpos'} data-span={span ? spanN : ''} data-sel={sel ?? ''}
      style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10, scrollbarGutter: 'stable' /* (검토 S7-88 §2-1: the bar's room always kept) */ }}
      onContextMenu={(e) => { const g = groups[0]; if (!g) return; e.preventDefault(); menu({ root: g.units[0].ref.root, kind: 'product', id: g.key }, e.clientX, e.clientY); }}>
      {taken.map(({ g, rolls }) => <Ask key={g.key} win={win} g={g} q={qOf(g, rolls)} onData={onData} />)}
      <div className="row" data-testid="overlay-legend" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 6, color: col('text-2') }}>
        {taken.map(({ g }) => (<span key={g.key} data-testid="overlay-group" data-group={g.key} data-color={g.color} data-bars={data[g.key]?.bars.length ?? ''} style={{ whiteSpace: 'nowrap' }}>
          <span style={{ display: 'inline-block', width: 14, height: 4, background: col(g.color), verticalAlign: 'middle', marginRight: 4 }} />{g.eq} · {g.product}
          <span className="muted"> {data[g.key] ? t('baro.rolloverlay.bars', { n: data[g.key]!.bars.length }) : t('baro.rollcmp.loading')}</span></span>))}
      </div>
      <div className="muted" style={{ marginBottom: 6 }}>{t('baro.rolloverlay.legend', { n: nL })}</div>
      {opt.stack !== 'ridge' && nRolls > MANY_CURVES && <div className="small muted" data-testid="overlay-many">{t('baro.stack.many')}</div>}
      {opt.stack === 'ridge' ? rows.map((r) => <RidgeRow key={r.key} r={r} W={w} pct={pct} col={col} sel={sel} onRoll={(g, roll) => { const b = g.bars.find((x) => x.roll === roll); if (b) pick(b); }} />)
      : rows.map((r) => <Row key={r.key} r={r} nL={nL} W={w} sel={sel} col={col} pct={pct} all={opt.vfit === 'vall'} onPick={pick} onTip={tip}
        nav={{ xr: overX, setXr: (x) => view.set('overX', x), ym: overY[r.key] ?? null, setYm: (x) => view.set('overY', { ...overY, [r.key]: x }), tool: (opt.tool as Tool) ?? 'select', setTool: (x) => setOpt('tool', x),
          autoFit: opt.autoFit !== false, home: () => { view.set('overX', null); view.set('overY', null); } }} />)}
      {have.length > 0 && !rows.length && <div className="muted" data-testid="overlay-none">{by === 'bymode' ? t('baro.rolloverlay.noModes') : t('baro.rolloverlay.noRows')}</div>}
    </div>
  );
}

/** The middle line's largest layers of a group — where its bars bend the same way (the repeat · FEEDBACK L8 '반복 층'). */
export function repeatLayers(rows: OverRow[], group: string, n = 3): { layer: number; v: number; row: string }[] {
  const out: { layer: number; v: number; row: string }[] = [];
  for (const r of rows) { const g = r.groups.find((x) => x.key === group); if (!g) continue;
    const nL = g.bars.reduce((a, b) => Math.max(a, b.v.length), 0);
    for (let k = 0; k < nL; k++) { const m = median(g.bars.map((b) => b.v[k]).filter((x): x is number => x != null && Number.isFinite(x))); if (m != null) out.push({ layer: k + 1, v: m, row: r.name }); } }
  const best = new Map<number, { layer: number; v: number; row: string }>(); // (a layer once — its largest row)
  for (const x of out) { const b = best.get(x.layer); if (!b || Math.abs(x.v) > Math.abs(b.v)) best.set(x.layer, x); }
  return [...best.values()].sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, n);
}

/** rc5 #4 ③ (S9d §3-3 · FEEDBACK L8): '선택 항목' — the current bar: its group · roll · how far from its group's middle line (its place). */
export function RolloverlayPicked(p: BodyProps) {
  const rows = useShared(p.win);
  const uid = ((p.view.get('sel') as Selection | undefined) ?? NO_SEL).uid;
  if (!rows) return null;
  const dev = deviations(rows), me = uid ? dev.get(uid) : undefined;
  if (!me) return <div className="t-body muted" style={{ padding: '0 12px' }} data-testid="overlay-picked" data-uid="">{t('baro.rolloverlay.pickHint')}</div>;
  const same = [...dev.values()].filter((d) => d.group === me.group).sort((a, b) => b.dev - a.dev), at = same.findIndex((d) => d === me);
  const rowsOut: [string, string][] = [
    [t('baro.rolloverlay.p.group'), me.group.replace('|', ' · ')], [t('baro.rolloverlay.p.bar'), `${me.roll.split('@')[0]} · ${me.label}`],
    [t('baro.rolloverlay.p.dev'), `${fmt(me.dev, 2)} µm`], [t('baro.rolloverlay.p.at'), `${at + 1} / ${same.length}`],
  ];
  return <div data-testid="overlay-picked" data-uid={uid}><DetailRows rows={rowsOut} /></div>;
}
/** '결과': the five bars farthest from their group's middle line · each group's three largest layers of the middle line. */
export function RolloverlayResult(p: BodyProps) { // (rc10 #26 · U-187: the farthest five as bars · each group's repeat layers as ticks on its layer strip — the words in balloons)
  const rows = useShared(p.win);
  const [cw, setCw] = useState(300), ro = useRef<ResizeObserver | null>(null);
  const box = useCallback((el: HTMLDivElement | null) => { ro.current?.disconnect(); ro.current = null; if (!el) return; // (a callback ref — the measured box may come later than the answer)
    ro.current = new ResizeObserver(() => setCw(el.clientWidth)); ro.current.observe(el); setCw(el.clientWidth); }, []);
  if (!rows) return null;
  const th = theme();
  const groups = rows[0]?.groups ?? [];
  const NAME = Math.round(Math.min(150, Math.max(64, cw * 0.36))), VAL = 78, BW = Math.max(40, cw - NAME - VAL - 16), SX = 6, SW = Math.max(80, cw - 2 * SX);
  const far = farBars([...deviations(rows).entries()].map(([uid, d]) => ({ uid, ...d })), 5, BW);
  const pickBar = (d: { uid: string; roll: string }) => { const was = (p.view.get('sel') as Selection | undefined) ?? NO_SEL; // (pressed → that bar is the group's current one — as a click on its line in the body)
    p.view.set('sel', { ...was, roll: d.roll, uid: d.uid, layer: null, span: null, from: p.win, at: Date.now(), n: (was.n ?? 0) + 1 } satisfies Selection); };
  const who = (d: { group: string; roll: string; label: string }) => `${d.group.replace('|', ' · ')} · ${d.roll.split('@')[0]} · ${d.label}`;
  return (
    <div ref={box} data-testid="overlay-result" data-far={far.length} style={{ margin: '4px 12px' }}>
      <div className="t-label" style={{ color: 'var(--text-2)' }}>{t('baro.rolloverlay.r.far')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `${NAME}px ${BW}px ${VAL}px`, columnGap: 8, alignItems: 'center', marginBottom: 6 }} data-testid="overlay-r-far" data-w={BW}>
        {far.map((d) => [
          <span key={`n${d.uid}`} className="t-label" title={who(d)} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{`${d.label} · ${d.roll.split('@')[0]}`}</span>,
          <svg key={`b${d.uid}`} width={BW} height={12} data-testid="overlay-r-far-bar" data-uid={d.uid} data-v={d.dev} style={{ display: 'block', cursor: 'pointer' }} onClick={() => pickBar(d)}><title>{`${who(d)} — ${fmt(d.dev, 2)} µm`}</title>
            <rect x={0} y={1} width={Math.max(1, d.w)} height={10} rx={2} fill={color(groups.find((g) => g.key === d.group)?.color ?? 'text-2', th)} fillOpacity={0.85} /></svg>,
          <span key={`v${d.uid}`} className="t-label" style={{ whiteSpace: 'nowrap' }}>{`${fmt(d.dev, 2)} µm`}</span>])}
      </div>
      {groups.map((g) => { const ls = repeatLayers(rows, g.key), n = Math.max(1, groupLayerN(rows, g.key)), X = (k: number) => layerX(k, 1, n, SX, SW);
        return <div key={g.key} data-testid="overlay-r-repeat" data-group={g.key} data-n={ls.length} data-layers={n} data-x0={SX} data-w={SW} style={{ marginBottom: 4 }}>
          <div className="t-label" style={{ color: 'var(--text-2)' }}>{t('baro.rolloverlay.r.repeat', { g: g.key.replace('|', ' · ') })}</div>
          <svg width={SW + 2 * SX} height={16} style={{ display: 'block' }}>
            <line x1={SX} x2={SX + SW} y1={12} y2={12} stroke="currentColor" strokeOpacity={0.3} />
            {ls.map((x) => <line key={x.layer} data-testid="overlay-r-tick" data-layer={x.layer} data-v={x.v} x1={X(x.layer)} x2={X(x.layer)} y1={1} y2={15} stroke={color(g.color, th)} strokeWidth={3}>
              <title>{t('baro.rolloverlay.r.layer', { n: x.layer, v: fmt(x.v, 1), row: x.row })}</title></line>)}
          </svg>
          <div className="t-label" style={{ display: 'flex', justifyContent: 'space-between', padding: `0 ${SX}px`, color: 'var(--text-2)' }}><span>{t('baro.tstrip.layer', { n: 1 })}</span><span>{t('baro.tstrip.layer', { n })}</span></div>
        </div>; })}
      <div className="t-label" data-testid="overlay-r-read" style={{ color: 'var(--text-2)' }}>{t('baro.rolloverlay.r.read')}</div>
    </div>);
}

/** 능선 걸음 4 · 자리 6: one camera (or mode) row as a ridge — a line per roll (its bars' middle at each layer), the rolls in order
 *  (the old at the bottom), one height scale; a line pressed = that roll's first bar picked (the group's current bar). */
function RidgeRow({ r, W, pct, col, sel, onRoll }: { r: OverRow; W: number; pct: boolean; col: (n: string) => string; sel: string | null;
  onRoll: (g: OverRow['groups'][number], roll: string) => void }) {
  const lines = r.groups.flatMap((g) => { const n = g.bars.reduce((a, b) => Math.max(a, b.v.length), 1), byRoll = new Map<string, OverBar[]>();
    for (const b of g.bars) byRoll.set(b.roll, [...(byRoll.get(b.roll) ?? []), b]);
    return [...byRoll.entries()].map(([roll, bs]) => ({ key: `${g.key}|${roll}`, label: `${r.groups.length > 1 ? `${g.name} ` : ''}${roll.split('@')[0]}`, color: col(g.color),
      x: Array.from({ length: n }, (_, k) => (pct ? (k + 0.5) / n : k + 0.5)), y: Array.from({ length: n }, (_, k) => median(bs.map((b) => b.v[k]).filter((v): v is number => v != null && Number.isFinite(v))) ?? NaN), g, roll })); });
  const x1 = lines.reduce((a, l) => Math.max(a, l.x[l.x.length - 1] ?? 1), 1), H = Math.max(120, Math.round(18 * (Math.min(40, lines.length) + 0.6)) + 30);
  const pickedKey = lines.find((l) => l.g.bars.some((b) => b.uid === sel && b.roll === l.roll))?.key ?? null;
  return (
    <div data-testid="overlay-ridge-row" data-row={r.key} style={{ marginBottom: 8 }}>
      <div className="t-label" style={{ color: col('text-2') }}>{r.name}</div>
      <Ridge rows={lines} width={Math.max(320, W)} height={H} x0={0} x1={x1} board={col('surface-1')} ink={col('text-2')} picked={pickedKey} testid="overlay-ridge"
        fmt={(v) => fmt(v, 2)} onRow={(key) => { const l = lines.find((x) => x.key === key); if (l) onRoll(l.g, l.roll); }} />
    </div>);
}
