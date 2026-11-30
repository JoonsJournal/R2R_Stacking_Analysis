// 7단계 차례 1 걸음 3 (S7_차례1_걸음0 §5 — the cell states): how a cell looks — the colour never speaks of its sample size.
// none: nothing · pending: empty + dashed · short: hatched + its roll count (NOT grey) · zero: the scale's palest ·
// some: the scale's colour (+ 'k / n' when the cell is big) · trend (3 ~ 4 read): paler. One sequential ramp — the app's
// own (lib/palette seqStops · lib/colors colorAt — light and dark); the diverging one comes with the split's strips.
import { colorAt, cssColor, type ColorSpec } from '../../lib/colors';
import { ink, theme } from '../../lib/theme';
import type { Cell } from './types';

export type Look = { fill: string | null; alpha: number; hatch: boolean; dashed: boolean; label: string | null };
export const TREND_ALPHA = 0.55;
export const LABEL_MIN_PX = 34; // (a cell this wide or more says 'k / n')
export const FLOOR = 0.2; // (the ramp's start for a value above zero — dark)
/** The ramp's start by theme (S7-31 §1 ②: on light paper the ramp's pale end is lighter than zero's grey — it starts further up). */
export const FLOOR_LIGHT = 0.45;
export const floor = () => (theme() === 'dark' ? FLOOR : FLOOR_LIGHT);
/** 'Seen, none found': a neutral tint of the ink over the paper — ≥ 1.5 : 1 against it in both themes (measured: S7-30 §2 ②). */
export const ZERO = () => ink('rgba(28,31,36,0.2)');

const spec = (hi: number): ColorSpec => ({ label: '', unit: '', diverging: false, values: new Float64Array(0), vmax: hi > 0 ? hi : 1, note: '' });

/** A value's colour on the sequential scale lo … hi. */
export function seq(v: number, lo: number, hi: number): string {
  return cssColor(colorAt(spec(hi - lo), Math.max(0, v - lo)));
}

export function look(c: Cell | undefined, lo: number, hi: number, px: number): Look {
  if (!c || c.state === 'none') return { fill: null, alpha: 0, hatch: false, dashed: false, label: null };
  if (c.state === 'pending') return { fill: null, alpha: 0, hatch: false, dashed: true, label: null };
  if (c.state === 'short') return { fill: null, alpha: 0, hatch: true, dashed: false, label: String(c.n) };
  // (S7-30 §2 ②: zero is a neutral fill that stands off the paper — not the ramp's palest, which sinks into the dark
  //  paper; a value above zero starts a fifth of the way up the ramp, so 10 % is never zero's twin)
  if (c.state === 'zero') return { fill: ZERO(), alpha: 1, hatch: false, dashed: false, label: px >= LABEL_MIN_PX && c.seen != null ? `0 / ${c.seen}` : null };
  const f = hi > lo ? Math.max(0, Math.min(1, ((c.v ?? lo) - lo) / (hi - lo))) : 1;
  const fl = floor();
  return { fill: seq(lo + (fl + (1 - fl) * f) * (hi - lo), lo, hi), alpha: c.trend ? TREND_ALPHA : 1, hatch: false, dashed: false,
    label: px >= LABEL_MIN_PX && c.seen != null ? `${c.hit ?? 0} / ${c.seen}` : null };
}

/** A cell label's ink on its fill (`rgb(r,g,b)` from `seq`): dark on a light fill, light on a dark one — in either theme. */
export function labelOn(fill: string | null, fallback: string): string {
  const m = fill ? /rgb\((\d+),(\d+),(\d+)\)/.exec(fill.replace(/\s/g, '')) : null;
  if (!m) return fallback;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => Number(x) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? '#1C1F24' : '#E8EBEF';
}
