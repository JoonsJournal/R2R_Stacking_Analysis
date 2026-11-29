// 7단계 차례 1 걸음 3 (S7_차례1_걸음0 §5 — the cell states): how a cell looks — the colour never speaks of its sample size.
// none: nothing · pending: empty + dashed · short: hatched + its roll count (NOT grey) · zero: the scale's palest ·
// some: the scale's colour (+ 'k / n' when the cell is big) · trend (3 ~ 4 read): paler. One sequential ramp — the app's
// own (lib/palette seqStops · lib/colors colorAt — light and dark); the diverging one comes with the split's strips.
import { colorAt, cssColor, type ColorSpec } from '../../lib/colors';
import type { Cell } from './types';

export type Look = { fill: string | null; alpha: number; hatch: boolean; dashed: boolean; label: string | null };
export const TREND_ALPHA = 0.55;
export const LABEL_MIN_PX = 34; // (a cell this wide or more says 'k / n')

const spec = (hi: number): ColorSpec => ({ label: '', unit: '', diverging: false, values: new Float64Array(0), vmax: hi > 0 ? hi : 1, note: '' });

/** A value's colour on the sequential scale lo … hi. */
export function seq(v: number, lo: number, hi: number): string {
  return cssColor(colorAt(spec(hi - lo), Math.max(0, v - lo)));
}

export function look(c: Cell | undefined, lo: number, hi: number, px: number): Look {
  if (!c || c.state === 'none') return { fill: null, alpha: 0, hatch: false, dashed: false, label: null };
  if (c.state === 'pending') return { fill: null, alpha: 0, hatch: false, dashed: true, label: null };
  if (c.state === 'short') return { fill: null, alpha: 0, hatch: true, dashed: false, label: String(c.n) };
  const v = c.state === 'zero' ? lo : c.v ?? lo;
  return { fill: seq(v, lo, hi), alpha: c.trend ? TREND_ALPHA : 1, hatch: false, dashed: false,
    label: px >= LABEL_MIN_PX && c.seen != null ? `${c.hit ?? 0} / ${c.seen}` : null };
}
