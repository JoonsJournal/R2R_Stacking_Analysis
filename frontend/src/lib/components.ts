// X2 3D 성분 보기 · X3 층 분해 (PLAN bar 2.2 · 2.3; D2 2.15): each corner's displacement split into the five layer
// components with the closed form of barshape/chain.py — the same numbers as the explanation chain.
//   translation (t_x, t_y) · scale ((Δx/2)ξ, (Δy/2)η) · rotation (−(R/2)η, (R/2)ξ) · shear ((S/2)η, (S/2)ξ) ·
//   residual = d − the four (Σ = d exactly)
import type { LayerSeries } from '../api';
import { CORNERS } from './geometry';
import type { Pt } from './stats';

export const COMPONENTS = ['translation', 'scale', 'rotation', 'shear', 'residual'] as const;
export type Component = (typeof COMPONENTS)[number];
export const COMPONENT_KO: Record<Component, string> = {
  translation: '이동 (Translation)', scale: '간격 (Scale)', rotation: '회전 (Rotation)', shear: '전단 (Shear)', residual: '국부 (Residual)',
};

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

/** X2: the layers with each corner's displacement = the sum of the chosen components (all = the bar as measured). */
export function componentLayers(L: LayerSeries, arms: Pt[], chosen: Component[]): LayerSeries {
  if (!chosen.length || chosen.length === COMPONENTS.length) return L;
  const xi = cornerXi(arms);
  const n = L.layer_idx.length;
  const d: Record<string, number[]> = { ...L.d };
  CORNERS.forEach((c, i) => {
    const x = new Array<number>(n), y = new Array<number>(n);
    for (let k = 0; k < n; k++) {
      let sx = 0, sy = 0;
      for (const q of chosen) { const p = part(L, xi, q, i, k); sx += p[0]; sy += p[1]; }
      x[k] = sx; y[k] = sy;
    }
    d[`${c}_x`] = x; d[`${c}_y`] = y;
  });
  return { ...L, d };
}
