// rc10 #28 (U-187 · Bar 원인 '결과' 요인의 레벨): per factor the equipment × model's usual band (25 ~ 75 %) with this bar and this
// roll as dots on it — one axis for every factor (all are %p of margin), the table's own numbers (no new reckoning).
export type BandIn = { bar: number; roll: number | null; eqm: number | null; q25: number | null; q75: number | null };

/** One axis for all the factors: from the smallest to the largest value shown (0 always inside) — never empty. */
export function bandRange(fs: BandIn[]): [number, number] {
  let lo = 0, hi = 0;
  for (const f of fs) for (const v of [f.bar, f.roll, f.eqm, f.q25, f.q75]) if (v != null && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return hi > lo ? [lo, hi] : [lo, lo + 1];
}

/** x of a value on [x0, x0 + w] for the range (clamped). */
export function bandX(v: number, r: [number, number], x0: number, w: number): number {
  return x0 + Math.max(0, Math.min(1, (v - r[0]) / (r[1] - r[0]))) * w;
}
