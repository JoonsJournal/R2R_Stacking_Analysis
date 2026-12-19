// rc10 #30 (U-187 · Bar 지수 '결과' 결론): the story's segments · events · decisive layers on one layer strip — pure layout
// (the answer's own layers; nothing reckoned).

/** The lanes of the strip: one per metric of the segments shown, in their first order (never empty — one lane). */
export function storyLanes(segs: { metric: string }[]): string[] {
  const out: string[] = [];
  for (const s of segs) if (!out.includes(s.metric)) out.push(s.metric);
  return out.length ? out : [''];
}

/** x of a layer on [x0, x0 + w] for the bar's layers lo ~ hi (clamped · one layer = the middle). */
export function layerX(layer: number, lo: number, hi: number, x0: number, w: number): number {
  if (!(hi > lo)) return x0 + w / 2;
  return x0 + Math.max(0, Math.min(1, (layer - lo) / (hi - lo))) * w;
}
