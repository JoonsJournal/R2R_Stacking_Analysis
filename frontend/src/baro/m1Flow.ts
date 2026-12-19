// rc10 판 8 §2-1 (U-187 · 걸음 0 §5): '함께 달라지는 것 — 롤의 흐름 두 선'. The M1 result's own per-bar indices (/assume/bars `twist`:
// [twist0, twist1, tilt0, tilt1] — the matrix's answer; no new calculation) laid along the span's rolls (x = the bar's place, the rolls
// one after another). The two indices are ordered by the size of their change inside the span (the middle of | |after| − |now| |);
// their way together = the sign of the middle of |after| − |now| each.

export type FlowKey = 'twist' | 'tilt';
export type FlowSeries = { key: FlowKey; now: (number | null)[]; after: (number | null)[]; size: number | null; dir: -1 | 0 | 1 };
export type Flow = { uids: string[]; starts: { roll: string; at: number }[]; series: FlowSeries[] };

const COL: Record<FlowKey, [number, number]> = { twist: [0, 1], tilt: [2, 3] };

export const middle = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = xs.slice().sort((a, b) => a - b), h = s.length >> 1;
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
};

/** The span's bars in the matrix's order (rolls by `rolls` · bars in the answer's order within a roll) and the two series. */
export function flowOf(bars: { uid: string; roll: string }[], raw: Record<string, (number | null)[]> | null | undefined, rolls: string[]): Flow | null {
  if (!raw) return null;
  const by = new Map<string, string[]>();
  for (const b of bars) { const r = String(b.roll); const l = by.get(r) ?? []; l.push(b.uid); by.set(r, l); }
  const order = rolls.filter((r) => by.has(r)).concat([...by.keys()].filter((r) => !rolls.includes(r)));
  const uids: string[] = [], starts: { roll: string; at: number }[] = [];
  for (const r of order) { starts.push({ roll: r, at: uids.length }); for (const u of by.get(r) ?? []) uids.push(u); }
  const series = (Object.keys(COL) as FlowKey[]).map((key): FlowSeries => {
    const [i0, i1] = COL[key];
    const now = uids.map((u) => raw[u]?.[i0] ?? null), after = uids.map((u) => raw[u]?.[i1] ?? null);
    const d: number[] = [];
    now.forEach((v, i) => { const w = after[i]; if (v != null && w != null) d.push(Math.abs(w) - Math.abs(v)); });
    const md = middle(d), size = middle(d.map(Math.abs));
    return { key, now, after, size, dir: md == null || md === 0 ? 0 : md < 0 ? -1 : 1 };
  }).filter((s) => s.now.some((v) => v != null) || s.after.some((v) => v != null));
  if (!series.length) return null;
  series.sort((a, b) => (b.size ?? -1) - (a.size ?? -1));
  return { uids, starts, series };
}

/** The two's way together: both down · both up · one down one up · only one moves · none. */
export function together(s: FlowSeries[]): 'down' | 'up' | 'apart' | 'one' | 'none' {
  const [a, b] = s;
  if (!a || !b) return a && a.dir ? 'one' : 'none';
  if (!a.dir && !b.dir) return 'none';
  if (!a.dir || !b.dir) return 'one';
  return a.dir === b.dir ? (a.dir < 0 ? 'down' : 'up') : 'apart';
}

/** The y range of one series (now and assumed together), padded 5 %. */
export function flowRange(s: FlowSeries): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const v of s.now.concat(s.after)) if (v != null && Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (!Number.isFinite(lo)) return [0, 1];
  const pad = Math.max(1e-6, (hi - lo) * 0.05);
  return [lo - pad, hi + pad];
}
