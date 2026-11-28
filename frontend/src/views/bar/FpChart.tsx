// W FP chart (PLAN bar 3.3 · 3.5 · 3.6 · 3.7): one camera axis (X · MD or Y · CD) — layers up the side (layer 1 at the
// bottom, as the profiles), the FP value across. Odd layers red, even blue, following the parity view (the other
// parity faint when "겹치기"); the Datum of each parity as a vertical line with layers 1…20 shaded; the grade
// limits A · B · C on both sides of the Datum; the moving average; the selected layer dotted (shared with every
// screen); a hover tip. RC5 2: the controls are every chart's (useChartNav) — the layers are the main axis (up the
// side): a click selects the layer, a double click opens its detail, the zoom key + wheel zooms the layers (over the
// value axis' numbers at the bottom: the values), Shift + wheel pans, a drag does the chosen tool, [값 맞춤] sets
// the values back. The values as points (default) or a thin faint line, the moving average 2 px on top;
// A · B · C at the top of the limit lines, the layer axis named with the top layer, 0 when the values are relative.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Parity } from '../../lib/analysisSettings';
import type { Tool } from '../../lib/interaction';
import { useWinHosted } from '../../lib/winOpt';
import { usePaint } from '../../lib/chartPaint';
import { useChartNav } from '../../lib/useChartNav';
import { useWinHost, useWinWords, type WinPointer } from '../../lib/winStore';
import { fitDomain, fitOpts, minMax } from '../../lib/valueFit';
import { useShownLayer } from '../../lib/layerName';

export interface FpTrack { v: (number | null)[]; color?: string; faint?: boolean; hollow?: boolean; alt?: boolean; label: string; // alt: own value axis (top)
  overlay?: boolean; dash?: string; both?: boolean } // W6 overlays: not in the axis span; dash; one line through both parities
export interface FpLimits { A?: number; B?: number; C?: number }

const ODD = '#C2410C', EVEN = '#1F5FBF';
const PAD = { l: 34, r: 8, t: 18, b: 22 };

function ma(z: number[], v: (number | null)[], keep: boolean[], w: number): (number | null)[] {
  const out: (number | null)[] = new Array(z.length).fill(null);
  const idx = z.map((_, i) => i).filter((i) => keep[i] && v[i] != null);
  const h = Math.max(1, Math.floor(w / 2 / 2)); // w is in layers; same-parity neighbours are 2 layers apart
  idx.forEach((i, k) => {
    let s = 0, n = 0;
    for (let j = Math.max(0, k - h); j <= Math.min(idx.length - 1, k + h); j++) { s += v[idx[j]] as number; n++; }
    out[i] = n ? s / n : null;
  });
  return out;
}

