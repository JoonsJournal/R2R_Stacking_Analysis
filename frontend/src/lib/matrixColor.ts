// ② roll matrix colours (wire_02_roll): sequential for ≥0 indices, 0-centred diverging for signed
// ones, categorical for the shape type. Weak / non-significant cells are washed out on request.
import type { RollMatrix } from '../api';
import thresholds from '../config/thresholds.json';
import type { Limits } from './colors';
import { SHAPE_COLOR } from './format';

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

export const SEQ_STOPS = ['#FFF4E5', '#F2A65A', '#8A3B00'];
export const DIV_STOPS = ['#1F5FBF', '#FFFFFF', '#B91C1C'];
const SEQ = SEQ_STOPS.map(hex);
const DIV = DIV_STOPS.map(hex);
const WHITE: RGB = [255, 255, 255];
const NA = '#EEF0F3';
export const NG_FILL = 'rgba(156,163,175,0.35)';
export const COMPARE_COLORS = ['#B91C1C', '#C25E00', '#1F5FBF', '#0F766E', '#6B3FA0'];

export type RangeMode = 'auto' | 'fixed' | 'all';

const LIMITS = thresholds as unknown as Record<string, Limits>;
/** Caution / warning limits of a matrix metric (components use their magnitude's limits). */
export function limitsFor(metric: string): Limits | null {
  const base = metric.replace(/_(MD|CD)$/, '');
  return LIMITS[base] ?? null;
}

function stops3(s: RGB[], t: number): RGB {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? mix(s[0], s[1], x * 2) : mix(s[1], s[2], (x - 0.5) * 2);
}

export interface Scale { kind: RollMatrix['kind']; lo: number; hi: number; invert: boolean }

/** Colour domain for the range mode (diverging domains are symmetric around 0). */
export function scaleFor(m: RollMatrix, mode: RangeMode): Scale | null {
  if (m.kind === 'categorical') return { kind: m.kind, lo: 0, hi: 1, invert: false };
  const lim = limitsFor(m.metric);
  let r: [number, number] | null;
  if (mode === 'fixed' && lim) {
    if (m.kind === 'diverging') r = [-lim.warning * 1.25, lim.warning * 1.25];
    else if (lim.lower) r = [lim.warning - (lim.caution - lim.warning), Math.max(lim.caution, 100)];
    else r = [0, lim.warning * 1.25];
  } else {
    r = (mode === 'all' ? m.ranges.all : m.ranges.auto) ?? m.ranges.all;
  }
  if (!r) return null;
  let [lo, hi] = r;
  if (m.kind === 'diverging') {
    const a = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
    [lo, hi] = [-a, a];
  }
  if (hi - lo < 1e-12) hi = lo + 1;
  return { kind: m.kind, lo, hi, invert: m.lower_is_worse };
}

const shapeCache = new Map<string, RGB>();
function shapeRgb(shape: string): RGB {
  let c = shapeCache.get(shape);
  if (!c) {
    const v = SHAPE_COLOR[shape] ?? '#9AA3AF';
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

export function rgbAt(s: Scale, v: number): RGB {
  let t = (v - s.lo) / (s.hi - s.lo);
  if (s.invert) t = 1 - t;
  return stops3(s.kind === 'diverging' ? DIV : SEQ, t);
}

/** CSS colour per cell; sig: 2 confirmed, 1 weak, 0 not significant, −1 no test. */
export function cellColors(m: RollMatrix, s: Scale | null, dim: boolean): string[] {
  const c = m.cells;
  const out = new Array<string>(c.uid.length);
  for (let i = 0; i < out.length; i++) {
    if (m.kind === 'categorical') { out[i] = css(shapeRgb(c.shape[i])); continue; }
    const v = c.value[i];
    if (v == null || !s) { out[i] = NA; continue; }
    let rgb = rgbAt(s, v);
    if (dim && c.sig[i] >= 0 && c.sig[i] < 2) {
      const g = 0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2];
      const grey: RGB = [g, g, g];
      rgb = c.sig[i] === 1 ? mix(mix(rgb, grey, 0.5), WHITE, 0.25) : mix(mix(rgb, grey, 0.8), WHITE, 0.55);
    }
    out[i] = css(rgb);
  }
  return out;
}

export function colorOf(s: Scale | null, v: number | null): string {
  return v == null || !s || s.kind === 'categorical' ? NA : css(rgbAt(s, v));
}
