// rc10 #26 · 차례 22 (U-187): 롤 겹침 '결과' — the five farthest bars as bars · each group's repeat layers as ticks on its layer
// strip. Pure layout: the result's own numbers (deviations · repeatLayers) — nothing reckoned here.
export { layerX } from '../views/bar/storyStrip'; // (one rule for x of a layer — the Bar 지수 strip's #30)

/** The farthest k (largest first) as bars on [0, w] — one scale: the longest = the largest. */
export function farBars<T extends { dev: number }>(devs: T[], k: number, w: number): (T & { w: number })[] {
  const top = [...devs].filter((d) => Number.isFinite(d.dev)).sort((a, b) => b.dev - a.dev).slice(0, k);
  const m = top.length ? top[0].dev : 0;
  return top.map((d) => ({ ...d, w: m > 0 ? (d.dev / m) * w : 0 }));
}

/** A group's layer count over the rows (the strip's end — 1 ~ n). */
export function groupLayerN(rows: { groups: { key: string; bars: { v: unknown[] }[] }[] }[], group: string): number {
  let n = 0;
  for (const r of rows) { const g = r.groups.find((x) => x.key === group); if (g) for (const b of g.bars) n = Math.max(n, b.v.length); }
  return n;
}
