// v0.7.0 H5 (docs/v070/V070_02, plan 3장 H5): light or dark, the new frame only (the old frame is always light, rc8).
// Remembered in this browser (localStorage r2r.theme) so detached windows follow. Canvas drawings ask ink() for the
// neutral colours (text · paper · rules) — the colours with a meaning (grade · axis · shape · camera) stay as they are.
import { useSyncExternalStore } from 'react';
import { store, stored } from './browserStore';

export type Theme = 'light' | 'dark';
const KEY = 'theme';
const subs = new Set<() => void>();

export function theme(): Theme {
  try {
    const el = document.documentElement;
    // (review S5-33 §4 (가): the 2판 frame's dark theme too — rc8's drawings in its windows; the old frame (shell old) stays light)
    return (el.dataset.shell === 'new' || el.dataset.shell === 'v07') && el.dataset.theme === 'dark' ? 'dark' : 'light';
  } catch { return 'light'; }
}

/** The stored choice (applied by shellMode's markRoot in the new frame). */
export function storedTheme(): Theme {
  return stored(KEY) === 'dark' ? 'dark' : 'light';
}

export function setTheme(t: Theme): void {
  store(KEY, t);
  try { if (document.documentElement.dataset.shell === 'new') document.documentElement.dataset.theme = t; } catch { /* tests */ }
  subs.forEach((f) => f());
}

export function useTheme(): Theme {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, theme, () => 'light');
}

// the light theme's neutrals (tokens.css v0.6 names and the literals the canvases use) → the dark theme's
const DARK: Record<string, string> = {
  '#1C1F24': '#EEF2F7', '#000000': '#EEF2F7', '#000': '#EEF2F7', '#333333': '#C5CFDD', '#333': '#C5CFDD',
  '#5B6470': '#8B99AF', '#6B7280': '#8B99AF', '#9AA3AF': '#64769A',
  '#FFFFFF': '#141C2C', '#FFF': '#141C2C', '#F4F5F7': '#101726', '#F7F8F9': '#101726', '#EEF0F3': '#1D273B',
  '#D9DCE1': '#2E3A55', '#3A4250': '#C5CFDD', '#B8BEC7': '#3A465F', '#D5DAE1': '#2E3A55', '#E5E7EB': '#222C42', '#ECEEF1': '#1D273B',
};

/** A neutral colour for a canvas in the current theme (light: as given). rgba(28,31,36,a) (the ink) → the dark ink. */
export function ink(c: string): string {
  if (theme() !== 'dark') return c;
  const d = DARK[c.toUpperCase()];
  if (d) return d;
  const m = c.replace(/\s/g, '').match(/^rgba\((28,31,36|0,0,0),([\d.]+)\)$/);
  if (m) return `rgba(238,242,247,${m[2]})`;
  const w = c.replace(/\s/g, '').match(/^rgba\(255,255,255,([\d.]+)\)$/);
  if (w) return `rgba(20,28,44,${w[1]})`;
  return c;
}

// the axis colours keep their hue in the dark theme, lighter so the letters read on the dark paper (tokens --axis-md · --axis-cd)
const AXIS_DARK: Record<string, string> = { '#C25E00': '#E0823A', '#1F5FBF': '#6C9BEB', '#5B6470': '#8B99AF' };
export function axisInk(c: string): string {
  return theme() === 'dark' ? AXIS_DARK[c.toUpperCase()] ?? c : c;
}
