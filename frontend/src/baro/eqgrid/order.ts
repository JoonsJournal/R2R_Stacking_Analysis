// 7단계 차례 1 걸음 3 (S7_차례1_걸음0 §5 · 줄여 나가기): the grid's rows · columns — order (name · bad first · roll count) ·
// hide the empty (a line with only 'none' cells — on at first) · hide the short (a line with no cell of a value — an option)
// · find (a part of a name → those lines). Pure: the grid draws what this returns.
import { cellKey, type Cell, type GridData, type Line } from './types';

export type Order = 'name' | 'bad' | 'n' | 'bymodel' | 'byeffect'; // (rc5 #6 · rc8 CompareGrid: 제품 모델끼리 묶기 · 설비 효과 순 — the two grids)
export type View = { order: Order; hideEmpty: boolean; hideShort: boolean; find: string; keepCols?: boolean; /** the rows' place in rc8's equipment effects (설비 순위's order) */ rank?: ReadonlyMap<string, number> }; // (keepCols: the columns in the answer's order — map A's phenomena)
export const VIEW0: View = { order: 'name', hideEmpty: true, hideShort: false, find: '' };

const valued = (c: Cell | undefined) => !!c && (c.state === 'zero' || c.state === 'some');
const any = (c: Cell | undefined) => !!c && c.state !== 'none';

function sortLines(l: Line[], order: Order): Line[] {
  const by = (a: Line, b: Line) => a.id.localeCompare(b.id);
  if (order === 'name') return [...l].sort(by);
  if (order === 'n') return [...l].sort((a, b) => (b.n ?? 0) - (a.n ?? 0) || by(a, b));
  return [...l].sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || by(a, b));
}

/** The rows and columns to draw, in order. */
export function arrange(d: GridData, view: View): { rows: Line[]; cols: Line[] } {
  const keep = (line: Line, other: Line[], asRow: boolean) => {
    const cs = other.map((o) => d.cells[asRow ? cellKey(line.id, o.id) : cellKey(o.id, line.id)]);
    if (view.hideEmpty && !cs.some(any)) return false;
    if (view.hideShort && !cs.some(valued)) return false;
    return true;
  };
  let rows = d.rows.filter((r) => keep(r, d.cols, true));
  let cols = d.cols.filter((c) => keep(c, d.rows, false));
  const f = view.find.trim().toLowerCase();
  if (f) {
    const hit = (l: Line) => l.id.toLowerCase().includes(f);
    if (rows.some(hit)) rows = rows.filter(hit);
    else if (cols.some(hit)) cols = cols.filter(hit);
  }
  if (view.order === 'byeffect' || view.order === 'bymodel') return byModelOrEffect(d, rows, cols, view.order, view.rank);
  return { rows: sortLines(rows, view.order), cols: view.keepCols ? cols : sortLines(cols, view.order) };
}

/** rc8's CompareGrid (rc5 #6): 설비 효과 순 — the rows in the effects' order (none: after, by name) · 제품 모델끼리 묶기 — the columns by how
 *  many rows run them (a value cell), each row under its main column (the one of most bars), by effect within; the columns as
 *  rc8's in both. Pure. */
export function byModelOrEffect(d: GridData, rows: Line[], cols: Line[], order: 'bymodel' | 'byeffect', rank?: ReadonlyMap<string, number>): { rows: Line[]; cols: Line[] } {
  const name = (a: Line, b: Line) => a.id.localeCompare(b.id, undefined, { numeric: true });
  const r = (l: Line) => rank?.get(l.id) ?? 1e9;
  const nRun = (c: Line) => rows.filter((x) => valued(d.cells[cellKey(x.id, c.id)])).length;
  const cs = [...cols].sort((a, b) => nRun(b) - nRun(a) || name(a, b));
  if (order === 'byeffect') return { rows: [...rows].sort((a, b) => r(a) - r(b) || name(a, b)), cols: cs };
  const main = (x: Line) => { let best = -1, n = -1; cs.forEach((c, i) => { const cell = d.cells[cellKey(x.id, c.id)]; if (valued(cell) && (cell!.n ?? 0) > n) { n = cell!.n ?? 0; best = i; } }); return best < 0 ? 1e9 : best; };
  return { rows: [...rows].sort((a, b) => main(a) - main(b) || r(a) - r(b) || name(a, b)), cols: cs };
}
