// Shared colour range of the ② layer heatmap: one Scale for every selected roll (never per roll).
import type { Scale } from './matrixColor';

/** Quantiles of all finite values of several grids pooled together (|x| when abs). */
export function pooledQuantiles(vals: Float32Array[], q: number[], abs = false): number[] {
  const all: number[] = [];
  vals.forEach((a) => a.forEach((x) => { if (Number.isFinite(x)) all.push(abs ? Math.abs(x) : x); }));
  if (!all.length) return q.map(() => 0);
  all.sort((a, b) => a - b);
  return q.map((p) => all[Math.min(all.length - 1, Math.floor(p * all.length))]);
}

/**
 * Scale for the selected rolls' grids: fixed = ±max (diverging) or 0…max (sequential), independent of
 * the selection; auto = p2–p98 of all selected rolls pooled (0-centred when diverging). A difference
 * view uses p98 of |Δ| (auto) or ±max (fixed).
 */
export function layerScale(grids: Float32Array[], kind: 'diverging' | 'sequential', mode: 'auto' | 'fixed', fixedMax: number,
  diff: Float32Array | null = null): Scale {
  if (diff) {
    const m = mode === 'fixed' ? fixedMax : pooledQuantiles([diff], [0.98], true)[0] || 1;
    return { kind: 'diverging', lo: -m, hi: m, invert: false };
  }
  if (mode === 'fixed') {
    return kind === 'diverging' ? { kind, lo: -fixedMax, hi: fixedMax, invert: false } : { kind, lo: 0, hi: fixedMax, invert: false };
  }
  const [p2, p98] = pooledQuantiles(grids, [0.02, 0.98]);
  if (kind === 'diverging') {
    const m = Math.max(Math.abs(p2), Math.abs(p98)) || 1;
    return { kind, lo: -m, hi: m, invert: false };
  }
  return { kind, lo: 0, hi: p98 || 1, invert: false };
}
