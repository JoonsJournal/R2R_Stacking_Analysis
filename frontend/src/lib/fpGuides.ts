// U-183 B (검토 S7-94a · W-3 · W-4 — 새 셈 없음): the FP continuous chart's two guides for one camera's row, from the values
// already drawn (the moving average of each parity — the server's, per bar):
//   ① '다른 셋의 가운데 값' — the normal: each camera is in its own frame (its image centre), so the others are read as
//      displacements from their own bar datum and laid on this camera's datum: med = d_this + median_c(ma_c − d_c);
//   ② '뒤집어 보기' — this camera's line with only its sign changed about its own datum: flip = 2·d_this − ma_this.
// And this bar range's relation to the other three (the correlation of the displacements, over the columns both have) —
// before → after the flip (the flipped one is the same number with the other sign). Shown only — data and verdicts unchanged.
import { maValue, type RowData } from './visibleValues';

export type GuideRow = RowData & { cam: string; axis: string; datum: { bar: number; odd: number | null; even: number | null }[] };
export type Guides = { med: Record<'odd' | 'even', (number | null)[]>; flip: Record<'odd' | 'even', (number | null)[]>; r: number | null; n: number; r2?: number | null };

const SIDES = ['odd', 'even'] as const;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** The datum of a bar and parity (none: 0 — the displacement read as is). */
function datumAt(row: GuideRow, bar: number, side: 'odd' | 'even'): number {
  const d = row.datum.find((x) => x.bar === bar);
  return (side === 'odd' ? d?.odd : d?.even) ?? 0;
}

/** Pearson's r of two equal-length lists (null: under 3 pairs or no spread). */
export function corr(a: number[], b: number[]): number | null {
  const n = a.length;
  if (n < 3) return null;
  const ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null;
}

/** The guides of `me` against the other cameras' rows of the same axis (`others` — the mode rows and its own left out by the caller). */
/** U-196: the value a turned camera's row shows once turned back — about each row's own datum (what the camera read ← what is
 *  there: 90° reads (ry, −rx) → X row gets −Y · Y row gets X; 270° X row gets Y · Y row gets −X; 180° both negated; 'x' · 'y'
 *  one axis negated). null: this row does not change under the turn. */
export function turnedSource(turn: string, axis: string): { from: 'own' | 'partner'; sign: 1 | -1 } | null {
  const x = axis === 'x';
  if (turn === 'r180') return { from: 'own', sign: -1 };
  if (turn === 'r90') return x ? { from: 'partner', sign: -1 } : { from: 'partner', sign: 1 };
  if (turn === 'r270') return x ? { from: 'partner', sign: 1 } : { from: 'partner', sign: -1 };
  if (turn === 'x' || turn === 'y') return turn === axis ? { from: 'own', sign: -1 } : null;
  return null;
}

export function fpGuides(me: GuideRow, others: GuideRow[], bars: readonly number[], odd: readonly boolean[], turn = 'off', partner: GuideRow | null = null): Guides {
  const n = bars.length;
  const out: Guides = { med: { odd: Array(n).fill(null), even: Array(n).fill(null) }, flip: { odd: Array(n).fill(null), even: Array(n).fill(null) }, r: null, n: 0 };
  const a: number[] = [], b: number[] = [], ta: number[] = [], tb: number[] = [];
  for (const side of SIDES) for (let k = 0; k < n; k++) {
    const bar = bars[k], v = maValue(me, k, side, odd), d0 = datumAt(me, bar, side);
    const how = turn === 'off' ? null : turnedSource(turn, me.axis);
    const src = how?.from === 'partner' ? (partner ? maValue(partner, k, side, odd) : null) : v;
    const sd = how?.from === 'partner' ? (partner ? datumAt(partner, bar, side) : 0) : d0;
    const tv = how && src != null ? d0 + how.sign * (src - sd) : null;
    if (tv != null) out.flip[side][k] = tv;
    const ds = others.map((o) => { const x = maValue(o, k, side, odd); return x == null ? null : x - datumAt(o, bar, side); }).filter((x): x is number => x != null);
    if (!ds.length) continue;
    const m = median(ds);
    out.med[side][k] = d0 + m;
    if (v != null) { a.push(v - d0); b.push(m); }
    if (tv != null) { ta.push(tv - d0); tb.push(m); }
  }
  out.r = corr(a, b); out.n = a.length; out.r2 = corr(ta, tb); // (U-196: the relation after the turn — read, not the sign changed)
  return out;
}
