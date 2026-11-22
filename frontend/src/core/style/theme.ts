// Colour names for the frame and the canvases (docs/v070/ui/UI_01). One source: tokens.json — CSS reads them as
// var(--name), canvases read them through color(name). Dark first; light is the same names with other values.
// The process side registers its own names (series of its own, unit colours) with `registerColors`.
import tokens from './tokens.json';

export type Theme = 'dark' | 'light';
type Pair = { dark: string; light: string };

const names = new Map<string, Pair>();
for (const [k, v] of Object.entries(tokens as Record<string, unknown>)) {
  if (k.startsWith('_')) continue;
  names.set(k, v as Pair);
}

let current: Theme = 'dark';

/** The process side's colour names (e.g. its unit colours). Names must not clash with the frame's. */
export function registerColors(add: Record<string, Pair>): void {
  for (const [k, v] of Object.entries(add)) {
    if (names.has(k)) throw new Error(`colour name taken: ${k}`);
    names.set(k, v);
  }
  apply(current);
}

/** The colour of a name in the current theme — for canvases and SVG drawn in code. */
export function color(name: string, theme: Theme = current): string {
  const v = names.get(name);
  if (!v) throw new Error(`no colour name: ${name}`);
  return v[theme];
}

export const colorNames = (): string[] => [...names.keys()];
export const theme = (): Theme => current;

/** Put the names on an element as CSS variables (the frame's root) and mark the theme. */
export function apply(t: Theme, el: HTMLElement | null = typeof document === 'undefined' ? null : document.documentElement): void {
  current = t;
  if (!el) return;
  el.setAttribute('data-theme', t);
  for (const [k, v] of names) el.style.setProperty(`--${k}`, v[t]);
  el.style.colorScheme = t;
}
