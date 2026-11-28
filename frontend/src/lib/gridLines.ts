// U-141 ② (review S6-12a) — the FP run chart's value-axis grid.
/** U-141 ②: the grid's values on [lo, hi] — `grid` µm, or 자동 (1 · 2 · 5 × 10ⁿ giving 4 ~ 6 lines), or none. */
export function gridLines(lo: number, hi: number, grid: number | 'auto' | null): { step: number; vals: number[] } {
  if (grid == null || !(hi > lo)) return { step: 0, vals: [] };
  let st = typeof grid === 'number' && grid > 0 ? grid : 0;
  if (!st) { const raw = (hi - lo) / 5, p = 10 ** Math.floor(Math.log10(raw)); st = [1, 2, 5, 10].map((m) => m * p).find((x) => (hi - lo) / x <= 6) ?? 10 * p; }
  const vals: number[] = [];
  for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9 && vals.length < 200; v += st) vals.push(Math.round(v / st) * st);
  return { step: st, vals };
}
