// rc10 N3 (U-187 · 관계 보기 '선택 항목'): a view's ρ and its interval on one −1 ~ 1 axis — the answer's rho · lo · hi only
// (a 'part' view's interval is not drawn — the words never showed it either · no ρ → nothing drawn).
import { ciX } from './headPics';

export type RelBarIn = { state: string; rho: number | null; lo: number | null; hi: number | null };
export function relBar(v: RelBarIn, x0: number, w: number): { cx: number | null; x1: number | null; x2: number | null; zero: number } {
  const ok = (n: number | null): n is number => n != null && Number.isFinite(n);
  const ci = ok(v.lo) && ok(v.hi) && v.state !== 'part';
  return { cx: ok(v.rho) ? ciX(v.rho, 1, x0, w) : null, x1: ci ? ciX(v.lo as number, 1, x0, w) : null, x2: ci ? ciX(v.hi as number, 1, x0, w) : null, zero: ciX(0, 1, x0, w) };
}
