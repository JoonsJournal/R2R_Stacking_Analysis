// ④ layer profiles: y = layer (layer 1 at the bottom, same direction and — when the 3D view
// publishes its layer → pixel mapping — the same height as the 3D stack), x = value. Four narrow
// columns share y: t_x (MD) | t_y (CD) | scale s_x·s_y·s̄ + quadratic fit | rotation θ + linear fit.
// ● odd ○ even layers, dashed fits, optional N-layer moving average (view setting ma); k and hover lines in all.
// Coordinate display (lib/coords): 실제 좌표 draws t_x / t_y as the centre of the used cameras in actual
// coordinates; 둘 다 lays that over the relative trajectory as a faint line on its own scale.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BarDetail } from '../../api';
import { fmt } from '../../lib/format';
import { centreActual } from '../../lib/coords';
import { K_COLOR } from '../../lib/geometry';
import { linfit, movingAvg, quadfit } from '../../lib/stats';
import { useUI } from '../../store';

export const PROFILE_PAD = 0.08; // default vertical margin (fraction), same as the 3D auto-fit
const BAR_H = 22, HEAD = 34, FOOT = 18;
/** Plot area top / bottom offsets inside the component: the 3D fit keeps its layers inside them. */
export const PROFILE_PLOT_TOP = BAR_H + HEAD;
export const PROFILE_PLOT_BOTTOM = FOOT;

interface Series { v: ArrayLike<number>; color: string; kind: 'points' | 'line' | 'dash'; faint?: boolean; own?: boolean } // own: own x scale
interface Col { key: string; title: string; unit: string; series: Series[]; at: (k: number) => string; ownNote?: string }

/** Pixel y of the first (y1) and last (yN) layer centre, measured from the top of the 3D canvas,
 * which shares its top edge with this component. */
export interface LayerYMap { y1: number; yN: number; boxTop?: number; boxBottom?: number }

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