export function FpChart({ title, z, odd, tracks, datum, limits, parity, ghost, selected, range, maWin, onPick, onRange, width, height, info, testid, dashEven = false, onTitle, xSpan, mark = 'line', dummy = 0, joinAll = false, zero = false,
  tool = 'pan', setTool = () => {}, fit = 0, autoFit = true, span = null, onSpan, onOpenSpan, onClear, corrected, pointer }: {
  title: string; z: number[]; odd: boolean[]; tracks: FpTrack[]; datum: { odd: number | null; even: number | null } | null;
  limits: FpLimits | null; parity: Parity; ghost: boolean; selected: number | null; range: [number, number];
  maWin: number | null; onPick: (layer: number) => void; onRange: (r: [number, number] | null) => void;
  width: number; height: number; info: (i: number) => string; testid: string;
  dashEven?: boolean; // W8: parity by line style (odd solid, even dashed), colour by the track (MD / CD)
  onTitle?: () => void; // W8: the column title opens the camera's window
  xSpan?: number; // W8: a value span shared by the columns (centre per column)
  dummy?: number; // U-133: the bar's dummy layers — a 2판 window labels layer k as k + n (the old frame: k)
  mark?: 'line' | 'dot' | 'both' | 'hide'; // RC6 8.1 the main values: points · a thin line · both · none (the moving average apart)
  joinAll?: boolean; // RC6 8.1 전체: every layer in order on one line (else odd and even each their own)
  zero?: boolean; // the 0 line (relative values)
  tool?: Tool; setTool?: (t: Tool) => void; // RC5 2.3 the window's tool
  fit?: number; autoFit?: boolean; // [값 맞춤] (a bump) and the automatic fit when the layer range changes
  span?: [number, number] | null; // [구간 선택]: the chosen layers, shaded
  onSpan?: (a: number, b: number) => void; onOpenSpan?: (a: number, b: number) => void; onClear?: () => void;
  corrected?: boolean[]; // RC5 3: the layers whose 보정값 differs from the 측정값 (an orange tick by the layer axis)
  pointer?: WinPointer; // 차례 5 걸음 6: a 2판 window's group pointer (sent · the others' shown in the hover layer); none: its own
}) {
  const svg = useRef<SVGSVGElement | null>(null);
  const hoverSet = useRef<((h: number | null) => void) | null>(null); // RC6 MULTIWINDOW 4.1: the hover is the hover layer's own state (FpHover)
  const clipId = `fpclip-${useId().replace(/:/g, '')}`;
  const w = useWinWords(); // (차례 1 걸음 13: the words — the terms' in a 2판 window)
  const sl = useShownLayer(); // (U-133: the machine's layer number in a 2판 window)
  const host = useWinHost(); // (차례 1 걸음 8: the frame's tooltip · detail pane · quick menu in a 2판 window)
  // 5단계 차례 1 걸음 12 (as the first exemplar's 12-가): colours by name and the frame's text sizes in a 2판 window — the
  // old frame (no provider) draws the old values exactly
  const { pc, ps } = usePaint();
  const oddC = pc('baro-parity-odd', ODD), evenC = pc('baro-parity-even', EVEN);
  const maOdd = pc('baro-parity-odd', '#7C2D12'), maEven = pc('baro-parity-even', '#1E3A8A');
  const tick = pc('chart-tick', '#5B6470'), label = pc('chart-label', '#1C1F24');
  const gradeC = (g: string) => (g === 'A' ? pc('status-good', '#2E7D32') : g === 'B' ? pc('baro-limit-b', '#B7791F') : pc('baro-limit-c', '#C53030'));
  const [vz, setVz] = useState<[number, number] | null>(null); // the value window (µm): zoom key + wheel over the numbers, [이동] drag across
  useEffect(() => { setVz(null); }, [fit]);
  useEffect(() => { if (autoFit) setVz(null); }, [range[0], range[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  // (걸음 12: the frame's 12 px text needs a little more room above and left — the old frame keeps PAD exactly)
  // (6단계 걸음 12 — S6-6 §4 ③: a 2판 window — +8 at the top: the top tick no longer runs into the '층' word · the old frame as it was)
  const hostedTop = useWinHosted() ? 8 : 0;
  const pad = usePaint().on ? { l: PAD.l + 6, r: PAD.r, t: PAD.t + 10 + hostedTop, b: PAD.b + 2 } : hostedTop ? { ...PAD, t: PAD.t + hostedTop } : PAD;
  const nameY = PAD.t - 6; // ('층' stays where it always was — the plot moves down under it)
  const W = Math.max(120, width), H = Math.max(120, height);
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const [r0, r1] = range;
  const shown = (i: number) => z[i] >= r0 && z[i] <= r1;
  const pShown = (i: number) => parity === 'all' || (parity === 'odd') === !!odd[i]; // RC6 5: the chosen parity's layers
  const keepOdd = odd.map((o) => o), keepEven = odd.map((o) => !o);
  const show = { odd: parity !== 'even', even: parity !== 'odd' };
  const faint = { odd: parity === 'even' && ghost, even: parity === 'odd' && ghost };
  // RC6 4.1 · 6 값 맞춤 on the value axis (here the horizontal one): the shown layer values only — the layer range on the
  // screen, the chosen parity (5장), the main tracks; never the Datum · limit lines (C12) — at 80 % (4.1). A layer range with
  // no value keeps the axis (4.7).
  const fitVals = useMemo(() => {
    const vals: (number | null)[] = [];
    tracks.filter((t) => !t.alt && !t.overlay).forEach((t) => t.v.forEach((v, i) => { if (shown(i) && pShown(i)) vals.push(v); }));
    return minMax(vals);
  }, [tracks, r0, r1, parity]); // eslint-disable-line react-hooks/exhaustive-deps
  const kept = useRef<[number, number]>([-1, 1]);
  const [x0, x1] = useMemo((): [number, number] => {
    if (vz) return vz;
    const d = fitDomain(fitVals.min, fitVals.max, fitOpts()) ?? kept.current;
    if (xSpan) { const c = (d[0] + d[1]) / 2; return [c - xSpan / 2, c + xSpan / 2]; } // W7 one span for the columns (each its own centre)
    return d;
  }, [fitVals, xSpan, vz]);
  useEffect(() => { if (!vz) kept.current = [x0, x1]; });
  const xs = (v: number) => pad.l + ((v - x0) / (x1 - x0)) * iw;
  // W4 "둘 다": the 보정값 on its own axis (top), the Datum displacement on the main one (bottom)
  const alt = tracks.find((t) => t.alt);
  const [a0, a1] = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    alt?.v.forEach((v, i) => { if (v != null && shown(i)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
    if (!Number.isFinite(lo)) return [0, 1];
    const pad = (hi - lo) * 0.06 || 1;
    return [lo - pad, hi + pad];
  }, [alt, r0, r1]); // eslint-disable-line react-hooks/exhaustive-deps
  const xa = (v: number) => pad.l + ((v - a0) / (a1 - a0)) * iw;
  const ys = (layer: number) => pad.t + (1 - (layer - r0) / Math.max(1, r1 - r0)) * ih;
  const layerAt = (py: number) => Math.round(r0 + (1 - (py - pad.t) / ih) * (r1 - r0));
  const line = (v: (number | null)[], keep: boolean[], sx = xs) => {
    let d = '', pen = false;
    z.forEach((layer, i) => {
      if (!keep[i]) return; // the other parity: the same-parity line goes on
      if (!shown(i) || v[i] == null) { pen = false; return; }
      d += `${pen ? 'L' : 'M'}${sx(v[i] as number).toFixed(1)} ${ys(layer).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const near = (py: number) => {
    const l = layerAt(py);
    let best = -1, bd = Infinity;
    z.forEach((layer, i) => { if (shown(i) && Math.abs(layer - l) < bd) { bd = Math.abs(layer - l); best = i; } });
    return best;
  };
  const pt = (e: { clientX: number; clientY: number }) => { const r = svg.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const full: [number, number] = z.length ? [z[0], z[z.length - 1]] : [r0, r1];
  const { ref: navRef, drag } = useChartNav({
    axis: 'y', full, range: r0 <= full[0] && r1 >= full[1] ? null : range, minSpan: 3, name: 'fpwin',
    setRange: (r) => onRange(r ? [Math.round(r[0]), Math.round(r[1])] : null),
    unitAt: (cx, cy) => r0 + (1 - (pt({ clientX: cx, clientY: cy })[1] - pad.t) / ih) * (r1 - r0),
    tool, setTool, onClear,
    onPoint: (u) => { const i = near(ys(u)); if (i >= 0) onPick(z[i]); },
    onOpen: (u) => { if (host?.look) { host.look(); return; } const i = near(ys(u)); if (i >= 0) onPick(z[i]); }, // ④: the layer selected = its detail (a 2판 window: the detail pane — U-43)
    onContext: host?.menu ? (_u, x, y) => { host.menu!(x, y); return true; } : undefined, // (a 2판 window: the frame's quick menu)
    // 차례 1 걸음 10 (UI_02 — a 2판 window; the old frame keeps its keys): ↑ ↓ the chosen layer ± 1 · Shift ± 10 (B-20 — none
    // chosen: the first shown) · Home both axes back (B-22) · the menu key · Shift + F10 the frame's quick menu (B-27)
    onStep: host ? (dir, shift) => {
      const shownI = z.map((_, i) => i).filter((i) => shown(i));
      if (!shownI.length) return;
      const at = selected != null ? shownI.indexOf(selected) : -1;
      const j = at < 0 ? (dir > 0 ? 0 : shownI.length - 1) : Math.max(0, Math.min(shownI.length - 1, at + dir * (shift ? 10 : 1)));
      onPick(z[shownI[j]]);
    } : undefined,
    onHomeAll: host ? () => { onRange(null); setVz(null); } : undefined,
    onMenuKey: host?.menu ? () => { const r = svg.current?.getBoundingClientRect(); if (r) host.menu!(r.left + r.width / 2, r.top + r.height / 2); } : undefined,
    onSpan: onSpan ? (a, b) => onSpan(Math.round(a), Math.round(b)) : undefined,
    onOpenSpan: onOpenSpan ? (a, b) => onOpenSpan(Math.round(a), Math.round(b)) : undefined,
    valueZone: (_t, cx, cy) => pt({ clientX: cx, clientY: cy })[1] > pad.t + ih,
    onValueZoom: (f) => { const c = (x0 + x1) / 2, h = ((x1 - x0) / 2) * f; setVz([c - h, c + h]); },
    onValuePan: (dPx) => { const du = (dPx / iw) * (x1 - x0); if (du) setVz([x0 - du, x1 - du]); },
  });
  const ticks = useMemo(() => {
    const span = r1 - r0, step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => span / s <= 6) ?? 500;
    // (review S7-3 §2: round in the numbers shown — a 2판 window on a bar with n dummies: 20 · 40 …, not internal 20 · 40
    //  said as 25 · 45; each kept as its internal number, its place. The old frame: off = 0.)
    const off = sl(0, dummy);
    const out: number[] = [];
    for (let v = Math.ceil((r0 + off) / step) * step; v <= r1 + off; v += step) out.push(v - off);
    return out;
  }, [r0, r1, sl, dummy]);
  // 차례 5 걸음 5 (ARCH_05 6.8 · 6.9 ③ — the mark layer): the value layer (tracks · points · the moving average — hundreds of
  // shapes) is built from the values only; the selected layer and the span are marks over it (drawn apart, cheap) — moving a
  // mark does not build the values again. data-vrev = how many times they were built (the check reads it).
  const vrev = useRef(0);
  const values = useMemo(() => {
    vrev.current += 1;
    return (
        <g clipPath={`url(#${clipId})`} data-testid="fp-values" data-vrev={vrev.current}>{/* (values outside a hand-made value axis stay in the plot — prerelease RB6) */}
        {tracks.map((t, k) => (['odd', 'even'] as const).map((p) => (!show[p] && !faint[p] ? null : (
          t.hollow
            ? <g key={`${k}${p}`}>{z.map((layer, i) => (((p === 'odd') === odd[i]) && shown(i) && t.v[i] != null
              ? <circle key={i} cx={xs(t.v[i] as number)} cy={ys(layer)} r={2.2} fill="none" stroke={p === 'odd' ? oddC : evenC} opacity={0.8} /> : null))}</g>
            : t.both && p === 'even' ? null
            : <g key={`${k}${p}`}>
              {(t.overlay || t.alt || t.faint || mark === 'line' || mark === 'both') && !(mark === 'hide' && !t.overlay && !t.alt && !t.faint) && !(joinAll && parity === 'all' && p === 'even' && !t.overlay && !t.alt)
                && <path data-testid={t.overlay ? 'fp-overlay' : `fp-line-${p}`} data-label={t.overlay ? t.label : undefined} data-alt={t.alt ? 1 : undefined}
                  d={line(t.v, t.both || (joinAll && parity === 'all' && !t.overlay && !t.alt) ? z.map(() => true) : p === 'odd' ? keepOdd : keepEven, t.alt ? xa : xs)} fill="none"
                  stroke={dashEven ? t.color : t.color ?? (p === 'odd' ? oddC : evenC)} strokeDasharray={t.dash ?? (dashEven && p === 'even' ? '4 3' : undefined)}
                  strokeWidth={1} opacity={faint[p] ? 0.2 : t.faint || !t.overlay ? (p === 'even' && !t.overlay ? 0.32 : 0.45) : 1}>{t.overlay && <title>{t.label}</title>}</path>}
              {(mark === 'dot' || mark === 'both') && !t.overlay && !t.alt && !t.faint
                && <g data-testid={`fp-dots-${p}`} opacity={faint[p] ? 0.2 : 0.55}>{z.map((layer, i) => (((p === 'odd') === odd[i]) && shown(i) && t.v[i] != null
                  ? <circle key={i} cx={xs(t.v[i] as number)} cy={ys(layer)} r={1.5} fill={dashEven ? t.color : t.color ?? (p === 'odd' ? oddC : evenC)} /> : null))}</g>}
            </g>
        ))))}
        {maWin && tracks.filter((t) => !t.faint && !t.hollow && !t.overlay).slice(0, 1).map((t) => (['odd', 'even'] as const).map((p) => (show[p] ? (
          <path key={`ma${p}`} data-testid="fp-ma" d={line(ma(z, t.v, p === 'odd' ? keepOdd : keepEven, maWin), p === 'odd' ? keepOdd : keepEven)}
            fill="none" stroke={p === 'odd' ? maOdd : maEven} strokeWidth={2} opacity={1} />) : null)))}
        </g>
    );
  }, [tracks, z, odd, parity, ghost, mark, joinAll, maWin, dashEven, x0, x1, a0, a1, r0, r1, iw, ih, clipId, oddC, evenC, maOdd, maEven]); // eslint-disable-line react-hooks/exhaustive-deps
  const sel = selected != null ? z[selected] : null;
  // (차례 5 걸음 6: another window's pointer on this bar — shown by the hover layer, the chart not drawn again)
  const zR = useRef(z); zR.current = z;
  useEffect(() => (pointer ? pointer.sub((layer) => { const i = layer == null ? -1 : zR.current.indexOf(layer); hoverSet.current?.(i >= 0 ? i : null); }) : undefined), [pointer]);
  const geo = useRef({ shown, tracks, z, xs, ys, iw, ih, info, pad });
  geo.current = { shown, tracks, z, xs, ys, iw, ih, info, pad };
  return (
    <div className="fp-chart" data-testid={testid} data-span={(x1 - x0).toFixed(3)} data-vzoom={vz ? 1 : 0} data-sel={sel ?? ''} data-parity={parity}
      data-value-min={x0.toFixed(4)} data-value-max={x1.toFixed(4)} data-value-axis="horizontal" data-fit-mode={vz ? 'manual' : 'auto'}
      data-fit-min={fitVals.n ? fitVals.min.toFixed(4) : ''} data-fit-max={fitVals.n ? fitVals.max.toFixed(4) : ''} data-fit-n={fitVals.n}
      data-main-start={r0} data-main-end={r1} data-drawn={fitVals.n} data-drawn-kind={mark} data-join={joinAll && parity === 'all' ? 'all' : 'parity'}
      data-range={`${range[0]}-${range[1]}`}>
      <svg ref={(el) => { svg.current = el; navRef(el as unknown as HTMLElement | null); }} width={W} height={H}
        style={{ display: 'block', userSelect: 'none', touchAction: 'none' }} data-tool={tool} /* (the pointer's look: useChartNav) */
        onMouseMove={(e) => { const [, py] = pt(e); const i = near(py); hoverSet.current?.(i); pointer?.set(i >= 0 ? z[i] : null); host?.tip?.(i >= 0 && info(i) ? [info(i)] : null, e.clientX, e.clientY); }}
        onMouseLeave={() => { hoverSet.current?.(null); pointer?.set(null); host?.tip?.(null, 0, 0); }}>
        <text x={pad.l} y={12} fontSize={ps('label', 11)} fontWeight={700} fill={onTitle ? pc('chart-select', '#1F5FBF') : label} style={onTitle ? { cursor: 'pointer' } : undefined}
          onMouseDown={(e) => e.stopPropagation()} onClick={onTitle} data-nav-skip={onTitle ? 1 : undefined} data-testid={onTitle ? 'fp-col-title' : undefined}>{title}{onTitle ? ' ↗' : ''}</text>
        {/* Datum layers 1…20 shaded */}
        <rect x={pad.l} width={iw} y={ys(Math.min(20, r1))} height={Math.max(0, ys(Math.max(1, r0)) - ys(Math.min(20, r1)))} fill={pc('chart-mark-muted', '#9AA3AF')} opacity={r0 <= 20 ? 0.12 : 0} />
        {ticks.map((t) => (
          <g key={t}><line x1={pad.l - 3} x2={pad.l} y1={ys(t)} y2={ys(t)} stroke={pc('chart-rule-strong', '#9AA3AF')} />
            <text x={pad.l - 5} y={ys(t) + 3} fontSize={ps('tick', 9)} textAnchor="end" fill={tick}>{sl(t, dummy)}</text></g>
        ))}
        <text x={4} y={nameY} fontSize={ps('tick', 9)} fill={tick} data-testid="fp-axis-name">{w('baro.fpchart.axis', {}, '층')}</text>
        {z.length > 0 && z[z.length - 1] >= r0 && z[z.length - 1] <= r1 && !ticks.includes(z[z.length - 1]) && (
          <text x={pad.l - 5} y={ys(z[z.length - 1]) + 3} fontSize={ps('tick', 9)} fontWeight={700} textAnchor="end" fill={label} data-testid="fp-top-layer">{sl(z[z.length - 1], dummy)}</text>)}
        {zero && x0 < 0 && x1 > 0 && <line data-testid="fp-zero" x1={xs(0)} x2={xs(0)} y1={pad.t} y2={pad.t + ih} stroke={pc('chart-rule-strong', '#8A93A0')} strokeWidth={1} />}
        {/* grade limits around each parity's Datum, and the Datum lines */}
        {datum && (['odd', 'even'] as const).map((p) => (datum[p] == null || !show[p] ? null : (
          <g key={p} data-testid={`fp-datum-${p}`}>
            <line x1={xs(datum[p] as number)} x2={xs(datum[p] as number)} y1={pad.t} y2={pad.t + ih} stroke={p === 'odd' ? oddC : evenC} strokeDasharray="4 3" opacity={0.7} />
            {limits && (['A', 'B', 'C'] as const).map((g) => (limits[g] == null ? null : [-1, 1].map((s) => (
              <line key={`${g}${s}`} data-testid="fp-limit" x1={xs((datum[p] as number) + s * (limits[g] as number))} x2={xs((datum[p] as number) + s * (limits[g] as number))}
                y1={pad.t} y2={pad.t + ih} stroke={gradeC(g)} strokeDasharray="2 3" opacity={p === 'odd' ? 0.8 : 0.45}>
                <title>{w('baro.fpchart.limit', { g, par: w(`baro.fpchart.${p}`, {}, ''), v: (limits[g] as number).toFixed(2) }, `${g} 한계 (${p === 'odd' ? '홀' : '짝'} Datum ± ${(limits[g] as number).toFixed(2)} µm)`)}</title></line>
            ))))}
            {limits && (p === 'odd' || !show.odd) && (['A', 'B', 'C'] as const).map((g) => (limits[g] == null ? null : [-1, 1].map((s) => {
              const x = xs((datum[p] as number) + s * (limits[g] as number));
              return x < pad.l || x > pad.l + iw ? null : <text key={`t${g}${s}`} data-testid="fp-limit-label" x={x} y={pad.t - 2} fontSize={ps('tick', 8)} fontWeight={700} textAnchor="middle"
                fill={gradeC(g)}>{g}</text>;
            })))}
          </g>
        )))}
        <defs><clipPath id={clipId}><rect x={pad.l} y={pad.t} width={iw} height={ih} /></clipPath></defs>
        {values}
        {sel != null && sel >= r0 && sel <= r1 && <line data-testid="fp-selected" x1={pad.l} x2={pad.l + iw} y1={ys(sel)} y2={ys(sel)} stroke={pc('chart-select', '#1F5FBF')} strokeDasharray="3 2" />}
        {span && <rect data-testid="fp-span" x={pad.l} width={iw} y={ys(Math.max(span[0], span[1]))} height={Math.abs(ys(span[0]) - ys(span[1]))} fill={pc('chart-select-wash-1', 'rgba(31,95,191,.12)')} />}
        {drag && drag.mode !== 'pan' && <rect x={pad.l} width={iw} y={Math.min(ys(drag.a), ys(drag.b))} height={Math.abs(ys(drag.a) - ys(drag.b))}
          fill={drag.mode === 'zoom' ? pc('chart-drag-zoom', 'rgba(122,79,208,.12)') : pc('chart-drag-select', 'rgba(31,95,191,.1)')} />}
        {corrected && <g data-testid="fp-corrected" data-n={corrected.filter(Boolean).length}>{z.map((layer, i) => (corrected[i] && shown(i)
          ? <rect key={i} x={pad.l} y={ys(layer) - 1} width={5} height={2} fill={pc('status-warn', '#B45309')}><title>{w('baro.fpchart.corrected', { layer: sl(layer, dummy) }, `${sl(layer, dummy)}층: 보정값 ≠ 측정값`)}</title></rect> : null))}</g>}
        <line x1={pad.l} x2={pad.l + iw} y1={pad.t + ih} y2={pad.t + ih} stroke={pc('chart-rule', '#C9CED6')} />
        <text x={pad.l} y={H - 6} fontSize={ps('tick', 9)} fill={tick}>{x0.toFixed(1)}</text>
        <text x={pad.l + iw} y={H - 6} fontSize={ps('tick', 9)} fill={tick} textAnchor="end">{x1.toFixed(1)} µm</text>
        {alt && <text x={pad.l + iw} y={12} fontSize={ps('tick', 9)} fill={pc('chart-note', '#8A93A0')} textAnchor="end" data-testid="fp-alt-axis">{w('baro.fpchart.altAxis', { a: a0.toFixed(0), b: a1.toFixed(0) }, `보정값 ${a0.toFixed(0)}…${a1.toFixed(0)} µm (옅은 선)`)}</text>}
      </svg>
      <FpHover bind={(f) => { hoverSet.current = f; }} geo={geo} W={W} H={H} ownTip={!host?.tip} />
    </div>
  );
}

type FpGeo = { shown: (i: number) => boolean; tracks: FpTrack[]; z: number[]; xs: (v: number) => number; ys: (l: number) => number; iw: number; ih: number; info: (i: number) => string; pad: typeof PAD };
/** The hover layer of a ④ FP chart (MULTIWINDOW 4.1 표시 겹): its own state, an svg over the chart and the tip — the chart
 *  (hundreds of points) is not re-rendered while the mouse moves. RC5 6.2: the hovered layer across, and a line at its
 *  value with the number (the value axis is across here). */
function FpHover({ bind, geo, W, H, ownTip }: { bind: (f: (h: number | null) => void) => void; geo: { current: FpGeo }; W: number; H: number; ownTip: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => { bind(setHover); }, [bind]);
  const { pc, ps } = usePaint(); const cursor = pc('chart-cursor', '#1C1F24');
  const { shown, tracks, z, xs, ys, iw, ih, info, pad } = geo.current;
  if (hover == null || !shown(hover)) return null;
  const draw = (() => {
          const main = tracks.find((t) => !t.alt && !t.overlay && !t.hollow);
          const v = main?.v[hover];
          return (<g data-testid="fp-hover">
            <line x1={pad.l} x2={pad.l + iw} y1={ys(z[hover])} y2={ys(z[hover])} stroke={cursor} strokeWidth={0.8} opacity={0.6} />
            {v != null && xs(v) >= pad.l && xs(v) <= pad.l + iw && <>
              <line x1={xs(v)} x2={xs(v)} y1={pad.t} y2={pad.t + ih} stroke={pc('chart-cursor-dash', '#1C1F24')} strokeDasharray="3 3" opacity={0.55} />
              {(() => { const big = ps('tick', 9) > 9, bw = big ? v.toFixed(1).length * 7.5 + 10 : 40, bh = big ? 17 : 13; // (걸음 12: the box fits the frame's text)
                return <rect x={xs(v) - bw / 2} y={pad.t + ih + 2} width={bw} height={bh} fill={cursor} />; })()}
              <text x={xs(v)} y={pad.t + ih + (ps('tick', 9) > 9 ? 15 : 12)} fontSize={ps('tick', 9)} fill={pc('chart-cursor-text', '#fff')} textAnchor="middle" data-testid="fp-hover-value">{v.toFixed(1)}</text></>}
          </g>);
  })();
  return (<>
    <svg width={W} height={H} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>{draw}</svg>
    {ownTip && <div className="fp-tip small" data-testid="fp-tip">{info(hover)}</div>}
  </>);
}
