// U-202 (검토 S7-163f §1) · U-212 (검토 S8-19a): '돌려 보기' — one value for the group: each camera's own angle (none = off). The FP continuous
// chart draws the chosen cameras' X · Y rows as turned back (in place — the measured line not drawn) and the animation draws
// the same cameras turned; the rule is the one table (fpGuides.turnedSource · turnView.turnMove · fixtures/turn_rule.json).
// Shown only — data, verdicts and grades unchanged.
import type { FpRun, FpRunSeries } from '../api';
import { turnedSource } from './fpGuides';
import { turnOfDeg as turnOf } from './turnView';

export type TurnDeg = 0 | 90 | 180 | 270;
/** U-212 (검토 S8-19a §2-1): each camera's own angle — a camera at 0° is not written. */
export type TurnDegs = { [cam: string]: 90 | 180 | 270 | undefined };
/** What a window holds of the group's value (its cameras' angles · {} = none turned). */
export type TurnOn = { degs: TurnDegs };
/** The group's value (its view key `roll.turn`): `eq` · `ds` — the equipment · data set it was set on (another: off) · `degs` —
 *  each camera's angle (U-212) · `at` — when (a value from before the page was opened again: off — shown only, not kept over a
 *  refresh · 검토 S7-163f §1-1). The old form `{cams, deg}` (one angle for several cameras · U-202) is still read. */
export type GroupTurn = { eq: string; ds?: string | null; degs: TurnDegs; at?: number };

// (the group's values are kept with the workspace — over a refresh too; '돌려 보기' is not: the main page's start is told to the
//  separate windows (same origin · their URL has `from`) so a value set before it reads as off everywhere)
const EPOCH_KEY = 'anda.baro.turn.epoch'; // (rc5 #1: this browser's keys under anda.baro.* — never r2r.*)
const popOut = (() => { try { return new URL(location.href).searchParams.has('from'); } catch { return false; } })();
const epoch0 = (() => { try { const t = Math.floor(performance.timeOrigin); if (!popOut) localStorage.setItem(EPOCH_KEY, String(t)); return t; } catch { return 0; } })();
export function pageEpoch(): number {
  if (!popOut) return epoch0;
  try { return Number(localStorage.getItem(EPOCH_KEY)) || 0; } catch { return 0; }
}

const isDeg = (g: unknown): g is 90 | 180 | 270 => g === 90 || g === 180 || g === 270;
/** The angles of a value in any form — `{degs}` (U-212) · the old `{cams, deg}` (U-202: every camera that angle) · the angles
 *  themselves `{FP1: 180}` · zeros and anything else dropped · a new object. */
export function degsOf(v: unknown): TurnDegs {
  const t = v as { degs?: unknown; cams?: unknown; deg?: unknown } | null | undefined;
  const out: TurnDegs = {};
  if (!t || typeof t !== 'object') return out;
  if (t.degs && typeof t.degs === 'object') { for (const [c, g] of Object.entries(t.degs as Record<string, unknown>)) if (isDeg(g)) out[c] = g; return out; }
  if (Array.isArray(t.cams)) { if (isDeg(t.deg)) for (const c of t.cams) if (typeof c === 'string' && c) out[c] = t.deg; return out; }
  for (const [c, g] of Object.entries(t)) if (/^FP\d+$/.test(c) && isDeg(g)) out[c] = g; // (the angles themselves — `{FP1: 180}`)
  return out;
}
/** The cameras turned (an angle not 0°) — in name order. */
export const turnedCams = (t: unknown): string[] => Object.keys(degsOf(t)).sort();
/** A camera's angle (0: not turned). */
export const degOf = (t: unknown, cam: string): TurnDeg => degsOf(t)[cam] ?? 0;
/** The angles in use — each once, small first. */
export const usedDegs = (t: unknown): (90 | 180 | 270)[] => [...new Set(Object.values(degsOf(t)) as (90 | 180 | 270)[])].sort((a, b) => a - b);
/** 'FP1:180,FP3:90' — the cameras turned with their angles, in name order ('' none): the key of a value · the xlsx's `turn=` ·
 *  the buttons' `data-degs`. */
export const degsSig = (t: unknown): string => { const d = degsOf(t); return Object.keys(d).sort().map((c) => `${c}:${d[c]}`).join(','); };
/** The animation's mark of a value (its `data-turn`): one angle → the U-202 form 'FP1,FP3:r90' · several → 'FP1:r180,FP3:r90' · none ''. */
export function turnTag(t: unknown): string {
  const d = degsOf(t), cs = Object.keys(d).sort(), gs = usedDegs({ degs: d });
  if (!cs.length) return '';
  return gs.length === 1 ? `${cs.join(',')}:r${gs[0]}` : cs.map((c) => `${c}:r${d[c]}`).join(',');
}
/** Every camera of `cams` at one angle (0: none) — the '넷 모두' buttons. */
export const allAt = (cams: string[], deg: TurnDeg): TurnDegs => { const out: TurnDegs = {}; if (isDeg(deg)) for (const c of cams) out[c] = deg; return out; };
/** A value with one camera's angle set (0: that camera off) — the others kept · a new object. */
export const withDeg = (t: unknown, cam: string, deg: TurnDeg): TurnDegs => { const out = degsOf(t); if (isDeg(deg)) out[cam] = deg; else delete out[cam]; return out; };

