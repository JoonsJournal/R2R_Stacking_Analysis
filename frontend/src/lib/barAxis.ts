// RC5 4 the common bar axis of ③'s analysis tabs (FP 연속 차트 · 층 히트맵 · 품질 사슬 · Datum 추세): one place decides
// the left name column, the right margin and where each bar sits, so a bar is at the same x on every tab. The bars are
// the chosen rolls' bars in stacking order (rolls by their start, bars by theirs); a bar's width follows its layer
// count or is the same for every bar ([층 수에 비례 | 같은 폭], shared by the tabs). Positions are in axis units u:
// bar i spans [i, i + 1); a zoom is a u range, shared by the tabs too.
export const AXIS_L = 96; // the name column (px) — every tab
export const AXIS_R = 8; // the right margin (px)
export type BarWidthMode = 'layers' | 'equal';

export interface AxisBar { uid: string; label: string; roll_id: string; n_layers: number; start: string | null; ng: boolean; restart: boolean }

export interface BarAxis {
  bars: AxisBar[];
  index: Map<string, number>;
  /** u → x inside the plot (0 … plotW) */
  x: (u: number) => number;
  /** x inside the plot → u */
  u: (x: number) => number;
  /** a bar's [x0, x1) inside the plot, null when not on the axis */
  slot: (uid: string) => [number, number] | null;
  plotW: number;
  range: [number, number]; // the u range shown
}

/** The chosen rolls' bars in stacking order: rolls by their first bar's start, bars by start (then number). A bar
 *  restarted in segments ("…|S1", "…|S2") is one bar on the axis — its valid segment (the matrix and the FP run show
 *  that one; an NG segment "Bar3-NG1" is not a bar of its own). */
export function axisBars(all: AxisBar[], rolls: string[]): AxisBar[] {
  const want = new Set(rolls);
  const one = new Map<string, AxisBar>();
  all.filter((b) => want.has(b.roll_id)).forEach((b) => {
    const k = b.uid.replace(/\|S\d+$/, ''), cur = one.get(k);
    if (!cur || (cur.ng && !b.ng)) one.set(k, b);
  });
  const bars = [...one.values()];
  const first = new Map<string, string>();
  bars.forEach((b) => { const s = b.start ?? ''; const f = first.get(b.roll_id); if (f == null || s < f) first.set(b.roll_id, s); });
  return bars.slice().sort((a, b) => (first.get(a.roll_id)! < first.get(b.roll_id)! ? -1 : first.get(a.roll_id)! > first.get(b.roll_id)! ? 1
    : a.roll_id < b.roll_id ? -1 : a.roll_id > b.roll_id ? 1 : (a.start ?? '') < (b.start ?? '') ? -1 : (a.start ?? '') > (b.start ?? '') ? 1 : 0));
}

/** The axis for a plot `plotW` px wide showing `range` (u; null = all bars). */
export function makeAxis(bars: AxisBar[], mode: BarWidthMode, plotW: number, range: [number, number] | null): BarAxis {
  const n = bars.length;
  const w = bars.map((b) => (mode === 'layers' ? Math.max(1, b.n_layers) : 1));
  const cum = [0];
  w.forEach((x) => cum.push(cum[cum.length - 1] + x));
  const total = cum[n] || 1;
  const toW = (u: number) => { // u → weight units (piecewise: bar i spans its weight)
    if (u <= 0) return u * (w[0] ?? 1);
    if (u >= n) return total + (u - n) * (w[n - 1] ?? 1);
    const i = Math.floor(u);
    return cum[i] + (u - i) * w[i];
  };
  const fromW = (v: number) => {
    if (v <= 0) return v / (w[0] ?? 1);
    if (v >= total) return n + (v - total) / (w[n - 1] ?? 1);
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= v) lo = m; else hi = m - 1; }
    return lo + (v - cum[lo]) / w[lo];
  };
  const r: [number, number] = range ?? [0, Math.max(1, n)];
  const a = toW(r[0]), b = toW(r[1]);
  const k = plotW / Math.max(1e-9, b - a);
  const x = (u: number) => (toW(u) - a) * k;
  const index = new Map(bars.map((bb, i) => [bb.uid, i]));
  return {
    bars, index, plotW, range: r, x,
    u: (px: number) => fromW(a + px / k),
    slot: (uid) => { const i = index.get(uid); return i == null ? null : [x(i), x(i + 1)]; },
  };
}
