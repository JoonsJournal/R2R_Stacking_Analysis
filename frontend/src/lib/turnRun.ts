// U-202 (검토 S7-163f §1): '돌려 보기' — one value for the group: the cameras chosen and one angle (0 = off). The FP continuous
// chart draws the chosen cameras' X · Y rows as turned back (in place — the measured line not drawn) and the animation draws
// the same cameras turned; the rule is the one table (fpGuides.turnedSource · turnView.turnMove · fixtures/turn_rule.json).
// Shown only — data, verdicts and grades unchanged.
import type { FpRun, FpRunSeries } from '../api';
import { turnedSource } from './fpGuides';
import type { Turn } from './turnView';

export type TurnDeg = 0 | 90 | 180 | 270;
/** The group's value (its view key `roll.turn`): `eq` — the equipment it was set on (another equipment: off). */
export type GroupTurn = { eq: string; cams: string[]; deg: TurnDeg };
export const TURN_KEY = 'roll.turn';
export const DEGS: TurnDeg[] = [0, 90, 180, 270];
export const CAMS = ['FP1', 'FP2', 'FP3', 'FP4'];
export const turnOfDeg = (deg: number): Turn => (deg === 90 ? 'r90' : deg === 180 ? 'r180' : deg === 270 ? 'r270' : 'off');

/** The group's value as it applies to equipment `eq` now (null: off — none · another equipment · no camera · 0°). */
export function turnNow(v: unknown, eq: string | null | undefined): { cams: string[]; deg: TurnDeg } | null {
  const t = v as GroupTurn | null | undefined;
  if (!t || !eq || t.eq !== eq || !t.deg || !Array.isArray(t.cams) || !t.cams.length) return null;
  return { cams: t.cams, deg: t.deg };
}

/** A series with the rows it was turned by (its own mark — the chart hides what cannot be turned and says so). */
export type TurnedSeries = FpRunSeries & { turned?: TurnDeg };

const ARRS_ODD = ['lo_odd', 'hi_odd', 'ma_odd'] as const;
const ARRS_EVEN = ['lo_even', 'hi_even', 'ma_even'] as const;
const ARRS_ANY = ['v', 'ma', 'lo', 'hi', 'dv', 'dlo', 'dhi'] as const;
const ATS = ['lo_at', 'hi_at', 'lo_at_odd', 'hi_at_odd', 'lo_at_even', 'hi_at_even'] as const; // (where a min / max lies — a place, not a value)
const other = <K extends string>(k: K): K => k.replace(/lo|hi/, (m) => (m === 'lo' ? 'hi' : 'lo')) as K;
type Arr = (number | null)[] | undefined;

/** A row's datum at a column (parity given · or that column's own · or both averaged for a thinned column of both). */
function datumOf(s: FpRunSeries, bar: number, side: 'odd' | 'even' | 'both'): number {
  const d = s.datum.find((x) => x.bar === bar);
  if (!d) return 0;
  if (side === 'odd') return d.odd ?? d.even ?? 0;
  if (side === 'even') return d.even ?? d.odd ?? 0;
  return d.odd != null && d.even != null ? (d.odd + d.even) / 2 : d.odd ?? d.even ?? 0;
}

/** The run with the chosen cameras' X · Y rows turned back (a new object · the input kept · null / off → the same run).
 *  value = own datum + sign·(source − source's datum): 90° X gets −Y · Y gets X; 270° the other way; 180° both negated.
 *  A negated min / max swap. What the server computed on the measured values (slope) is emptied on a turned row. */
export function turnRun(d: FpRun | null, t: { cams: string[]; deg: TurnDeg } | null): FpRun | null {
  if (!d || !t || !t.deg || !t.cams.length) return d;
  const turn = turnOfDeg(t.deg), bars = d.layer_of.bar, odd = d.layer_of.odd, full = d.step === 1;
  const byKey = new Map(d.series.map((s) => [`${s.cam}|${s.axis}`, s]));
  const series = d.series.map((s): TurnedSeries => {
    if (s.axis === 'm' || !t.cams.includes(s.cam)) return s;
    const how = turnedSource(turn, s.axis);
    if (!how) return s;
    const src = how.from === 'own' ? s : byKey.get(`${s.cam}|${s.axis === 'x' ? 'y' : 'x'}`);
    if (!src) return s; // (no partner row in the answer — left as measured; the chart says nothing was turned on it)
    const one = (a: Arr, b: Arr, side: (k: number) => 'odd' | 'even' | 'both'): Arr => {
      if (!b) return a && a.map(() => null);
      return b.map((x, k) => {
        if (x == null) return null;
        const sd = side(k), bar = bars[k];
        return datumOf(s, bar, sd) + how.sign * (x - datumOf(src, bar, sd));
      });
    };
    const out: TurnedSeries = { ...s, turned: t.deg, slope: [] };
    const sideAny = (k: number) => (full ? (odd[k] ? 'odd' : 'even') : 'both') as 'odd' | 'even' | 'both';
    const swap = how.sign < 0;
    for (const k of ARRS_ANY) {
      const from = swap && /lo|hi/.test(k) ? other(k) : k;
      if (s[k] !== undefined || src[from] !== undefined) (out as unknown as Record<string, unknown>)[k] = one(s[k], src[from], sideAny);
    }
    for (const [arrs, side] of [[ARRS_ODD, 'odd'], [ARRS_EVEN, 'even']] as const) for (const k of arrs) {
      const from = swap && /^(lo|hi)/.test(k) ? other(k) : k;
      if (s[k] !== undefined || src[from] !== undefined) (out as unknown as Record<string, unknown>)[k] = one(s[k], src[from], () => side);
    }
    if (!full) { // (a thinned column of both parities: its min · max · average from the turned parities — one datum for both
      //  would put the row's scale between two far datums and its parity lines out of it)
      const pair = (o: Arr, e: Arr, f: (a: number, b: number) => number): Arr => (o || e) ? (o ?? e)!.map((_, k) => {
        const a = o?.[k] ?? null, b = e?.[k] ?? null; return a == null ? b : b == null ? a : f(a, b); }) : undefined;
      const lo = pair(out.lo_odd, out.lo_even, Math.min), hi = pair(out.hi_odd, out.hi_even, Math.max), ma = pair(out.ma_odd, out.ma_even, (a, b) => (a + b) / 2);
      if (lo) out.lo = lo;
      if (hi) out.hi = hi;
      if (ma) out.ma = ma;
    }
    for (const k of ATS) { const from = swap ? other(k) : k; if (s[k] !== undefined || src[from] !== undefined) (out as unknown as Record<string, unknown>)[k] = src[from]; }
    return out;
  });
  return { ...d, series };
}
