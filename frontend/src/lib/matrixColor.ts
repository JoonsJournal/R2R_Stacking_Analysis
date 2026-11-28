// ③ roll matrix colours (wire_02_roll): sequential for ≥0 indices, 0-centred diverging for signed
// ones, categorical for the shape type. Weak / non-significant cells are washed out on request.
import type { RollMatrix } from '../api';
import { appSettings, type MetricRange } from './appSettings';
import { SHAPE_COLOR } from './format';
import { GRADE_COLORS, GRADES } from './grade';

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

import { CAUSE_COLORS, COMPARE_COLORS, DIV_STOPS, DIV_STOPS_DARK, divStops, NONE_COLOR, SEQ_STOPS, seqStops, SHAPE_COLORS } from './palette';
import { theme } from './theme';
export { COMPARE_COLORS, DIV_STOPS, SEQ_STOPS };
const SEQ = () => seqStops().map(hex); // (H5: per draw)
const DIV = () => divStops().map(hex);
export type Stops = { div: string[]; seq: string[] };
const WHITE: RGB = [255, 255, 255];
const NA = NONE_COLOR;
export const NG_FILL = 'rgba(156,163,175,0.35)';

export type { RangeMode } from './analysisSettings';
import type { RangeMode } from './analysisSettings';

/** Caution / warning limits and the fixed colour range of a bar index (display table, GET /settings;
 *  components use their magnitude's entry). */
export function limitsFor(metric: string): MetricRange | null {
  const base = metric.replace(/_(MD|CD)$/, '');
  return appSettings().metrics[base] ?? null;
}

function stops3(s: RGB[], t: number): RGB {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? mix(s[0], s[1], x * 2) : mix(s[1], s[2], (x - 0.5) * 2);
}

export interface Scale { kind: RollMatrix['kind']; lo: number; hi: number; invert: boolean }

/** Colour domain of a bar index (③ matrix, ② timeline, ③ cards): fixed = the display table's range
 *  (#11, one per index), auto / all = the data's range (`auto` / `all` of the caller); diverging domains
 *  are symmetric around 0; inverted when lower is worse. */
export function rangeScale(metric: string, kind: 'sequential' | 'diverging', mode: RangeMode, data: { auto: [number, number] | null; all: [number, number] | null },
  invert: boolean): Scale | null {
  const lim = limitsFor(metric);
  let r = mode === 'fixed' && lim ? lim.fixed : (mode === 'all' ? data.all : data.auto) ?? data.all;
  if (!r) return null;
  let [lo, hi] = r;
  if (kind === 'diverging') {
    const a = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
    [lo, hi] = [-a, a];
  }
  if (hi - lo < 1e-12) hi = lo + 1;
  r = [lo, hi];
  return { kind, lo: r[0], hi: r[1], invert };
}

/** Colour domain of the ③ matrix for the range mode. */
export function scaleFor(m: RollMatrix, mode: RangeMode): Scale | null {
  if (m.kind === 'categorical') return { kind: m.kind, lo: 0, hi: 1, invert: false };
  if (m.kind === 'grade') return { kind: m.kind, lo: 1, hi: 5, invert: false };
  return rangeScale(m.metric, m.kind, mode, m.ranges, m.lower_is_worse);
}

const shapeCache = new Map<string, RGB>();
function shapeRgb(shape: string): RGB {
  let c = shapeCache.get(shape);
  if (!c) {
    const v = SHAPE_COLOR[shape] ?? SHAPE_COLORS[shape] ?? CAUSE_COLORS[shape] ?? NONE_COLOR;
    const m = /^var\((--[^)]+)\)$/.exec(v);
    const h = m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() : v;
    c = /^#[0-9a-f]{6}$/i.test(h) ? hex(h) : [154, 163, 175];
    shapeCache.set(shape, c);
  }
  return c;
}

export function shapeCss(shape: string): string {
  return css(shapeRgb(shape));
}

/** `stops`: the colour stops a 2판 window gives (its theme — S5-31 §3 ①); none: this frame's (as before). */
export function rgbAt(s: Scale, v: number, stops?: Stops): RGB {
  let t = (v - s.lo) / (s.hi - s.lo);
  if (s.invert) t = 1 - t;
  return stops3(s.kind === 'diverging' ? (stops ? stops.div.map(hex) : DIV()) : (stops ? stops.seq.map(hex) : SEQ()), t);
}

/** CSS colour per cell; sig: 2 confirmed, 1 weak, 0 not significant, −1 no test. */
export function cellColors(m: RollMatrix, s: Scale | null, dim: boolean): string[] {
  const c = m.cells;
  const out = new Array<string>(c.uid.length);
  // (review S6-23 §3 ①: the dark theme fades a cell without meaning toward the ramp's middle, not white — white lifted most cells
  // into a light grey over which the meaningful ones sank; now they settle toward the paper and those with meaning stand out ·
  // the light theme · the old frame (always light) as they were)
  const fadeTo: RGB = theme() === 'dark' ? hex(DIV_STOPS_DARK[1]) : WHITE;
  for (let i = 0; i < out.length; i++) {
    if (m.kind === 'categorical') { out[i] = css(shapeRgb(c.shape[i])); continue; }
    if (m.kind === 'grade') { out[i] = GRADE_COLORS[c.final_grade?.[i] ?? 'none']; continue; } // PLAN H5 / H12
    const v = c.value[i];
    if (v == null || !s) { out[i] = NA; continue; }
    let rgb = rgbAt(s, v);
    if (dim && c.sig[i] >= 0 && c.sig[i] < 2) {
      const g = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
      const grey: RGB = [g, g, g];
      rgb = c.sig[i] === 1 ? mix(mix(rgb, grey, 0.5), fadeTo, 0.25) : mix(mix(rgb, grey, 0.8), fadeTo, 0.55);
    }
    out[i] = css(rgb);
  }
  return out;
}

export function colorOf(s: Scale | null, v: number | null): string {
  if (s?.kind === 'grade') return v == null ? NA : GRADE_COLORS[GRADES[Math.min(4, Math.max(0, Math.round(v) - 1))]];
  return v == null || !s || s.kind === 'categorical' ? NA : css(rgbAt(s, v));
}
