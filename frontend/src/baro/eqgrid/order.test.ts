import { describe, expect, it } from 'vitest';
import { byModelOrEffect } from './order';
describe('rc5 #6 — rc8 CompareGrid\'s two orders (pure)', () => {
  const L = (id: string) => ({ id });
  const d = { rows: ['E1', 'E2', 'E3'].map(L), cols: ['M1', 'M2'].map(L), cells: {
    'E1|M2': { state: 'some', n: 9, v: 1 }, 'E2|M1': { state: 'some', n: 5, v: 1 }, 'E2|M2': { state: 'some', n: 1, v: 1 }, 'E3|M1': { state: 'some', n: 7, v: 1 } } } as unknown as Parameters<typeof byModelOrEffect>[0];
  const rank = new Map([['E3', 0], ['E1', 1], ['E2', 2]]);
  it('설비 효과 순: the effects\' order · 제품 모델끼리 묶기: under the main model (the columns by how many run them), by effect within', () => {
    expect(byModelOrEffect(d, d.rows, d.cols, 'byeffect', rank).rows.map((r) => r.id)).toEqual(['E3', 'E1', 'E2']);
    const g = byModelOrEffect(d, d.rows, d.cols, 'bymodel', rank);
    expect([g.cols.map((c) => c.id), g.rows.map((r) => r.id)]).toEqual([['M1', 'M2'], ['E3', 'E2', 'E1']]);
  });
});
