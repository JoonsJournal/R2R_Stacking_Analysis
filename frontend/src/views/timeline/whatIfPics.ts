// rc10 N2 (U-187 · 설비 요약 진단 '설비 만약 분석'): the answer's now → each group removed as dumbbells on one axis, and the top
// factors' gain_pp as bars on one scale (the largest gain). Nothing reckoned: now · share · gain_pp are the answer's.
export const WI_TOPS = [0.1, 0.2, 0.5, 1] as const;

/** The axis end — the first of 10 · 20 · 50 · 100 % that holds every value (a picture choice, not a number of the answer). */
export function wiTop(vals: (number | null | undefined)[]): number {
  const m = Math.max(0, ...vals.filter((v): v is number => v != null && Number.isFinite(v)));
  return WI_TOPS.find((t) => m <= t + 1e-12) ?? 1;
}
/** x on [x0, x0 + w] for a share on 0 ~ top (clamped). */
export const wiX = (v: number, top: number, x0: number, w: number): number => x0 + Math.max(0, Math.min(1, v / top)) * w;

/** Gain bars — length = max(0, gain) ÷ the largest gain × w (all 0 → no length) · the order kept. */
export function gainBars<T extends { gain_pp: number }>(fs: T[] | null | undefined, w: number): (T & { len: number })[] {
  const xs = fs ?? [], top = Math.max(0, ...xs.map((f) => (Number.isFinite(f.gain_pp) ? f.gain_pp : 0)));
  return xs.map((f) => ({ ...f, len: top > 0 && Number.isFinite(f.gain_pp) ? (Math.max(0, f.gain_pp) / top) * w : 0 }));
}
