// rc10 #5 (U-187 · 원인 분석 '먼저 확인할 것'): each candidate's estimated probability as a bar with its range whisker and its
// evidence (✔ support · ✘ oppose) as dots — the evidence table's own numbers (no new reckoning).
export type CheckRow = { id: string; p: number; lo: number | null; hi: number | null; sup: number; opp: number };

/** x of a probability on a bar of width w (0 ~ 1 → 0 ~ w, clamped). */
export const px = (p: number, w: number) => Math.max(0, Math.min(w, p * w));

/** The rows from the candidates (range_p when given, else none). */
export function checkRows(cs: { id: string; p: number; range_p?: [number, number]; support: string[]; oppose: string[] }[]): CheckRow[] {
  return cs.map((c) => ({ id: c.id, p: c.p, lo: c.range_p?.[0] ?? null, hi: c.range_p?.[1] ?? null, sup: c.support.length, opp: c.oppose.length }));
}
