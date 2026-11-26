// U-133 · review S5-14 §3: a matrix cell's tooltip says the bar's dummy layers — where they are counted (the roll's
// cumulative layers) and not (grades · sums), and how they are drawn on that axis; a bar without them says nothing more.
import { describe, expect, it } from 'vitest';
import { demoMatrix } from './demo';
import { cellTip } from './matrixUtil';

describe('the dummy layers in a matrix cell', () => {
  for (const mode of ['cum', 'bar'] as const) {
    it(`[${mode}] says n and where it is counted · a bar without dummies the same as before`, () => {
      const m = demoMatrix('2x8', mode);
      const plain = cellTip(m, 0);
      const withD = { ...m, cells: { ...m.cells, dummy: m.cells.uid.map((_, i) => (i === 0 ? 5 : 0)) } };
      const tip = cellTip(withD, 0);
      expect(tip.filter((l) => l.startsWith('더미 '))).toEqual([
        `더미 5층 — 먼저 쌓음${mode === 'cum' ? ' (칸 앞의 빗금 띠)' : ' (왼쪽 아래 □)'} · 누적 층수에만 넣음 · 등급 · 집계에는 넣지 않음`]);
      expect(cellTip(withD, 1)).toEqual(cellTip(m, 1));
      expect(tip.filter((l) => !l.startsWith('더미 '))).toEqual(plain);
    });
  }
});
