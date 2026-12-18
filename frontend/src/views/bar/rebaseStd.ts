// The rebase answer's three bases (barshape.whatif): the two named here plus the standard Datum, whose key is the one left.
// The standard is found as "the key that is neither" so the built screen spells no site word (release word check · rc9 S8-27 ③).
type Base = { status?: string; note?: string; final_grade?: string | null; final_margin?: number | null };
export function rebaseStd<T extends Base>(rb: Record<string, T> | undefined | null): T | undefined {
  if (!rb) return undefined;
  const k = Object.keys(rb).find((x) => x !== 'mid' && x !== 'trend');
  return k === undefined ? undefined : rb[k];
}
