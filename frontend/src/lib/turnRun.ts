// U-202 (검토 S7-163f §1): '돌려 보기' — one value for the group: the cameras chosen and one angle (0 = off). The FP continuous
// chart draws the chosen cameras' X · Y rows as turned back (in place — the measured line not drawn) and the animation draws
// the same cameras turned; the rule is the one table (fpGuides.turnedSource · turnView.turnMove · fixtures/turn_rule.json).
// Shown only — data, verdicts and grades unchanged.
import type { FpRun, FpRunSeries } from '../api';
import { turnedSource } from './fpGuides';
import type { Turn } from './turnView';

export type TurnDeg = 0 | 90 | 180 | 270;
/** The group's value (its view key `roll.turn`): `eq` · `ds` — the equipment · data set it was set on (another: off) · `at`
 *  — when (a value from before the page was opened again: off — shown only, not kept over a refresh · 검토 S7-163f §1-1). */
export type GroupTurn = { eq: string; ds?: string | null; cams: string[]; deg: TurnDeg; at?: number };

// (the group's values are kept with the workspace — over a refresh too; '돌려 보기' is not: the main page's start is told to the
//  separate windows (same origin · their URL has `from`) so a value set before it reads as off everywhere)
const EPOCH_KEY = 'anda.baro.turn.epoch'; // (rc5 #1: this browser's keys under anda.baro.* — never r2r.*)
const popOut = (() => { try { return new URL(location.href).searchParams.has('from'); } catch { return false; } })();
const epoch0 = (() => { try { const t = Math.floor(performance.timeOrigin); if (!popOut) localStorage.setItem(EPOCH_KEY, String(t)); return t; } catch { return 0; } })();
export function pageEpoch(): number {
  if (!popOut) return epoch0;
  try { return Number(localStorage.getItem(EPOCH_KEY)) || 0; } catch { return 0; }
}

/** The group's value as this window reads it: null — none · another equipment or data set; deg 0 — set before this page. */
export function groupTurnOf(v: unknown, eq: string, ds: string | null | undefined): { cams: string[]; deg: TurnDeg } | null {
  const t = v as GroupTurn | null | undefined;
  if (!t || t.eq !== eq || (t.ds ?? null) !== (ds ?? null) || !Array.isArray(t.cams)) return null;
  return { cams: t.cams, deg: (t.at ?? 0) >= pageEpoch() ? t.deg : 0 };
}
export const groupTurn = (eq: string, ds: string | null | undefined, cams: string[], deg: TurnDeg): GroupTurn => ({ eq, ds: ds ?? null, cams, deg, at: Date.now() });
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

/** 검토 S7-163f §1-1: the window's target moved to another equipment or data set → the group's value is let go (off · its cameras
 *  forgotten — they are remembered on one equipment only). Called by the bodies when their target changes. */
export function letGoIfElsewhere(v: unknown, eq: string, ds: string | null | undefined, clear: () => void): void {
  const t = v as GroupTurn | null | undefined;
  if (!t || !eq || ds == null) return; // (not yet resolved — nothing said)
  if (t.eq !== eq || (t.ds ?? null) !== ds) clear();
}
