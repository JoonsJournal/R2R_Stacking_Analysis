// The [B | C] choice of the quality views (PLAN H14): "B 이하" or "C 이하" bars — the ② sort and equipment column,
// the ② colour index "○ 이하 bar 비율" and the ③ roll summary follow it. URL ?cut=B → this browser → C. And the
// cell display [최종 등급 | 층 등급 띠] (H13), one setting key `cell` for ② and ③: URL → this browser → final.
import type { GradeDist } from '../api';
import { store, stored } from './browserStore';

export type Cut = 'B' | 'C';
export type CellMode = 'final' | 'band';

export function pickCut(url: string | null): Cut {
  if (url === 'B' || url === 'C') return url;
  return stored('quality.cut') === 'B' ? 'B' : 'C';
}
export const saveCut = (c: Cut) => store('quality.cut', c);
/** The choice now (this page's URL, then this browser) — for parts drawn below a view that owns the URL. */
export const currentCut = (): Cut => pickCut(typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('cut'));

export function pickCell(url: string | null): CellMode {
  if (url === 'band' || url === 'final') return url;
  return stored('cell') === 'band' ? 'band' : 'final';
}
export const saveCell = (c: CellMode) => store('cell', c);

/** The share of B-or-worse / C-or-worse bars of a distribution. */
export const pLe = (d: GradeDist | null | undefined, cut: Cut): number | null => (d ? (cut === 'B' ? d.p_le_b ?? null : d.p_le_c) : null);
