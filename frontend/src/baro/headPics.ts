// rc10 차례 13 ~ 17 (U-187 · the results' heads): pure layout helpers for the small pictures that now stand next to the heads'
// words — the answers' own numbers only (no new reckoning).

/** #8 설비 요약 '결과': the half width of an axis centred on 0 that holds the effect and both CI ends (never 0). */
export function ciHalf(vals: (number | null | undefined)[]): number {
  let m = 0;
  for (const v of vals) if (v != null && Number.isFinite(v)) m = Math.max(m, Math.abs(v));
  return m > 0 ? m * 1.08 : 1;
}

/** x of a value on [x0, x0 + w] for the axis −m ~ +m (clamped). */
export function ciX(v: number, m: number, x0: number, w: number): number {
  return x0 + Math.max(0, Math.min(1, (v + m) / (2 * m))) * w;
}

/** #4 · #21 the stacked state bar: each count's part on [0, w] in order (the parts add up to w — the last one takes the rest). */
export function bandSegs(ns: number[], w: number): { x: number; w: number }[] {
  const total = ns.reduce((a, n) => a + Math.max(0, n), 0);
  let x = 0;
  return ns.map((n, i) => {
    if (total <= 0 || n <= 0) return { x, w: 0 };
    const last = ns.slice(i + 1).every((m) => m <= 0), sw = last ? w - x : (Math.max(0, n) / total) * w, seg = { x, w: sw };
    x += sw;
    return seg;
  });
}
