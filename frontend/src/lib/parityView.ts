// Parity view (D2 2.8): with 홀수층 / 짝수층 chosen only that parity's layers are shown — the indices are
// computed from them as before; the pictures hide the others (④ 3D keeps their slots empty, the profiles
// draw that parity's points, the ③ layer heatmap redraws with only those rows). [나머지 층 흐리게 겹치기]
// (analysis setting ghost) brings the others back faint on ④. Pure helpers, unit-tested.
import type { Parity } from './analysisSettings';

/** Array indices of the shown layers (all of them for 전체), from the odd column (D4). */
export function visibleIdx(odd: ArrayLike<boolean>, parity: Parity): number[] {
  const out: number[] = [];
  for (let i = 0; i < odd.length; i++) if (parity === 'all' || odd[i] === (parity === 'odd')) out.push(i);
  return out;
}

/** The shown layer nearest to array index k by layer number (a tie goes to the lower layer); k itself when shown;
 *  null when nothing is shown. */
export function nearestVisible(vis: number[], k: number, layerIdx: ArrayLike<number>): number | null {
  if (!vis.length) return null;
  let best = vis[0];
  for (const i of vis) {
    const d = Math.abs(layerIdx[i] - layerIdx[k]), db = Math.abs(layerIdx[best] - layerIdx[k]);
    if (d < db || (d === db && layerIdx[i] < layerIdx[best])) best = i;
  }
  return best;
}

/** Position of array index k among the shown layers (its nearest shown one when hidden). */
export function visiblePos(vis: number[], k: number, layerIdx: ArrayLike<number>): number {
  const j = vis.indexOf(k);
  if (j >= 0) return j;
  const n = nearestVisible(vis, k, layerIdx);
  return n == null ? 0 : vis.indexOf(n);
}

/** Move `step` shown layers from k (stops at the ends); from nothing selected, ↑ starts at the first shown layer and
 *  ↓ at the last. */
export function stepVisible(vis: number[], k: number | null, step: number, layerIdx: ArrayLike<number>): number | null {
  if (!vis.length) return null;
  if (k == null) return step > 0 ? vis[0] : vis[vis.length - 1];
  const j = visiblePos(vis, k, layerIdx);
  return vis[Math.max(0, Math.min(vis.length - 1, j + step))];
}

/** ③ layer heatmap rows: the layer numbers of the chosen parity over the selected rolls (ascending; 1…L for 전체).
 *  `odd[b][j]` = parity of layer number j+1 of bar b (null where the bar has no such layer). */
export function heatRows(odd: (ArrayLike<boolean | null> | undefined)[], L: number, parity: Parity): number[] {
  if (parity === 'all') return Array.from({ length: L }, (_, j) => j + 1);
  const want = parity === 'odd';
  const rows: number[] = [];
  for (let j = 0; j < L; j++) if (odd.some((o) => o != null && j < o.length && o[j] === want)) rows.push(j + 1);
  return rows;
}

/** Axis labels of a row list: the first, middle and last shown layer numbers. */
export function rowTicks(rows: number[]): [number, number, number] | null {
  if (!rows.length) return null;
  return [rows[rows.length - 1], rows[Math.floor((rows.length - 1) / 2)], rows[0]];
}
