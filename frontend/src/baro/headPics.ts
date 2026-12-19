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

/** #7 설비 순위 머리: the variance shares (rc8 /compare `variance`) in one fixed order — outer to inner (설비 · 제품 모델 · 롤 · bar);
 *  keys the answer lacks or without a number are left out · the shares as given (never renormalised). */
export const VAR_ORDER = ['equipment', 'model', 'roll', 'bar'] as const;
export function varParts(v: Record<string, number | null> | null | undefined): { key: string; v: number }[] {
  if (!v) return [];
  const known = (VAR_ORDER as readonly string[]).filter((k) => v[k] != null && Number.isFinite(v[k] as number)).map((k) => ({ key: k, v: v[k] as number }));
  const rest = Object.keys(v).filter((k) => !(VAR_ORDER as readonly string[]).includes(k) && v[k] != null && Number.isFinite(v[k] as number)).map((k) => ({ key: k, v: v[k] as number }));
  return [...known, ...rest];
}

/** #7 the margin-use ranking's first k (the answer's order) as bars on [0, w] — one scale: the longest is the largest of the k. */
export function topBars<T extends { mean_pp: number }>(rank: T[] | null | undefined, k: number, w: number): (T & { w: number })[] {
  const top = (rank ?? []).filter((x) => Number.isFinite(x.mean_pp)).slice(0, k);
  const m = top.reduce((a, x) => Math.max(a, Math.abs(x.mean_pp)), 0);
  return top.map((x) => ({ ...x, w: m > 0 ? (Math.abs(x.mean_pp) / m) * w : 0 }));
}

/** rc10 #17 · 차례 37 (설비 × 요인 '선택 항목'): the factors told apart as cmp-factor rows on one axis centred on 0 — the half width
 *  holds every row's value and interval (ciHalf) · each row's ● (diff) and its ends (lo · hi) on [x0, x0 + w]. */
export function ciRows<T extends { diff: number; lo: number; hi: number }>(rows: T[], x0: number, w: number): { m: number; zero: number; rows: (T & { cx: number; x1: number; x2: number })[] } {
  const m = ciHalf(rows.flatMap((r) => [r.diff, r.lo, r.hi]));
  return { m, zero: ciX(0, m, x0, w), rows: rows.map((r) => ({ ...r, cx: ciX(r.diff, m, x0, w), x1: ciX(Math.min(r.lo, r.hi), m, x0, w), x2: ciX(Math.max(r.lo, r.hi), m, x0, w) })) };
}
