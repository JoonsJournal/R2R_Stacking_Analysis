// The sync group's zoom as a window of another kind reads it. The FP run chart keeps it with what it is for (its kind's
// `keep` · `keepKeys: ['zoom']` — `{ v, for: 'dataset|eq|product|roll…' }`), the others write it as it is ([a, b]). A
// kept one is the reader's when it is for the same rolls (in any order); for other rolls it is not theirs — the whole
// axis. Anything else is no zoom. (Before: 품질 사슬 · 롤 경향 read the kept object as [a, b] — `.join` threw and the page
// went blank as soon as an FP run chart in their group zoomed.)
export type Zoom = [number, number];

const isZoom = (v: unknown): v is Zoom => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x));

/** The reader's rolls as the FP run chart's keep names them (its order does not matter). */
export const zoomFor = (dataset: string | null | undefined, eq: string, product: string | null | undefined, rolls: string[]): string =>
  [dataset ?? '', eq, product ?? '', ...rolls].join('|');

const sameRolls = (a: string, b: string): boolean => {
  const [da, ea, pa, ...ra] = a.split('|'), [db, eb, pb, ...rb] = b.split('|');
  return da === db && ea === eb && pa === pb && ra.length === rb.length && [...ra].sort().join('|') === [...rb].sort().join('|');
};

/** The group's `zoom` value as a zoom for the reader whose rolls are `forKey` (`zoomFor`) — null: the whole axis. */
export function groupZoom(v: unknown, forKey: string): Zoom | null {
  if (isZoom(v)) return v;
  if (v && typeof v === 'object' && 'v' in v && 'for' in v) {
    const k = v as { v: unknown; for: unknown };
    return isZoom(k.v) && typeof k.for === 'string' && sameRolls(k.for, forKey) ? k.v : null;
  }
  return null;
}
