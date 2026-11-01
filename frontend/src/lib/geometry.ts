// Virtual reconstruction (design v0.2 §4.3.3): corner = design lever arm p_i + exaggerated displacement d_i.
// Scene units: mm. x = MD, y = stacking height, z = −CD.
import type { LayerSeries, Nominal } from '../api';
import type { Pt } from './stats';


export const CORNERS = ['l1', 'l2', 'l3', 'l4'] as const; // engine displacement columns: TL, TR, BR, BL
/** Highlight colour of the selected layer k (3D ring and profile lines); distinct from data colours. */
export const K_COLOR = '#00A3FF';
export const CORNER_COLORS = ['#1F5FBF', '#C25E00', '#0F766E', '#6B3FA0'];
export const TRIS_PER_LAYER = 12;

export function leverArms(a: number, b: number): Pt[] {
  return [[-a, b], [a, b], [a, -b], [-a, -b]];
}

/** Design coordinates (µm) of the engine corners l1..l4 from the bar API (pattern_nominal mapping). */
export function cornerArms(nom: Nominal): Pt[] {
  return nom.corners?.length === 4 ? nom.corners.map((c) => c.xy_um as Pt) : leverArms(nom.a_um, nom.b_um);
}

/** "FP2 BL" label of engine corner i (never assume FP i+1 — the camera layout differs per format). */
export function cornerLabel(nom: Nominal, i: number): string {
  const c = nom.corners?.[i];
  return c ? `${c.channel} ${c.corner}` : `corner ${i + 1}`;
}

/** Design odd/even offset of a layer number (µm, true scale). */
export type ParityOffset = { even: number[]; odd: number[] };

/** Exaggerated corner positions in µm (plan view), per layer: [layer][corner] -> [x, y].
 *  With `parity`, the designed odd/even stagger is added at true scale ("실제 엇갈림 표시");
 *  only the deviations d (design offset already removed by the engine) are exaggerated ×X. */
export function planCorners(L: LayerSeries, arms: Pt[], X: number, parity?: ParityOffset | null): Pt[][] {
  const n = L.layer_idx.length;
  const out: Pt[][] = new Array(n);
  for (let k = 0; k < n; k++) {
    const o = parity ? (L.layer_idx[k] % 2 === 0 ? parity.even : parity.odd) : [0, 0];
    out[k] = arms.map(([px, py], i) => [px + o[0] + X * L.d[`${CORNERS[i]}_x`][k], py + o[1] + X * L.d[`${CORNERS[i]}_y`][k]] as Pt);
  }
  return out;
}

/** Display default bar height (µm) when the layer thickness is unknown: 3 × the design width, so the
 *  stack (not its width) limits the auto-fit in a tall 3D panel. */
export const DEFAULT_HEIGHT_PER_WIDTH = 3;

/** Z ×1 layer pitch in µm: the true layer thickness when pattern_nominal knows it, otherwise the
 *  display default (bar height = DEFAULT_HEIGHT_PER_WIDTH × design width 2a). */
export function basePitchUm(L: LayerSeries, nom: Nominal): number {
  const maxLayer = L.layer_idx[L.layer_idx.length - 1] || 1;
  return nom.layer_thickness_um ?? (DEFAULT_HEIGHT_PER_WIDTH * 2 * nom.a_um) / maxLayer;
}

/** Scene layer pitch (mm) for a Z exaggeration. */
export function layerPitchMm(L: LayerSeries, nom: Nominal, zScale: number): number {
  return (basePitchUm(L, nom) * zScale) / 1000;
}

/** Bottom of layer index k in scene mm. */
export function layerY(L: LayerSeries, k: number, pitch: number): number {
  return (L.layer_idx[k] - 1) * pitch;
}

/** Scene height (mm) of the full bar. */
export function stackHeight(L: LayerSeries, pitch: number): number {
  return (L.layer_idx[L.layer_idx.length - 1] || 1) * pitch;
}

/** Non-indexed slab geometry: 12 triangles (36 vertices) per layer. */
export function buildSlabPositions(L: LayerSeries, plan: Pt[][], h: number, out?: Float32Array): Float32Array {
  const n = plan.length;
  const pos = out && out.length === n * 108 ? out : new Float32Array(n * 108);
  let o = 0;
  const push = (x: number, y: number, z: number) => { pos[o++] = x; pos[o++] = y; pos[o++] = z; };
  for (let k = 0; k < n; k++) {
    const y0 = (L.layer_idx[k] - 1) * h;
    const y1 = y0 + h * 0.8;
    const c = plan[k].map(([x, y]) => [x / 1000, -y / 1000]); // mm, world x/z
    const v = (i: number, y: number) => push(c[i][0], y, c[i][1]);
    // top (y1) and bottom (y0)
    v(0, y1); v(3, y1); v(2, y1); v(0, y1); v(2, y1); v(1, y1);
    v(0, y0); v(1, y0); v(2, y0); v(0, y0); v(2, y0); v(3, y0);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      v(i, y0); v(j, y0); v(j, y1); v(i, y0); v(j, y1); v(i, y1);
    }
  }
  return pos;
}

/** Index of the layer number nearest to `num` (layer numbers may have gaps). */
export function indexOfLayer(L: LayerSeries, num: number): number {
  let best = 0;
  for (let i = 0; i < L.layer_idx.length; i++) if (Math.abs(L.layer_idx[i] - num) < Math.abs(L.layer_idx[best] - num)) best = i;
  return best;
}
