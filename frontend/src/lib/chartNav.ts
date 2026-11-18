// RC5 2.2 the range arithmetic of the chart controls (useChartNav): zoom about a point, pan, keep inside the whole
// range, a span from a drag. Units are the chart's main axis (③ columns · bars, ④ layers).
export type Range = [number, number];

/** Kept inside `full`, at least `minSpan` wide; null when it covers everything (= the whole range). */
export function clampRange(r: Range, full: Range, minSpan = 1): Range | null {
  const fw = full[1] - full[0];
  let a = Math.min(r[0], r[1]);
  const w = Math.max(minSpan, Math.abs(r[1] - r[0]));
  if (w >= fw) return null;
  if (a < full[0]) a = full[0];
  if (a + w > full[1]) a = full[1] - w;
  return [a, a + w];
}

/** Zoom by `factor` (< 1 = in) keeping `at` where it is. */
export function zoomAt(r: Range | null, full: Range, at: number, factor: number, minSpan = 1): Range | null {
  const [a, b] = r ?? full;
  const c = Math.max(a, Math.min(b, at));
  const w = (b - a) * factor;
  return clampRange([c - (c - a) * factor, c - (c - a) * factor + w], full, minSpan);
}

/** Move by `du` units (no move when the whole range is shown). */
export function panBy(r: Range | null, full: Range, du: number, minSpan = 1): Range | null {
  if (!r) return null;
  return clampRange([r[0] + du, r[1] + du], full, minSpan);
}

/** One wheel notch → a zoom factor (in for wheel up / pinch out). */
export const wheelFactor = (deltaY: number): number => (deltaY > 0 ? 1.25 : 0.8);

/** Shift+wheel → units to pan: a tenth of the shown span per notch. */
export function wheelPan(r: Range | null, full: Range, delta: number): number {
  const [a, b] = r ?? full;
  return Math.sign(delta) * Math.max(1, (b - a) * 0.1);
}
