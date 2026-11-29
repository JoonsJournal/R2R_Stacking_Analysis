// 7단계 차례 1 걸음 3-2 (S7_차례1_걸음3_걸음0 §2 · §3): the grid's geometry — pure, so the canvas part only draws.
// 'Fit' = the whole grid on one screen: the columns fill the width and the rows the height, each clamped to MIN_K ~ MAX_K
// px (rc8 CompareGrid — a cell need not be square: map A's 7 columns × 149 rows would be a 4 px sliver); Ctrl + wheel
// zooms both axes together from there (core.map.grid.ctrlWheel — the cells keep their shape). A drag on the body marks a region on both axes
// (core.map.grid.drag); ↑ ↓ move a row, ← → a cell (core.map.grid.updown).
import { cellKey, type CellState, type GridData, type Line } from './types';

export const NAME_W = 96, HEAD_H = 72, MIN_K = 4, MAX_K = 48, MAX_KX = 160, MAX_Z = 12, BAND_W = 120;
// (S7-30 §2 ①: a column may widen to 160 px — 7 columns no longer leave three quarters of the window empty)

export type At = { i: number; j: number };
export type Region = { i0: number; i1: number; j0: number; j1: number };

export type K = { kx: number; ky: number };

/** A cell's width (a column) and height (a row) in px at zoom z (1 = fit). */
export function cellPx(boxW: number, boxH: number, nRows: number, nCols: number, z = 1, extraW = 0): K {
  const clamp = (v: number, hi: number) => Math.max(MIN_K, Math.min(hi, v)), zz = Math.max(1, Math.min(MAX_Z, z));
  const fx = clamp((boxW - NAME_W - 4 - extraW) / Math.max(1, nCols), MAX_KX), fy = clamp((boxH - HEAD_H - 4) / Math.max(1, nRows), MAX_K);
  return { kx: Math.max(MIN_K, Math.floor(fx * zz)), ky: Math.max(MIN_K, Math.floor(fy * zz)) };
}

/** The cell under a point of the body (px from its top-left), or null outside the grid. */
export function cellAt(x: number, y: number, k: K, nRows: number, nCols: number): At | null {
  const i = Math.floor(y / k.ky), j = Math.floor(x / k.kx);
  return x >= 0 && y >= 0 && i < nRows && j < nCols ? { i, j } : null;
}

export function region(a: At, b: At): Region {
  return { i0: Math.min(a.i, b.i), i1: Math.max(a.i, b.i), j0: Math.min(a.j, b.j), j1: Math.max(a.j, b.j) };
}

export const inRegion = (r: Region | null, at: At | null) => !!r && !!at && at.i >= r.i0 && at.i <= r.i1 && at.j >= r.j0 && at.j <= r.j1;

/** A region's rows and columns (their ids, in the drawn order). */
export function regionLines(rows: Line[], cols: Line[], r: Region): { rows: string[]; cols: string[] } {
  return { rows: rows.slice(r.i0, r.i1 + 1).map((l) => l.id), cols: cols.slice(r.j0, r.j1 + 1).map((l) => l.id) };
}

export type Counts = Record<CellState, number> & { trend: number };

/** How many drawn cells are in each state (the check reads this — the canvas has no DOM per cell). */
export function counts(d: GridData, rows: Line[], cols: Line[]): Counts {
  const c: Counts = { none: 0, pending: 0, short: 0, zero: 0, some: 0, trend: 0 };
  for (const r of rows) for (const l of cols) {
    const x = d.cells[cellKey(r.id, l.id)];
    c[x?.state ?? 'none'] += 1;
    if (x?.trend) c.trend += 1;
  }
  return c;
}

/** The arrow keys: ↑ ↓ a row, ← → a cell — kept inside the grid. */
export function step(at: At | null, key: string, nRows: number, nCols: number): At | null {
  if (!nRows || !nCols) return null;
  const a = at ?? { i: 0, j: 0 };
  const d = key === 'ArrowUp' ? [-1, 0] : key === 'ArrowDown' ? [1, 0] : key === 'ArrowLeft' ? [0, -1] : key === 'ArrowRight' ? [0, 1] : null;
  if (!d) return at;
  return { i: Math.max(0, Math.min(nRows - 1, a.i + d[0])), j: Math.max(0, Math.min(nCols - 1, a.j + d[1])) };
}

/** The scale's top: the largest value drawn (a share — at least a small floor so one 3 % cell is not the darkest red). */
export function scaleTop(d: GridData, rows: Line[], cols: Line[], floor = 0.1): number {
  let hi = 0;
  for (const r of rows) for (const l of cols) {
    const x = d.cells[cellKey(r.id, l.id)];
    if (x && (x.state === 'some' || x.state === 'zero') && x.v != null && x.v > hi) hi = x.v;
  }
  return Math.max(floor, hi);
}