export default function LayerProfiles({ detail, yMap, onHeight }: {
  detail: BarDetail; yMap: LayerYMap | null; onHeight?: (h: number) => void;
}) {
  const L = detail.layers;
  const n = L.layer_idx.length;
  const [ma, setMa] = useState(false);
  const win = useUI((s) => s.ma); // moving-average window N (per-viewer view setting)
  const k = useUI((s) => s.selectedLayer);
  const hover = useUI((s) => s.hoverLayer);
  const set = useUI((s) => s.set);
  const coord = useUI((s) => s.coord);
  const act = useMemo(() => (detail.cams && coord !== 'rel' ? centreActual(detail.cams, n) : null), [detail.cams, coord, n]);
  const box = useRef<HTMLDivElement>(null);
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
    const fitLin = (v: ArrayLike<number>) => { const f = linfit(z, v); return Float64Array.from(z, (x) => f.intercept + f.slope * x); };
    const s = Float64Array.from(L.sx, (x, i) => (x + L.sy[i]) / 2);
    const q = quadfit(Array.from(z, (x) => x - zc), s);
    const sFit = Float64Array.from(z, (x) => q[0] + q[1] * (x - zc) + q[2] * (x - zc) ** 2);
    const m = (v: ArrayLike<number>) => movingAvg(v, win);
    const opt = (v: ArrayLike<number>, color: string): Series[] => (ma ? [{ v: m(v), color, kind: 'line' }] : []);
    // t columns: relative (engine t), actual (centre of the cameras' FP values) or relative + faint actual
    const tCol = (key: 'tx' | 'ty', title: string, rel: number[], a: Float64Array | undefined, color: string, dark: string): Col => {
      if (a && coord === 'abs') {
        return { key, title: `${title} 실제`, unit: 'µm', at: (i) => fmt(a[i], 2),
          series: [{ v: a, color, kind: 'points' }, ...opt(a, dark), { v: fitLin(a), color: dark, kind: 'dash' }] };
      }
      const both = a && coord === 'both';
      return { key, title, unit: 'µm', at: (i) => (both ? `${fmt(rel[i], 2)} · 실제 ${fmt(a![i], 1)}` : fmt(rel[i], 2)),
        ownNote: both ? (() => { const [lo, hi] = domain([{ v: a!, color, kind: 'line' }], false); return `실제 ${fmt(lo, 0)}…${fmt(hi, 0)}`; })() : undefined,
        series: [{ v: rel, color, kind: 'points' }, ...opt(rel, dark), { v: fitLin(rel), color: dark, kind: 'dash' },
          ...(both ? [{ v: a!, color: dark, kind: 'line', faint: true, own: true } as Series] : [])] };
    };
    return [
      tCol('tx', 't_x (MD)', L.tx, act?.x, '#C25E00', '#7A3B00'),
      tCol('ty', 't_y (CD)', L.ty, act?.y, '#6B3FA0', '#45277A'),
      { key: 's', title: '배율 s_x·s_y·s̄', unit: 'ppm', at: (i) => `${fmt(s[i], 0)} (x ${fmt(L.sx[i], 0)} · y ${fmt(L.sy[i], 0)})`,
        series: [
          { v: L.sx, color: '#2E7D32', kind: 'points', faint: true }, { v: L.sy, color: '#86B98A', kind: 'points', faint: true },
          { v: s, color: '#1B5E20', kind: 'points' }, ...opt(L.sx, '#2E7D32'), ...opt(L.sy, '#86B98A'),
          { v: sFit, color: '#0B3D10', kind: 'dash' }] },
      { key: 'theta', title: '회전 θ', unit: 'µrad', at: (i) => fmt(L.theta[i], 0),
        series: [{ v: L.theta, color: '#1F5FBF', kind: 'points' }, ...opt(L.theta, '#123A75'), { v: fitLin(L.theta), color: '#123A75', kind: 'dash' }] },
    ];
  }, [L, n, ma, win, act, coord]);

  // layer number → plot y (px): the 3D mapping shifted into the plot area, or an 8 % margin
  const plotH = Math.max(40, size.h - HEAD - FOOT);
  const ym = yMap && Number.isFinite(yMap.y1) && Number.isFinite(yMap.yN) && Math.abs(yMap.y1 - yMap.yN) > 10
    ? { y1: yMap.y1 - PROFILE_PLOT_TOP, yN: yMap.yN - PROFILE_PLOT_TOP } : { y1: plotH * (1 - PROFILE_PAD), yN: plotH * PROFILE_PAD };
  const l1 = L.layer_idx[0], lN = L.layer_idx[n - 1];
  const yOf = (layer: number) => ym.y1 + ((layer - l1) / Math.max(1, lN - l1)) * (ym.yN - ym.y1);
  const layerAt = (y: number) => l1 + ((y - ym.y1) / (ym.yN - ym.y1)) * (lN - l1);

  const AXIS_W = 34;
  const colW = Math.max(60, (size.w - AXIS_W) / 4);
  const nearest = (layer: number) => {
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (L.layer_idx[mid] < layer) lo = mid + 1; else hi = mid; }
    return lo > 0 && Math.abs(L.layer_idx[lo - 1] - layer) < Math.abs(L.layer_idx[lo] - layer) ? lo - 1 : lo;
  };
  const ticks = useMemo(() => {
    const span = lN - l1, step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((s) => span / s <= Math.max(3, plotH / 60)) ?? 1000;
    const out = [l1];
    for (let t = Math.ceil(l1 / step) * step; t < lN; t += step) if (t - l1 > step / 3 && lN - t > step / 3) out.push(t);
    out.push(lN);
    return out;
  }, [l1, lN, plotH]);

  return (
    <div className="lp" data-testid="layer-profiles" data-k-y={k != null && k < n ? (yOf(L.layer_idx[k]) + PROFILE_PLOT_TOP).toFixed(1) : undefined}>
      <div className="lp-bar" style={{ height: BAR_H }}>
        <label className="small row" style={{ gap: 4 }}><input type="checkbox" checked={ma} onChange={(e) => setMa(e.target.checked)} /> {win}층 이동평균</label>
        <span className="small muted" data-testid="profile-ref">{detail.reference.label}</span>
        <span className="small muted">● 홀 ○ 짝 · 점선 = 적합</span>
        {act && coord === 'both' && (
          <span className="small muted" data-testid="profile-actual-note">옅은 선 = 실제 궤적은 Datum 만큼 평행이동한 것(모양 동일, 위치만 다름)</span>
        )}
        {act && coord === 'abs' && <span className="small muted" data-testid="profile-actual-note">t = 쓰는 카메라 평균의 실제 좌표</span>}
      </div>
      <div ref={box} className="lp-body">
        <div className="lp-axis" style={{ width: AXIS_W, paddingTop: HEAD }}>
          <div style={{ position: 'relative', height: plotH }}>
            {ticks.map((t) => <span key={t} style={{ position: 'absolute', right: 4, top: yOf(t) - 6 }}>{t}</span>)}
          </div>
          <div className="small muted" style={{ textAlign: 'right', paddingRight: 4 }}>층</div>
        </div>
        {cols.map((c) => (
          <ProfileCol key={c.key} c={c} w={colW} plotH={plotH} head={HEAD} L={L} yOf={yOf} k={k} hover={hover}
            onLayer={(y, click) => {
              const i = nearest(layerAt(y));
              if (click) set({ selectedLayer: i }); else if (i !== useUI.getState().hoverLayer) set({ hoverLayer: i });
            }}
            onLeave={() => set({ hoverLayer: null })} />
        ))}
      </div>
    </div>
  );
}

