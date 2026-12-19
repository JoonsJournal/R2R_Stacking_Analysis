// rc10 #29 · 차례 20 (U-187): Bar 성분 '결과' — the trend table's rows as bars on one layer strip. Pure layout: the answer's own
// segments (k_start · k_end · class · margin_pp) — nothing reckoned.
import type { TrendSegment } from '../api';
export { layerX } from '../views/bar/storyStrip'; // (one rule for x of a layer — the Bar 지수 strip's #30)

/** The table's rows (rc8 TrendTable's: the trends, not the flat ones · layer order, then metric). */
export function trendRows<T extends Pick<TrendSegment, 'class' | 'k_start' | 'metric'>>(segs: T[] | null | undefined): T[] {
  return (segs ?? []).filter((s) => s.class !== 'flat').sort((a, b) => a.k_start - b.k_start || a.metric.localeCompare(b.metric));
}

/** A lane per metric in the rows' first order. */
export function trendLanes(rows: { metric: string }[]): string[] {
  const out: string[] = [];
  for (const r of rows) if (!out.includes(r.metric)) out.push(r.metric);
  return out;
}

/** A bar's height for its margin used (|margin_pp|) on one scale: the largest of the rows = hMax · none or 0 = hMin. */
export function marginH(mp: number | null | undefined, max: number, hMax: number, hMin = 3): number {
  if (mp == null || !Number.isFinite(mp) || !(max > 0)) return hMin;
  return hMin + (Math.min(1, Math.abs(mp) / max)) * (hMax - hMin);
}
