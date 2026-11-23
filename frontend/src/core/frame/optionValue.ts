// A number option's value check (stage 4 step 12 — the detail pane's option tab).
import type { OptionDef } from '../windows/kind';

/** A number option's text is a value it takes: a number, within min · max, on the step from min (5, 7, … for 5 · 2). */
export function numberOk(o: Pick<OptionDef, 'min' | 'max' | 'step'>, s: string): boolean {
  const n = Number(s);
  return !(s.trim() === '' || !Number.isFinite(n) || (o.min != null && n < o.min) || (o.max != null && n > o.max)
    || (o.step != null && o.min != null && Math.abs(((n - o.min) / o.step) - Math.round((n - o.min) / o.step)) > 1e-9));
}
