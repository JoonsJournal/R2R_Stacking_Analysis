// W FP chart (PLAN bar 3.3 · 3.5 · 3.6 · 3.7): one camera axis (X · MD or Y · CD) — layers up the side (layer 1 at the
// bottom, as the profiles), the FP value across. Odd layers red, even blue, following the parity view (the other
// parity faint when "겹치기"); the Datum of each parity as a vertical line with layers 1…20 shaded; the grade
// limits A · B · C on both sides of the Datum; the moving average; the selected layer dotted (shared with every
// screen); a hover tip; a click selects the layer; wheel / drag zoom the layer axis, Shift-drag zooms the values (W7),
// double click resets both. The values as points (default) or a thin faint line, the moving average 2 px on top;
// A · B · C at the top of the limit lines, the layer axis named with the top layer, 0 when the values are relative.
import { useMemo, useRef, useState } from 'react';
import type { Parity } from '../../lib/analysisSettings';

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

export function FpChart({ title, z, odd, tracks, datum, limits, parity, ghost, selected, range, maWin, onPick, onRange, width, height, info, testid, dashEven = false, onTitle, xSpan, mark = 'line', zero = false }: {
  title: string; z: number[]; odd: boolean[]; tracks: FpTrack[]; datum: { odd: number | null; even: number | null } | null;
  limits: FpLimits | null; parity: Parity; ghost: boolean; selected: number | null; range: [number, number];
  maWin: number | null; onPick: (layer: number) => void; onRange: (r: [number, number] | null) => void;
  width: number; height: number; info: (i: number) => string; testid: string;
  dashEven?: boolean; // W8: parity by line style (odd solid, even dashed), colour by the track (MD / CD)
  onTitle?: () => void; // W8: the column title opens the camera's window
  xSpan?: number; // W8: a value span shared by the columns (centre per column)
  mark?: 'line' | 'dot'; // the main values: a thin faint line or points
  zero?: boolean; // the 0 line (relative values)
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const [hz, setHz] = useState<{ a: number; b: number } | null>(null); // Shift-drag on the value axis (px), then
  const [vz, setVz] = useState<[number, number] | null>(null); // the value window it set (µm)
  const W = Math.max(120, width), H = Math.max(120, height);
  const iw = W - PAD.l - PAD.r, ih = H - PAD.t - PAD.b;
  const [r0, r1] = range;
  const shown = (i: number) => z[i] >= r0 && z[i] <= r1;
  const keepOdd = odd.map((o) => o), keepEven = odd.map((o) => !o);
  const show = { odd: parity !== 'even', even: parity !== 'odd' };
  const faint = { odd: parity === 'even' && ghost, even: parity === 'odd' && ghost };
  // x domain: every drawn value in range, the Datum ± the widest limit
  const [x0, x1] = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    if (vz) return vz;
    tracks.filter((t) => !t.alt && !t.overlay).forEach((t) => t.v.forEach((v, i) => { if (v != null && shown(i)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }));
    const lim = limits?.A ?? 0; // the A limit always in view; B · C drawn where they fall inside
    [datum?.odd, datum?.even].forEach((d) => { if (d != null && lim) { lo = Math.min(lo, d - lim); hi = Math.max(hi, d + lim); } });
    if (!Number.isFinite(lo)) return [-1, 1];
    if (xSpan) { const c = (lo + hi) / 2; return [c - xSpan / 2, c + xSpan / 2]; }
    const pad = (hi - lo) * 0.06 || 1;
    return [lo - pad, hi + pad];
  }, [tracks, limits, datum, r0, r1, xSpan, vz]); // eslint-disable-line react-hooks/exhaustive-deps
  const xs = (v: number) => PAD.l + ((v - x0) / (x1 - x0)) * iw;
  // W4 "둘 다": the actual coordinate on its own axis (top), the Datum displacement on the main one (bottom)
  const alt = tracks.find((t) => t.alt);
  const [a0, a1] = useMemo(() => {
    let lo = Infinity, hi = -Infinity;
    alt?.v.forEach((v, i) => { if (v != null && shown(i)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
    if (!Number.isFinite(lo)) return [0, 1];
    const pad = (hi - lo) * 0.06 || 1;
    return [lo - pad, hi + pad];
  }, [alt, r0, r1]); // eslint-disable-line react-hooks/exhaustive-deps
  const xa = (v: number) => PAD.l + ((v - a0) / (a1 - a0)) * iw;
  const ys = (layer: number) => PAD.t + (1 - (layer - r0) / Math.max(1, r1 - r0)) * ih;
  const layerAt = (py: number) => Math.round(r0 + (1 - (py - PAD.t) / ih) * (r1 - r0));
  const valAt = (px: number) => x0 + ((px - PAD.l) / iw) * (x1 - x0);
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
  const pt = (e: React.MouseEvent) => { const r = svg.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const ticks = useMemo(() => {
    const span = r1 - r0, step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((s) => span / s <= 6) ?? 500;
    const out: number[] = [];
    for (let t = Math.ceil(r0 / step) * step; t <= r1; t += step) out.push(t);
    return out;
  }, [r0, r1]);
  const sel = selected != null ? z[selected] : null;
  return (
    <div className="fp-chart" data-testid={testid} data-span={(x1 - x0).toFixed(3)} data-vzoom={vz ? 1 : 0} data-sel={sel ?? ''} data-parity={parity}
      data-range={`${range[0]}-${range[1]}`}>
      <svg ref={svg} width={W} height={H} style={{ display: 'block', userSelect: 'none' }}
        onMouseMove={(e) => { const [px, py] = pt(e); setHover(near(py)); if (drag) setDrag([drag[0], py]); if (hz) setHz({ ...hz, b: px }); }}
        onMouseLeave={() => { setHover(null); setDrag(null); setHz(null); }}
        onMouseDown={(e) => { const [px, py] = pt(e); if (e.shiftKey) setHz({ a: px, b: px }); else setDrag([py, py]); }}
        onMouseUp={(e) => {
          const [px, py] = pt(e);
          if (hz) {  // W7 Shift-drag = zoom the values
            if (Math.abs(hz.a - px) > 6) setVz([valAt(Math.min(hz.a, px)), valAt(Math.max(hz.a, px))]);
            setHz(null);
            return;
          }
          if (drag && Math.abs(drag[0] - py) > 6) {  // drag = zoom the layer range
            const a = layerAt(Math.max(drag[0], py)), b = layerAt(Math.min(drag[0], py));
            if (b - a >= 2) onRange([a, b]);
          } else { const i = near(py); if (i >= 0) onPick(z[i]); } // (from this event: the hover state may lag)
          setDrag(null);
        }}
        onDoubleClick={() => { setVz(null); onRange(null); }}
        onWheel={(e) => {  // wheel = zoom the layer axis around the pointer
          const [, py] = pt(e);
          const c = layerAt(py), f = e.deltaY > 0 ? 1.25 : 0.8;
          const a = Math.round(c - (c - r0) * f), b = Math.round(c + (r1 - c) * f);
          onRange([Math.max(z[0], a), Math.min(z[z.length - 1], Math.max(a + 3, b))]);
        }}>
        <text x={PAD.l} y={12} fontSize={11} fontWeight={700} fill={onTitle ? '#1F5FBF' : '#1C1F24'} style={onTitle ? { cursor: 'pointer' } : undefined}
          onMouseDown={(e) => e.stopPropagation()} onClick={onTitle} data-testid={onTitle ? 'fp-col-title' : undefined}>{title}{onTitle ? ' ↗' : ''}</text>
        {/* Datum layers 1…20 shaded */}
        <rect x={PAD.l} width={iw} y={ys(Math.min(20, r1))} height={Math.max(0, ys(Math.max(1, r0)) - ys(Math.min(20, r1)))} fill="#9AA3AF" opacity={r0 <= 20 ? 0.12 : 0} />
        {ticks.map((t) => (
          <g key={t}><line x1={PAD.l - 3} x2={PAD.l} y1={ys(t)} y2={ys(t)} stroke="#9AA3AF" />
            <text x={PAD.l - 5} y={ys(t) + 3} fontSize={9} textAnchor="end" fill="#5B6470">{t}</text></g>
        ))}
        <text x={4} y={PAD.t - 6} fontSize={9} fill="#5B6470" data-testid="fp-axis-name">층</text>
        {z.length > 0 && z[z.length - 1] >= r0 && z[z.length - 1] <= r1 && !ticks.includes(z[z.length - 1]) && (
          <text x={PAD.l - 5} y={ys(z[z.length - 1]) + 3} fontSize={9} fontWeight={700} textAnchor="end" fill="#1C1F24" data-testid="fp-top-layer">{z[z.length - 1]}</text>)}
        {zero && x0 < 0 && x1 > 0 && <line data-testid="fp-zero" x1={xs(0)} x2={xs(0)} y1={PAD.t} y2={PAD.t + ih} stroke="#8A93A0" strokeWidth={1} />}
        {/* grade limits around each parity's Datum, and the Datum lines */}
        {datum && (['odd', 'even'] as const).map((p) => (datum[p] == null || !show[p] ? null : (
          <g key={p} data-testid={`fp-datum-${p}`}>
            <line x1={xs(datum[p] as number)} x2={xs(datum[p] as number)} y1={PAD.t} y2={PAD.t + ih} stroke={p === 'odd' ? ODD : EVEN} strokeDasharray="4 3" opacity={0.7} />
            {limits && (['A', 'B', 'C'] as const).map((g) => (limits[g] == null ? null : [-1, 1].map((s) => (
              <line key={`${g}${s}`} data-testid="fp-limit" x1={xs((datum[p] as number) + s * (limits[g] as number))} x2={xs((datum[p] as number) + s * (limits[g] as number))}
                y1={PAD.t} y2={PAD.t + ih} stroke={g === 'A' ? '#2E7D32' : g === 'B' ? '#B7791F' : '#C53030'} strokeDasharray="2 3" opacity={p === 'odd' ? 0.8 : 0.45}>
                <title>{`${g} 한계 (${p === 'odd' ? '홀' : '짝'} Datum ± ${(limits[g] as number).toFixed(2)} µm)`}</title></line>
            ))))}
            {limits && (p === 'odd' || !show.odd) && (['A', 'B', 'C'] as const).map((g) => (limits[g] == null ? null : [-1, 1].map((s) => {
              const x = xs((datum[p] as number) + s * (limits[g] as number));
              return x < PAD.l || x > PAD.l + iw ? null : <text key={`t${g}${s}`} data-testid="fp-limit-label" x={x} y={PAD.t - 2} fontSize={8} fontWeight={700} textAnchor="middle"
                fill={g === 'A' ? '#2E7D32' : g === 'B' ? '#B7791F' : '#C53030'}>{g}</text>;
            })))}
          </g>
        )))}
        {tracks.map((t, k) => (['odd', 'even'] as const).map((p) => (!show[p] && !faint[p] ? null : (
          t.hollow
            ? <g key={`${k}${p}`}>{z.map((layer, i) => (((p === 'odd') === odd[i]) && shown(i) && t.v[i] != null
              ? <circle key={i} cx={xs(t.v[i] as number)} cy={ys(layer)} r={2.2} fill="none" stroke={p === 'odd' ? ODD : EVEN} opacity={0.8} /> : null))}</g>
            : t.both && p === 'even' ? null
            : mark === 'dot' && !t.overlay && !t.alt && !t.faint
              ? <g key={`${k}${p}`} data-testid={`fp-dots-${p}`} opacity={faint[p] ? 0.2 : 0.55}>{z.map((layer, i) => (((p === 'odd') === odd[i]) && shown(i) && t.v[i] != null
                ? <circle key={i} cx={xs(t.v[i] as number)} cy={ys(layer)} r={1.5} fill={dashEven ? t.color : t.color ?? (p === 'odd' ? ODD : EVEN)} /> : null))}</g>
            : <path key={`${k}${p}`} data-testid={t.overlay ? 'fp-overlay' : `fp-line-${p}`} data-label={t.overlay ? t.label : undefined} data-alt={t.alt ? 1 : undefined}
              d={line(t.v, t.both ? z.map(() => true) : p === 'odd' ? keepOdd : keepEven, t.alt ? xa : xs)} fill="none"
              stroke={dashEven ? t.color : t.color ?? (p === 'odd' ? ODD : EVEN)} strokeDasharray={t.dash ?? (dashEven && p === 'even' ? '4 3' : undefined)}
              strokeWidth={1} opacity={faint[p] ? 0.2 : t.faint || !t.overlay ? 0.45 : 1}>{t.overlay && <title>{t.label}</title>}</path>
        ))))}
        {maWin && tracks.filter((t) => !t.faint && !t.hollow && !t.overlay).slice(0, 1).map((t) => (['odd', 'even'] as const).map((p) => (show[p] ? (
          <path key={`ma${p}`} data-testid="fp-ma" d={line(ma(z, t.v, p === 'odd' ? keepOdd : keepEven, maWin), p === 'odd' ? keepOdd : keepEven)}
            fill="none" stroke={p === 'odd' ? '#7C2D12' : '#1E3A8A'} strokeWidth={2} opacity={1} />) : null)))}
        {sel != null && sel >= r0 && sel <= r1 && <line data-testid="fp-selected" x1={PAD.l} x2={PAD.l + iw} y1={ys(sel)} y2={ys(sel)} stroke="#1F5FBF" strokeDasharray="3 2" />}
        {hz && Math.abs(hz.a - hz.b) > 6 && <rect x={Math.min(hz.a, hz.b)} width={Math.abs(hz.a - hz.b)} y={PAD.t} height={ih} fill="rgba(122,79,208,.12)" />}
        {drag && Math.abs(drag[0] - drag[1]) > 6 && <rect x={PAD.l} width={iw} y={Math.min(...drag)} height={Math.abs(drag[0] - drag[1])} fill="rgba(31,95,191,.1)" />}
        <line x1={PAD.l} x2={PAD.l + iw} y1={PAD.t + ih} y2={PAD.t + ih} stroke="#C9CED6" />
        <text x={PAD.l} y={H - 6} fontSize={9} fill="#5B6470">{x0.toFixed(1)}</text>
        <text x={PAD.l + iw} y={H - 6} fontSize={9} fill="#5B6470" textAnchor="end">{x1.toFixed(1)} µm</text>
        {alt && <text x={PAD.l + iw} y={12} fontSize={9} fill="#8A93A0" textAnchor="end" data-testid="fp-alt-axis">실제 {a0.toFixed(0)}…{a1.toFixed(0)} µm (옅은 선)</text>}
      </svg>
      {hover != null && <div className="fp-tip small" data-testid="fp-tip">{info(hover)}</div>}
    </div>
  );
}
