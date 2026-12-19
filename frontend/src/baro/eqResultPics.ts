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

/** #15 손실 Pareto '결과': a small Pareto — a column per factor (the answer's order) on [x0, x0 + w], its height = share ÷ the largest
 *  share · the running share (cum) as a line on 0 ~ 100 % over the same height (its point at each column's middle) · the 80 % line. */
export function paretoGeo(f: { share: number; cum: number }[], x0: number, w: number, y0: number, h: number) {
  const n = f.length, bw = n ? w / n : w;
  let m = 0;
  for (const x of f) if (Number.isFinite(x.share) && x.share > m) m = x.share;
  const yc = (c: number) => y0 + h - (Math.max(0, Math.min(100, c)) / 100) * h;
  return {
    bw, y80: yc(80),
    bars: f.map((x, i) => { const bh = m > 0 ? (Math.max(0, x.share) / m) * h : 0; return { x: x0 + i * bw + bw * 0.15, w: Math.max(1, bw * 0.7), y: y0 + h - bh, h: bh }; }),
    cum: f.map((x, i) => ({ x: x0 + i * bw + bw / 2, y: yc(x.cum) })),
  };
}

/** #16 설비 × 요인 '결과': per factor the equipment told apart from the whole (the interval off 0 — `apart`) below · above
 *  (diff_pp < 0 · ≥ 0) — the words' own count. */
export function apartCounts<C extends { diff_pp: number }>(rows: string[], factors: { factor: string }[], cells: Record<string, C | undefined>, apart: (c: C) => boolean): { lo: number; hi: number }[] {
  return factors.map((f) => {
    let lo = 0, hi = 0;
    for (const e of rows) { const c = cells[`${e}|${f.factor}`]; if (c && apart(c)) { if (c.diff_pp < 0) lo += 1; else hi += 1; } }
    return { lo, hi };
  });
}
/** The split bars' half lengths on one scale — the longest half = the largest count of all the factors (never 0 wide when 0). */
export function splitHalves(ns: { lo: number; hi: number }[], half: number): { lo: number; hi: number }[] {
  let m = 0;
  for (const x of ns) m = Math.max(m, x.lo, x.hi);
  return ns.map((x) => ({ lo: m > 0 ? (x.lo / m) * half : 0, hi: m > 0 ? (x.hi / m) * half : 0 }));
}

/** #18 레벨 기여 '결과' · '선택 항목': an index's four shares (%, the answer's order) as one 100 % bar on [0, w] — each part's x and
 *  width · the largest part (the first on a tie — the words' own pick, `biggest`). */
export function levelSegs(vals: number[], w: number): { x: number; w: number; v: number; big: boolean }[] {
  let bi = 0;
  vals.forEach((v, i) => { if (v > vals[bi]) bi = i; });
  let x = 0;
  return vals.map((v, i) => { const sw = Math.max(0, (v / 100) * w), s = { x, w: sw, v, big: i === bi }; x += sw; return s; });
}

/** #20 현상 지도 B · 설비 × 모델 비교 '결과': the cells with a value on one dot strip [x0, x0 + w] — its ends = the lowest ~ the
 *  highest value (the words' own picks: the values sorted high → low (stable — the cells' order on a tie), the first = 높은 칸 ·
 *  the last = 낮은 칸) · one value only → the middle. */
export function gridStrip(vs: { k: string; v: number }[], x0: number, w: number): { hi: { k: string; v: number } | null; lo: { k: string; v: number } | null; x: (v: number) => number } {
  const s = [...vs].sort((a, b) => b.v - a.v);
  const hi = s[0] ?? null, lo = s[s.length - 1] ?? null;
  const span = hi && lo ? hi.v - lo.v : 0;
  return { hi, lo, x: (v) => (hi && lo && span > 0 ? x0 + ((v - lo.v) / span) * w : x0 + w / 2) };
}

/** #22 · #24 · #27 gauges: a / b on [0, 1] (0 when b is 0 — never NaN · never past full). */
export const gaugeFrac = (a: number, b: number): number => (b > 0 && Number.isFinite(a) ? Math.max(0, Math.min(1, a / b)) : 0);
/** #22 원인 흐름 '결과' (and the like): the n largest by `val` (the words' sort — large → small, stable on a tie) with their bar
 *  lengths on one scale (the largest = w). */
export function topBars<T>(xs: T[], val: (x: T) => number, n: number, w: number): { x: T; v: number; len: number }[] {
  const s = [...xs].sort((a, b) => val(b) - val(a)).slice(0, n);
  const m = s.length ? Math.max(0, val(s[0])) : 0;
  return s.map((x) => ({ x, v: val(x), len: m > 0 ? (Math.max(0, val(x)) / m) * w : 0 }));
}
/** N5 현상 지도 · 현상 지도 B '선택 항목': a picked row's (or column's) shares as small bars on the map's colour scale — length =
 *  v ÷ the scale end (the legend's — mapHi) · at least 1 px for a share above 0 · the scale's fraction for the colour. */
export function pickBar(v: number, hi: number, w: number): { len: number; f: number } {
  const f = hi > 0 && Number.isFinite(v) ? Math.max(0, Math.min(1, v / hi)) : 0;
  return { len: f > 0 ? Math.max(1, f * w) : 0, f };
}