/** The group's value as this window reads it: null — none · another equipment or data set; `{degs: {}}` — set before this page. */
export function groupTurnOf(v: unknown, eq: string, ds: string | null | undefined): TurnOn | null {
  const t = v as (GroupTurn & { cams?: unknown }) | null | undefined;
  if (!t || t.eq !== eq || (t.ds ?? null) !== (ds ?? null) || (!t.degs && !Array.isArray(t.cams))) return null;
  return { degs: (t.at ?? 0) >= pageEpoch() ? degsOf(t) : {} };
}
export const groupTurn = (eq: string, ds: string | null | undefined, degs: TurnDegs): GroupTurn => ({ eq, ds: ds ?? null, degs: degsOf({ degs }), at: Date.now() });
export const TURN_KEY = 'roll.turn';
export const DEGS: TurnDeg[] = [0, 90, 180, 270];
export const CAMS = ['FP1', 'FP2', 'FP3', 'FP4'];
export { turnOfDeg } from './turnView';

/** The group's value as it applies to equipment `eq` now (null: off — none · another equipment · no camera turned). */
export function turnNow(v: unknown, eq: string | null | undefined): TurnOn | null {
  const t = v as GroupTurn | null | undefined;
  if (!t || !eq || t.eq !== eq) return null;
  const degs = degsOf(t);
  return Object.keys(degs).length ? { degs } : null;
}

/** A series with the rows it was turned by (its own mark — the chart hides what cannot be turned and says so). */
export type TurnedSeries = FpRunSeries & { turned?: TurnDeg };

const ARRS_ODD = ['lo_odd', 'hi_odd', 'ma_odd'] as const;
const ARRS_EVEN = ['lo_even', 'hi_even', 'ma_even'] as const;
const ARRS_ANY = ['v', 'ma', 'lo', 'hi', 'dv', 'dlo', 'dhi'] as const;
const ATS = ['lo_at', 'hi_at', 'lo_at_odd', 'hi_at_odd', 'lo_at_even', 'hi_at_even'] as const; // (where a min / max lies — a place, not a value)
const other = <K extends string>(k: K): K => k.replace(/lo|hi/, (m) => (m === 'lo' ? 'hi' : 'lo')) as K;
type Arr = (number | null)[] | undefined;

/** The run with the turned cameras' X · Y rows turned back — each camera by its own angle (U-212 · `t` in either form: `{degs}`
 *  or the old `{cams, deg}`) (a new object · the input kept · null / none turned → the same run).
 *  검토 S8-8 R-2 (field 12/15): a camera's value is a point in its own image frame (origin = the image centre), so the turn is
 *  that (x, y) turned about the origin — the same for every value kind: value′ = sign · source (90° X gets −Y · Y gets X;
 *  270° X gets Y · Y gets −X; 180° both negated). Everything drawn on a row follows the one rule — its datum too
 *  (datum′ = sign · the source's datum), so the corrected values keep their gap to the measured ones and the Datum-relative
 *  values are the same as before (the animation's turnMove). A negated min / max swap. What the server computed on the
 *  measured values (slope) is emptied on a turned row. */
export function turnRun(d: FpRun | null, t: TurnOn | { cams: string[]; deg: TurnDeg } | null): FpRun | null {
  const degs = degsOf(t);
  if (!d || !Object.keys(degs).length) return d;
  const byKey = new Map(d.series.map((s) => [`${s.cam}|${s.axis}`, s]));
  const series = d.series.map((s): TurnedSeries => {
    const deg = degs[s.cam];
    if (s.axis === 'm' || !deg) return s;
    const how = turnedSource(turnOf(deg), s.axis); // (the partner row is the same camera's — the same angle)
    if (!how) return s;
    const src = how.from === 'own' ? s : byKey.get(`${s.cam}|${s.axis === 'x' ? 'y' : 'x'}`);
    if (!src) return s; // (no partner row in the answer — left as measured; the chart says nothing was turned on it)
    const one = (a: Arr, b: Arr): Arr => {
      if (!b) return a && a.map(() => null);
      return b.map((x) => (x == null ? null : how.sign * x));
    };
    const neg = (x: number | null) => (x == null ? null : how.sign * x);
    const datum = src.datum.map((e) => ({ ...e, odd: neg(e.odd), even: neg(e.even) })); // (the datum line moves with the values · its SD as is)
    const out: TurnedSeries = { ...s, turned: deg, slope: [], datum };
    const swap = how.sign < 0;
    for (const k of ARRS_ANY) {
      const from = swap && /lo|hi/.test(k) ? other(k) : k;
      if (s[k] !== undefined || src[from] !== undefined) (out as unknown as Record<string, unknown>)[k] = one(s[k], src[from]);
    }
    for (const arrs of [ARRS_ODD, ARRS_EVEN]) for (const k of arrs) {
      const from = swap && /^(lo|hi)/.test(k) ? other(k) : k;
      if (s[k] !== undefined || src[from] !== undefined) (out as unknown as Record<string, unknown>)[k] = one(s[k], src[from]);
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
