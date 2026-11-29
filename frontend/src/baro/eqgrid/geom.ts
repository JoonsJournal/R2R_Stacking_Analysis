// 7단계 차례 1 걸음 3-2 (S7_차례1_걸음3_걸음0 §2 · §3): the grid's geometry — pure, so the canvas part only draws.
// Cells are square (Ctrl + wheel zooms both axes together — core.map.grid.ctrlWheel); 'fit' = the whole grid on one
// screen, clamped so a cell is never under MIN_K px or over MAX_K px. A drag on the body marks a region on both axes
// (core.map.grid.drag); ↑ ↓ move a row, ← → a cell (core.map.grid.updown).
import { cellKey, type CellState, type GridData, type Line } from './types';

export const NAME_W = 96, HEAD_H = 72, MIN_K = 4, MAX_K = 48, MAX_Z = 12;

export type At = { i: number; j: number };
export type Region = { i0: number; i1: number; j0: number; j1: number };

/** The cell size (px) at zoom z (1 = fit). */
export function cellPx(boxW: number, boxH: number, nRows: number, nCols: number, z = 1): number {
  const fx = (boxW - NAME_W - 4) / Math.max(1, nCols), fy = (boxH - HEAD_H - 4) / Math.max(1, nRows);
  const fit = Math.max(MIN_K, Math.min(MAX_K, Math.min(fx, fy)));
  return Math.max(MIN_K, Math.floor(fit * Math.max(1, Math.min(MAX_Z, z))));
}

/** The cell under a point of the body (px from its top-left), or null outside the grid. */
export function cellAt(x: number, y: number, k: number, nRows: number, nCols: number): At | null {
  const i = Math.floor(y / k), j = Math.floor(x / k);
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
