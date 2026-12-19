// rc10 #27 (차례 32 · U-187): 성분 비교 '결과' — the numbers each group's line was made of, for its small pictures (the same
// reckoning as the words: nothing new). (K-1: no spread call — reduce over the values.)
type Num = number | null;

/** The groups' middle — the words' own (the sorted finite values, index ⌊n / 2⌋ · NaN when none). */
export const median = (a: Num[]): number => { const v = a.filter((x): x is number => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : NaN; };
/** '반복의 크기' — the repeat curves' span (the largest − the smallest finite value of every signal · NaN when none). */
export function repSize(R: Num[][]): number {
  let lo = Infinity, hi = -Infinity;
  for (const row of R) for (const x of row) if (x != null && Number.isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; }
  return hi >= lo ? hi - lo : NaN;
}
/** Bar lengths on one scale — the largest finite value = w (a missing value · a scale of 0 → 0). */
export function scaleLens(vals: number[], w: number): number[] {
  let m = 0;
  for (const v of vals) if (Number.isFinite(v) && v > m) m = v;
  return vals.map((v) => (m > 0 && Number.isFinite(v) && v > 0 ? (v / m) * w : 0));
}
