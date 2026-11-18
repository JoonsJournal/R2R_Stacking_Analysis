// RC6 4.2 · 4.8 보이는 값: one place that says which layer values of a chart row are on the screen — the drawing, the
// moving-average line, the value fit, the mouse position's value and value copy all read it, no chart filters on its own.
// ① value kind, ② NG and ④ stitching are the server's (the answer holds only those layers); here ③ the parity and ⑤ the
// shown span. A thinned answer (one column = several layers) gives each column's odd and even min / max apart, so a
// parity never takes the other's values (4.8 서버).
import { fitDomain, minMax, type FitOpts } from './valueFit';

export type Parity = 'all' | 'odd' | 'even';
type Arr = (number | null)[] | undefined;
export interface RowData { v?: Arr; lo?: Arr; hi?: Arr; ma?: Arr; lo_odd?: Arr; hi_odd?: Arr; ma_odd?: Arr; lo_even?: Arr; hi_even?: Arr; ma_even?: Arr }

/** Number of columns of the row. */
export const rowLength = (r: RowData): number => (r.v ?? r.lo ?? []).length;
/** The row is thinned (one column = the min … max of several layers). */
export const thinned = (r: RowData): boolean => !r.v;

/** The shown values of column k for the parity: [low, high] (the same number when not thinned), null when none. */
export function columnValues(r: RowData, k: number, parity: Parity, odd: readonly boolean[]): [number, number] | null {
  if (r.v) {
    const v = r.v[k];
    if (v == null || !Number.isFinite(v)) return null;
    if (parity !== 'all' && (parity === 'odd') !== !!odd[k]) return null;
    return [v, v];
  }
  const lo = parity === 'odd' ? r.lo_odd : parity === 'even' ? r.lo_even : r.lo;
  const hi = parity === 'odd' ? r.hi_odd : parity === 'even' ? r.hi_even : r.hi;
  if (!lo || !hi) return null; // (an answer without the parity columns: nothing shown for that parity)
  const a = lo[k], b = hi[k];
  return a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) ? null : [a, b];
}

/** The moving average of one parity's line at column k (the server's, per parity; thinned: that parity's column mean). */
export function maValue(r: RowData, k: number, side: 'odd' | 'even', odd: readonly boolean[]): number | null {
  if (r.v) {
    if ((side === 'odd') !== !!odd[k]) return null;
    const m = r.ma?.[k];
    return m == null || !Number.isFinite(m) ? null : m;
  }
  const m = (side === 'odd' ? r.ma_odd : r.ma_even)?.[k];
  return m == null || !Number.isFinite(m) ? null : m;
}

export interface Visible { min: number; max: number; n: number; first: number | null; last: number | null }

/** The row's shown values in the shown span (inView(k) = column k is on the screen): their min · max, how many, the first
 *  and last column. trim = 1–99 % instead of min … max (the setting fit_trim). */
export function visibleValues(r: RowData, parity: Parity, odd: readonly boolean[], inView: (k: number) => boolean, trim = false): Visible {
  const n = rowLength(r);
  const vals: number[] = [];
  let first: number | null = null, last: number | null = null;
  for (let k = 0; k < n; k++) {
    if (!inView(k)) continue;
    const c = columnValues(r, k, parity, odd);
    if (!c) continue;
    if (first == null) first = k;
    last = k;
    vals.push(c[0]);
    if (c[1] !== c[0]) vals.push(c[1]);
  }
  if (!trim || vals.length < 20) {
    const m = minMax(vals);
    return { min: m.min, max: m.max, n: vals.length, first, last };
  }
  vals.sort((a, b) => a - b);
  return { min: vals[Math.floor(vals.length * 0.01)], max: vals[Math.ceil(vals.length * 0.99) - 1], n: vals.length, first, last };
}

/** The value axis of one row: 4.1 on its shown values; null when the span has no value (keep the axis as it is). */
export function fitRow(r: RowData, parity: Parity, odd: readonly boolean[], inView: (k: number) => boolean, opts: FitOpts & { trim?: boolean } = {}): { domain: [number, number]; vis: Visible } | null {
  const vis = visibleValues(r, parity, odd, inView, opts.trim);
  if (!vis.n) return null;
  const domain = fitDomain(vis.min, vis.max, opts);
  return domain ? { domain, vis } : null;
}
