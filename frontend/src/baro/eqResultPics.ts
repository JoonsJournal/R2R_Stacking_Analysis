// rc10 차례 23 ~ (U-187 · the equipment windows' '결과' tabs): pure layout helpers for the small pictures that took the place of
// the result words — the answers' own numbers only (no new reckoning: the same counts and picks the words were made of).

/** #19 현상 지도 '결과': the cell states in the order the words said them. */
export const ST_ORDER = ['some', 'zero', 'short', 'pending', 'none'] as const;
export type PhRow = { ph: string; n: number; top: { eq: string; v: number } | null; st: number[] };
/** Per phenomenon (the map's column order): the equipment it came out in (state 'some') · the highest one (the first of the rows
 *  on a tie — as the words' stable sort) · that column's cells counted by state (ST_ORDER). */
export function phRows(rows: { id: string }[], cols: { id: string }[], cells: Record<string, { state: string; v?: number | null }>): PhRow[] {
  return cols.map((c) => {
    const st = ST_ORDER.map(() => 0);
    let n = 0, top: PhRow['top'] = null;
    for (const r of rows) {
      const x = cells[`${r.id}|${c.id}`];
      if (!x) continue;
      const i = (ST_ORDER as readonly string[]).indexOf(x.state);
      if (i >= 0) st[i] += 1;
      if (x.state !== 'some') continue;
      n += 1;
      const v = x.v ?? 0;
      if (!top || v > top.v) top = { eq: r.id, v };
    }
    return { ph: c.id, n, top, st };
  });
}
/** The map's own colour scale end (the body's legend: the largest cell value, never under 10 %). */
export function mapHi(cells: Record<string, { v?: number | null }>): number {
  let m = 0;
  for (const k of Object.keys(cells)) { const v = cells[k].v; if (v != null && v > m) m = v; }
  return Math.max(0.1, m);
}

/** #23 관리도(설비) '결과': a small control strip — x = the roll's place in the chart's order (even steps on [x0, x0 + w]) ·
 *  y = the value on [y0 + h, y0] over the points and the limits drawn (a 5 % margin; never a zero span). */
export function ctlScale(n: number, vals: (number | null | undefined)[], x0: number, w: number, y0: number, h: number): { x: (i: number) => number; y: (v: number) => number; lo: number; hi: number } {
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) if (v != null && Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  if (hi - lo <= 0) { lo -= 0.5; hi += 0.5; }
  const m = (hi - lo) * 0.05; lo -= m; hi += m;
  return { x: (i) => (n > 1 ? x0 + (i / (n - 1)) * w : x0 + w / 2), y: (v) => y0 + h - ((v - lo) / (hi - lo)) * h, lo, hi };
}
