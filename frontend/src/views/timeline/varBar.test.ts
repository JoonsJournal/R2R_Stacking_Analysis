import { describe, expect, it } from 'vitest';
import { varBar } from './varBar';

describe('varBar (rc10 #35)', () => {
  it('cells = the variance shares in order, filling the width', () => {
    const r = varBar({ model: 0.6, roll: 0.03, bar: 0.37 }, [], 240);
    expect(r.cells.map((c) => c.key)).toEqual(['model', 'roll', 'bar']);
    expect(r.cells[0].w).toBeCloseTo(144, 6);
    expect(r.cells[2].x + r.cells[2].w).toBeCloseTo(240, 6);
    expect(r.sum).toBeCloseTo(1, 9);
    expect(varBar(null, null, 240).cells).toEqual([]);
  });
  it('a mark for each test with p < 0.05 — 롤 위치 on the bar cell · none for p null or ≥ 0.05', () => {
    const r = varBar({ model: 0.5, roll: 0.1, bar: 0.4 }, [
      { part: '모델', p: 1e-9 }, { part: '롤', p: 0.2 }, { part: '롤 위치', p: 0.01 }, { part: 'bar', p: null }], 200);
    expect(r.marks.map((m) => [m.part, m.key])).toEqual([['모델', 'model'], ['롤 위치', 'bar']]);
    expect(r.marks[0].x).toBeCloseTo(50, 6);
    expect(r.marks[1].x).toBeCloseTo(120 + 40, 6);
  });
});
