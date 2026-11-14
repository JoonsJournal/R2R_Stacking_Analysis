// X2 3D 성분 보기 · X3 층 분해 (PLAN bar 2.2 · 2.3; D2 2.15): each corner's displacement split into the five layer
// components with the closed form of barshape/chain.py — the same numbers as the explanation chain.
//   translation (t_x, t_y) · scale ((Δx/2)ξ, (Δy/2)η) · rotation (−(R/2)η, (R/2)ξ) · shear ((S/2)η, (S/2)ξ) ·
//   residual = d − the four (Σ = d exactly)
// [추세 | 흔들림 | 둘 다] (bar 2.2; D2 2.15): 추세 = each corner's component, per axis, fitted by a least-squares line in
// each trend segment of its signal (translation: tilt_md · tilt_cd, scale: scale, rotation: twist, shear · residual:
// every boundary), 흔들림 = the rest — 추세 + 흔들림 = the component exactly.
import type { LayerSeries, TrendSegment } from '../api';
import { CORNERS } from './geometry';
import type { Pt } from './stats';

export const COMPONENTS = ['translation', 'scale', 'rotation', 'shear', 'residual'] as const;
export type Component = (typeof COMPONENTS)[number];
export const COMPONENT_KO: Record<Component, string> = {
  translation: '이동 (Translation)', scale: '간격 (Scale)', rotation: '회전 (Rotation)', shear: '전단 (Shear)', residual: '국부 (Residual)',
};

export const PARTS = ['both', 'trend', 'jitter'] as const;
export type Part = (typeof PARTS)[number];
export const PART_KO: Record<Part, string> = { both: '둘 다', trend: '추세', jitter: '흔들림' };
const SIGNALS: Record<Component, string[] | null> = { translation: ['tilt_md', 'tilt_cd'], scale: ['scale'], rotation: ['twist'], shear: null, residual: null };

/** The pieces (index ranges [a, b]) of a component: its signals' segment boundaries (none: the whole bar). */
export function pieces(layerIdx: number[], segs: TrendSegment[] | null | undefined, c: Component): [number, number][] {
  const n = layerIdx.length, want = SIGNALS[c];
  const cuts = new Set<number>();
  for (const s of segs ?? []) {
    if (want && !want.includes(s.metric)) continue;
    const i = layerIdx.findIndex((z) => z >= s.k_start);
    if (i > 0) cuts.add(i);
  }
  const at = [0, ...[...cuts].sort((a, b) => a - b), n];
  return at.slice(0, -1).map((a, j) => [a, at[j + 1] - 1] as [number, number]).filter(([a, b]) => b >= a);
}

/** The piecewise least-squares line of v over the pieces (a one-point piece: the point). */
export function piecewiseFit(v: number[], ps: [number, number][]): number[] {
  const out = new Array<number>(v.length);
  for (const [a, b] of ps) {
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let k = a; k <= b; k++) if (Number.isFinite(v[k])) { n++; sx += k; sy += v[k]; sxx += k * k; sxy += k * v[k]; }
    const den = n * sxx - sx * sx, slope = n > 1 && den !== 0 ? (n * sxy - sx * sy) / den : 0, icp = n ? (sy - slope * sx) / n : NaN;
    for (let k = a; k <= b; k++) out[k] = Number.isFinite(v[k]) ? icp + slope * k : v[k];
  }
  return out;
}

/** ξ, η of each engine corner: its design arm over the half extent (corners ±1). */
export function cornerXi(arms: Pt[]): Pt[] {
  const ax = Math.max(...arms.map((p) => Math.abs(p[0]))) || 1, by = Math.max(...arms.map((p) => Math.abs(p[1]))) || 1;
  return arms.map(([x, y]) => [x / ax, y / by] as Pt);
}

/** Corner i's component c at layer k: [x, y] µm. */
export function part(L: LayerSeries, xi: Pt[], c: Component, i: number, k: number): Pt {
  const [x, y] = xi[i];
  switch (c) {
    case 'translation': return [L.tx[k], L.ty[k]];
    case 'scale': return [(L.dx[k] / 2) * x, (L.dy[k] / 2) * y];
    case 'rotation': return [(-L.rot[k] / 2) * y, (L.rot[k] / 2) * x];
    case 'shear': return [(L.shear[k] / 2) * y, (L.shear[k] / 2) * x];
    case 'residual': {
      const d: Pt = [L.d[`${CORNERS[i]}_x`][k], L.d[`${CORNERS[i]}_y`][k]];
      const s = (['translation', 'scale', 'rotation', 'shear'] as const).map((q) => part(L, xi, q, i, k));
      return [d[0] - s.reduce((a, p) => a + p[0], 0), d[1] - s.reduce((a, p) => a + p[1], 0)];
    }
  }
}

/** X2: the layers with each corner's displacement = the sum of the chosen components (none or all = every one; all
 *  with 둘 다 = the bar as measured), each its 추세, its 흔들림 or both. */
export function componentLayers(L: LayerSeries, arms: Pt[], chosen: Component[], which: Part = 'both', segs?: TrendSegment[] | null): LayerSeries {
  const all = !chosen.length || chosen.length === COMPONENTS.length;
  if (all && which === 'both') return L;
  const use = all ? [...COMPONENTS] : chosen;
  const xi = cornerXi(arms);
  const n = L.layer_idx.length;
  const d: Record<string, number[]> = { ...L.d };
  CORNERS.forEach((c, i) => {
    const x = new Array<number>(n).fill(0), y = new Array<number>(n).fill(0);
    for (const q of use) {
      const px = new Array<number>(n), py = new Array<number>(n);
      for (let k = 0; k < n; k++) { const p = part(L, xi, q, i, k); px[k] = p[0]; py[k] = p[1]; }
      let ox = px, oy = py;
      if (which !== 'both') {
        const ps = pieces(L.layer_idx, segs, q), fx = piecewiseFit(px, ps), fy = piecewiseFit(py, ps);
        ox = which === 'trend' ? fx : px.map((v, k) => v - fx[k]);
        oy = which === 'trend' ? fy : py.map((v, k) => v - fy[k]);
      }
      for (let k = 0; k < n; k++) { x[k] += ox[k]; y[k] += oy[k]; }
    }
    d[`${c}_x`] = x; d[`${c}_y`] = y;
  });
  return { ...L, d };
}
