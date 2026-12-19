// rc10 #25 · 차례 21 (U-187): 롤 비교 '결과' — per group its rolls' means on one axis with the middle of them. Pure: the same
// reckoning the result's words did (rc5 #4: a roll's mean of its points · the middle = the sorted means' [n / 2] · the spread =
// highest − lowest) — moved here, nothing new.
export type CmpGroup = { group: string; means: { roll: string; m: number }[]; mid: number; spread: number };

export function cmpGroups(series: { group: string; roll: string; ys: number[] }[]): CmpGroup[] {
  const by = new Map<string, { roll: string; m: number }[]>();
  for (const s of series) {
    const m = s.ys.length ? s.ys.reduce((a, b) => a + b, 0) / s.ys.length : NaN;
    const l = by.get(s.group) ?? []; l.push({ roll: s.roll, m }); by.set(s.group, l);
  }
  const out: CmpGroup[] = [];
  for (const [group, means] of by) {
    const sorted = means.map((x) => x.m).sort((a, b) => a - b);
    out.push({ group, means, mid: sorted[Math.floor(sorted.length / 2)], spread: sorted[sorted.length - 1] - sorted[0] });
  }
  return out;
}

/** The one axis for every group: the finite means' lowest ~ highest, padded 5 % (one value → ± 1). */
export function cmpAxis(gs: CmpGroup[]): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const g of gs) for (const x of g.means) if (Number.isFinite(x.m)) { lo = Math.min(lo, x.m); hi = Math.max(hi, x.m); }
  if (!Number.isFinite(lo)) return [0, 1];
  if (hi === lo) return [lo - 1, hi + 1];
  const pad = (hi - lo) * 0.05;
  return [lo - pad, hi + pad];
}
