// 7단계 차례 1 걸음 3 (S7_차례1_걸음3_걸음0 §2): the map's answer as the grid takes it (backend eqview/maps · api).
export type CellState = 'none' | 'pending' | 'short' | 'zero' | 'some';
export type Cell = { state: CellState; n: number; seen?: number; hit?: number; v?: number; lo?: number; hi?: number; trend?: boolean };
export type Line = { id: string; label?: string; n?: number; seen?: number; hit?: number; v?: number | null; rows?: number; any?: number }; // (label: the head's words — the id when none · rows · any: map A's rolls read · with any phenomenon)
export type GridData = { rows: Line[]; cols: Line[]; cells: Record<string, Cell> };
export const cellKey = (row: string, col: string) => `${row}|${col}`;
