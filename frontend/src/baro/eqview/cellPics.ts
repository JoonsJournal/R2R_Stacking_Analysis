// rc10 N4 (U-187 · 현상 지도 · 현상 지도 B 고른 칸 카드): the cell's value as one gauge (fill = v · whisker = lo ~ hi on the
// same 0 ~ 100 % track) and its rolls as a strip of marks (filled = came out · ring = not · grey = not read yet · dash = not
// seen). Nothing reckoned: v · lo · hi are the map's own cell · the rolls' read / seen / hit are the answer's.
const f01 = (v: number | null | undefined) => (v != null && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null);

export function cellGauge(c: { v?: number | null; lo?: number | null; hi?: number | null } | null | undefined, w: number): { fill: number; x1: number | null; x2: number | null } {
  const v = f01(c?.v), lo = f01(c?.lo), hi = f01(c?.hi);
  return { fill: (v ?? 0) * w, x1: lo != null && hi != null ? lo * w : null, x2: lo != null && hi != null ? hi * w : null };
}

export type RollMark = 'hit' | 'none' | 'unseen' | 'pending';
export const rollMark = (r: { read: boolean; seen: boolean; hit: boolean }): RollMark => (!r.read ? 'pending' : !r.seen ? 'unseen' : r.hit ? 'hit' : 'none');
