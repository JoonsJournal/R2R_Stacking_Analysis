// Virtual reconstruction (design v0.2 §4.3.3): corner = design lever arm p_i + exaggerated displacement d_i.
// Scene units: mm. x = MD, y = stacking height, z = −CD.
import type { LayerSeries, Nominal } from '../api';
import { isOdd } from './parity';
import type { Pt } from './stats';


export const CORNERS = ['l1', 'l2', 'l3', 'l4'] as const; // engine displacement columns: TL, TR, BR, BL
/** Highlight colour of the selected layer k (3D ring and profile lines); distinct from data colours. */
export const K_COLOR = '#00A3FF';
export { CORNER_COLORS } from './palette';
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

/** Odd/even offset of a layer number (µm, true scale): one [x, y] for every corner (the design
 *  stagger) or one per corner TL, TR, BR, BL (the Datum of each camera: stagger + camera offset). */
export type ParityOffset = { even: number[] | Pt[]; odd: number[] | Pt[] };

/** Offset of corner i on an odd / even layer. */
export function offsetAt(parity: ParityOffset | null | undefined, odd: boolean, i: number): number[] {
  if (!parity) return [0, 0];
  const o = odd ? parity.odd : parity.even;
  return Array.isArray(o[0]) ? (o as Pt[])[i] : (o as number[]);
}

/** Exaggerated corner positions in µm (plan view), per layer: [layer][corner] -> [x, y].
 *  With `parity`, the odd/even offset is added at true scale (④ 실제 좌표: each corner's Datum);
 *  only the deviations d are exaggerated ×X. */
export function planCorners(L: LayerSeries, arms: Pt[], X: number, parity?: ParityOffset | null): Pt[][] {
  const n = L.layer_idx.length;
  const out: Pt[][] = new Array(n);
  for (let k = 0; k < n; k++) {
    out[k] = arms.map(([px, py], i) => {
      const o = offsetAt(parity, isOdd(L, k), i);
      return [px + o[0] + X * L.d[`${CORNERS[i]}_x`][k], py + o[1] + X * L.d[`${CORNERS[i]}_y`][k]] as Pt;
    });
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

// ---------------------------------------------------------------- views and fits (pure, unit-tested)

export type ViewName = 'front' | 'side' | 'top' | 'iso';
/** Direction from the target to the camera per preset (scene: x = MD, y = height, z = −CD). */
export const VIEW_DIRS: Record<ViewName, [number, number, number]> = {
  front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, 0.0001], iso: [30, 24, 34],
};
type V3 = [number, number, number];
const norm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A preset, or the camera direction itself (target → camera, e.g. lib/viewAngle dirFor with the azimuth step). */
export type ViewDir = ViewName | V3;

/** Screen right / up unit vectors of an orthographic camera looking along −dir (three.js lookAt); looking straight
 *  down, the screen up is the far side turned with the azimuth (Bar3D). */
export function viewBasis(view: ViewDir): { right: V3; up: V3 } {
  const z = norm(typeof view === 'string' ? VIEW_DIRS[view] : view);
  const a = Math.atan2(z[0], z[2]);
  const worldUp: V3 = Math.abs(z[1]) > 0.99 ? [-Math.sin(a), 0, -Math.cos(a)] : [0, 1, 0];
  const right = norm(cross(worldUp, z));
  return { right, up: cross(z, right) };
}

/** Scene points (mm) of a bar at exaggeration X: every layer's four corners at slab bottom and top
 *  (design arms + optional true-scale parity offset + X·d) and the design frame at 0 and full height. */
export function stackPoints(L: LayerSeries, arms: Pt[], X: number, pitch: number, parity?: ParityOffset | null, maxLayers = 600): V3[] {
  const n = L.layer_idx.length;
  const stride = Math.max(1, Math.ceil(n / maxLayers));
  const out: V3[] = [];
  const H = stackHeight(L, pitch);
  for (const [x, y] of arms) { out.push([x / 1000, 0, -y / 1000], [x / 1000, H, -y / 1000]); }
  for (let k = 0; k < n; k += stride) {
    const y0 = (L.layer_idx[k] - 1) * pitch;
    for (let i = 0; i < 4; i++) {
      const o = offsetAt(parity, isOdd(L, k), i);
      const px = (arms[i][0] + o[0] + X * L.d[`${CORNERS[i]}_x`][k]) / 1000;
      const pz = -(arms[i][1] + o[1] + X * L.d[`${CORNERS[i]}_y`][k]) / 1000;
      out.push([px, y0, pz], [px, y0 + pitch * 0.8, pz]);
    }
  }
  return out;
}

/** Projected width / height (scene mm) of points seen from a preset view. */
export function projectedExtent(points: V3[], view: ViewDir): { w: number; h: number } {
  const { right, up } = viewBasis(view);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of points) {
    const x = p[0] * right[0] + p[1] * right[1] + p[2] * right[2];
    const y = p[0] * up[0] + p[1] * up[1] + p[2] * up[2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { w: x1 - x0, h: y1 - y0 };
}

export interface FitPanel { W: number; H: number; padTop: number; padBottom: number; margin: number }

/** True when, at exaggeration X, the auto-fit is limited by height (the stack still fills the panel). */
export function heightLimited(L: LayerSeries, arms: Pt[], X: number, pitch: number, parity: ParityOffset | null, view: ViewDir, p: FitPanel): boolean {
  const { w, h } = projectedExtent(stackPoints(L, arms, X, pitch, parity), view);
  return p.W / (w * (1 + 2 * p.margin)) >= Math.max(10, p.H - p.padTop - p.padBottom) / h;
}

/** Largest X in [1, 500] that keeps the fit height-limited (unrounded); null when the bar has no deviation. */
export function solveExaggeration(L: LayerSeries, arms: Pt[], pitch: number, parity: ParityOffset | null, view: ViewDir, p: FitPanel): number | null {
  let dmax = 0;
  for (const c of CORNERS) for (const ax of ['x', 'y']) for (const v of L.d[`${c}_${ax}`]) dmax = Math.max(dmax, Math.abs(v));
  if (!(dmax > 0)) return null;
  const ok = (X: number) => heightLimited(L, arms, X, pitch, parity, view, p);
  if (!ok(1)) return 1;
  if (ok(500)) return 500;
  let lo = 1, hi = 500;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
  return lo;
}

/** [XY 맞춤]: solveExaggeration rounded down to two significant digits; 200 when there is no deviation. */
export function fitExaggeration(L: LayerSeries, arms: Pt[], pitch: number, parity: ParityOffset | null, view: ViewDir, p: FitPanel): number {
  const x = solveExaggeration(L, arms, pitch, parity, view, p);
  if (x == null) return 200;
  const e = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.max(1, Math.min(500, Math.floor(x / e) * e));
}
