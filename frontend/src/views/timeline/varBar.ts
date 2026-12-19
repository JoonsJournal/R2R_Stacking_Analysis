// rc10 #35 · 차례 34 (U-187 · 설비 요약 진단): 'within the equipment's variance' as one 100 % bar — the cells are the answer's
// `variance` shares (제품 모델 · 롤 · bar · never renormalised in the data, the widths share the bar) and a mark over a cell
// for each of the answer's `tests` with p < 0.05 (롤 위치 lives inside the bar cell — between bars of a roll). Nothing reckoned.
export const VAR_KEYS = ['model', 'roll', 'bar'] as const;
export const TEST_CELL: Record<string, string> = { 모델: 'model', 롤: 'roll', '롤 위치': 'bar', bar: 'bar' };
export const SIG_P = 0.05;

export type VarCell = { key: string; v: number; x: number; w: number };
export type VarMark = { part: string; key: string; p: number; x: number };

/** The cells on [0, w] in the fixed order (keys without a number left out · the last one takes the rest) and the p < 0.05
 *  marks at their cell's middle (two marks in one cell side by side). */
export function varBar(variance: Record<string, number | null> | null | undefined,
  tests: { part: string; p: number | null }[] | null | undefined, w: number): { cells: VarCell[]; marks: VarMark[]; sum: number } {
  const have = VAR_KEYS.filter((k) => variance?.[k] != null && Number.isFinite(variance[k] as number) && (variance[k] as number) >= 0)
    .map((k) => ({ key: k as string, v: variance![k] as number }));
  const sum = have.reduce((a, c) => a + c.v, 0);
  let x = 0;
  const cells = have.map((c, i) => {
    const cw = sum <= 0 ? 0 : i === have.length - 1 ? w - x : (c.v / sum) * w, cell = { ...c, x, w: cw };
    x += cw;
    return cell;
  });
  const sig = (tests ?? []).filter((t) => t.p != null && Number.isFinite(t.p) && t.p < SIG_P && cells.some((c) => c.key === TEST_CELL[t.part]));
  const marks = sig.map((t) => {
    const c = cells.find((x) => x.key === TEST_CELL[t.part])!, same = sig.filter((s) => TEST_CELL[s.part] === c.key), j = same.indexOf(t);
    return { part: t.part, key: c.key, p: t.p as number, x: c.x + (c.w * (j + 1)) / (same.length + 1) };
  });
  return { cells, marks, sum };
}
