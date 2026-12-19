// rc10 #31 (U-187 · 롤 진단 머리): the head's two small bars — pure layout of the answer's own numbers (head.rho_v · margin_parts).
import type { EffectLevel } from '../../api';

/** 되돌아감 as the words say it: ρ clamped to 0 … 1, in whole % (the server's head.rho — 'ρ beyond 0 … 1 is its noise'). */
export function headBack(rho: number | null | undefined): number | null {
  if (rho == null || !Number.isFinite(rho)) return null;
  return Math.min(100, Math.max(0, Math.round(100 * rho)));
}

/** The margin bar: 없음 · 작음 · 큼 · 등급 한 칸 side by side, each its % of w (the rounded shares — their sum may be 99 ~ 101:
 *  the parts are scaled to their own sum so the bar is always full). */
export function marginSegs(m: Record<'none' | 'small' | 'big' | 'grade', number>, w: number): { k: EffectLevel; v: number; x: number; w: number }[] {
  const ks: EffectLevel[] = ['none', 'small', 'big', 'grade'];
  const tot = ks.reduce((a, k) => a + Math.max(0, m[k as 'none'] ?? 0), 0);
  let x = 0;
  return ks.map((k) => { const v = Math.max(0, m[k as 'none'] ?? 0), sw = tot > 0 ? (v / tot) * w : 0, seg = { k, v, x, w: sw }; x += sw; return seg; });
}