function ProfileCol({ c, w, plotH, head, L, yOf, k, hover, onLayer, onLeave }: {
  c: Col; w: number; plotH: number; head: number; L: BarDetail['layers']; yOf: (layer: number) => number;
  k: number | null; hover: number | null; onLayer: (y: number, click: boolean) => void; onLeave: () => void;
}) {
  const data = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const [lo, hi] = useMemo(() => domain(c.series.filter((s) => !s.own)), [c.series]);
  const [olo, ohi] = useMemo(() => domain(c.series.filter((s) => s.own), false), [c.series]);
  const xOf = (v: number) => 4 + ((v - lo) / (hi - lo)) * (w - 8);
  const xOwn = (v: number) => 4 + ((v - olo) / (ohi - olo || 1)) * (w - 8);
  const n = L.layer_idx.length;

  useEffect(() => {
    const cv = data.current;
    if (!cv) return;
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(w * dpr); cv.height = Math.round(plotH * dpr);
    cv.style.width = `${w}px`; cv.style.height = `${plotH}px`;
    const ctx = cv.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, plotH);
    // zero line
    if (lo < 0 && hi > 0) { ctx.fillStyle = '#D9DCE1'; ctx.fillRect(Math.round(xOf(0)), 0, 1, plotH); }
    const r = Math.max(0.9, Math.min(1.8, plotH / n / 1.6));
    for (const s of c.series) {
      if (s.kind === 'points') {
        ctx.globalAlpha = s.faint ? 0.25 : 1;
        for (let i = 0; i < n; i++) {
          const v = s.v[i];
          if (!Number.isFinite(v)) continue;
          const x = xOf(v), y = yOf(L.layer_idx[i]);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          if (L.layer_idx[i] % 2) { ctx.fillStyle = s.color; ctx.fill(); } else { ctx.strokeStyle = s.color; ctx.lineWidth = 0.7; ctx.stroke(); }
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = s.faint ? 0.35 : 1;
        ctx.lineWidth = s.kind === 'dash' ? 1.6 : 1.3;
        ctx.setLineDash(s.kind === 'dash' ? [5, 3] : []);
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
      ctx.strokeStyle = '#1C1F24'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      const y = Math.round(yOf(L.layer_idx[hover])) + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
    }
    if (k != null && k < n) {
      ctx.strokeStyle = K_COLOR; ctx.lineWidth = 2;
      const y = Math.round(yOf(L.layer_idx[k]));
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }, [k, hover, w, plotH, yOf, L, n]);

  const show = k ?? hover;
  return (
    <div className="lp-col" style={{ width: w }} data-testid={`profile-${c.key}`}>
      <div className="lp-head" style={{ height: head }}>
        <b>{c.title}</b> <span className="muted">{c.unit}</span>{c.ownNote && <span className="muted small"> · {c.ownNote}</span>}
        <div className="small" style={{ color: show === k ? '#174A97' : '#1C1F24' }}>{show != null && show < n ? `${L.layer_idx[show]}층 ${c.at(show)}` : ' '}</div>
      </div>
      <div style={{ position: 'relative', height: plotH, cursor: 'crosshair' }}
        onPointerMove={(e) => onLayer(e.clientY - e.currentTarget.getBoundingClientRect().top, false)}
        onPointerLeave={onLeave}
        onClick={(e) => onLayer(e.clientY - e.currentTarget.getBoundingClientRect().top, true)}>
        <canvas ref={data} style={{ position: 'absolute', inset: 0 }} />
        <canvas ref={over} style={{ position: 'absolute', inset: 0 }} data-testid="profile-overlay" />
      </div>
      <div className="lp-foot"><span>{fmt(lo, Math.abs(hi - lo) < 10 ? 1 : 0)}</span><span>{fmt(hi, Math.abs(hi - lo) < 10 ? 1 : 0)}</span></div>
    </div>
  );
}
