// ④ layer detail: the margin box of each camera (D2 2.4). Centre = the camera's Datum point, half
// widths = the bar row's design margins L_MARGIN / W_MARGIN (µm) laid on the axes of the stacking:
//   Y stacking: L ↔ y, W ↔ x      X stacking: L ↔ x, W ↔ y      no stacking information: the automatic
//   decision of 2.2 (the variant whose rates are closer to the DB's)
// The arrow d ends inside the box while the rate is ≥ 0 %; on an edge it is 0 %. The box and the arrow
// share one exaggeration, chosen so that the biggest box (or arrow) fills a fixed share of the drawing.
import { type Grade, gradeOfPct } from './grade';

/** [half width along x, along y] (µm), or null without L / W or an axis assignment. */
export function boxHalf(variant: 'X' | 'Y' | null | undefined, L: number | null | undefined, W: number | null | undefined): [number, number] | null {
  if (L == null || W == null || !(L > 0) || !(W > 0)) return null;
  if (variant === 'Y') return [W, L];
  if (variant === 'X') return [L, W];
  return null;
}

/** The point's smaller rate and its grade colour class against the bar's A / B / C limits. */
export function pointGrade(lPct: number | null | undefined, wPct: number | null | undefined,
  a: number | null | undefined, b: number | null | undefined, c: number | null | undefined): { min: number | null; grade: Grade | null } {
  const vs = [lPct, wPct].filter((v): v is number => v != null && Number.isFinite(v));
  const min = vs.length ? Math.min(...vs) : null;
  return { min, grade: gradeOfPct(min, a, b, c) };
}

/** Rate (%) of a displacement against a half width: 100 (h − |d|) / h — the arrow on the edge = 0 %. */
export function ratePct(d: number, half: number): number {
  return (100 * (half - Math.abs(d))) / half;
}

/** True when the arrow end lies outside the box (some rate < 0). */
export function outside(d: [number, number], half: [number, number]): boolean {
  return Math.abs(d[0]) > half[0] || Math.abs(d[1]) > half[1];
}

/** px per µm of boxes and arrows: the biggest of (box half widths, |d|) = `fill` px; `times` = that
 *  scale over the design drawing's (S px = a µm), shown as "×n". */
export function boxScale(maxHalf: number, maxD: number, S: number, aUm: number, fill: number): { pxPerUm: number; times: number } {
  const big = Math.max(maxHalf, maxD, 1e-9);
  const pxPerUm = fill / big;
  const t = pxPerUm / (S / aUm);
  const p = 10 ** Math.floor(Math.log10(t));
  return { pxPerUm, times: Math.round(t / p * 10) / 10 * p }; // 2 significant digits
}
