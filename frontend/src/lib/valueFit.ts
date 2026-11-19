// RC6 4.1 값 맞춤: the shown values' min … max fill `fill` (0.8) of the value axis, centred. Knows no axis direction (4.8):
// the charts give it numbers and put the result on their value axis, whichever way it lies.
import { interaction } from './interaction';

export interface FitOpts { fill?: number; minSpan?: number }

/** [centre − width/2, centre + width/2] with width = max(max − min, minSpan) / fill; null when there is no value. */
export function fitDomain(min: number, max: number, opts: FitOpts = {}): [number, number] | null {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  const fill = opts.fill ?? 0.8, minSpan = opts.minSpan ?? 2;
  const c = (min + max) / 2, w = Math.max(max - min, minSpan) / fill;
  return [c - w / 2, c + w / 2];
}

/** The smallest and largest finite value (null · NaN left out); n = how many. */
export function minMax(values: Iterable<number | null | undefined>): { min: number; max: number; n: number } {
  let min = Infinity, max = -Infinity, n = 0;
  for (const v of values) {
    if (v == null || !Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
    n++;
  }
  return { min, max, n };
}

/** The fit options from the settings (interaction.fit_fill, fit_min_span_um). */
export function fitOpts(): Required<FitOpts> {
  const it = interaction();
  return { fill: it.fit_fill, minSpan: it.fit_min_span_um };
}
