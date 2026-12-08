// 밀도 걸음 2: the 1D curve's area is 1 and its top near the middle · under 30 values none · the 2D counts add up · the log strength.
import { describe, expect, it } from 'vitest';
import { grid2d, kde1d, sparse, strength } from './density';

describe('density', () => {
  it('1D: area 1 · the top at the middle of a symmetric sample · under 30 values or no spread: none', () => {
    const v = Array.from({ length: 101 }, (_, i) => Math.sin(i) * 0 + (i - 50) / 10); // (−5 … 5, even)
    const k = kde1d(v)!;
    const dx = k.x[1] - k.x[0], area = k.y.reduce((s, q, i) => s + (i ? ((q + k.y[i - 1]) / 2) * dx : 0), 0);
    expect(area).toBeCloseTo(1, 6);
    expect(Math.abs(k.x[k.y.indexOf(Math.max(...k.y))])).toBeLessThan(0.2);
    expect(kde1d(v.slice(0, 29))).toBeNull();
    expect(kde1d(new Array(40).fill(3))).toBeNull();
  });
  it('2D: the cells add up to the points inside · a point outside is not counted · strength 0 … 1 on a log scale', () => {
    const pts: [number, number][] = [[0, 0], [0.01, 0.01], [1, 1], [2, 2]];
    const g = grid2d(pts, 0, 1, 0, 1, 4, 4);
    expect([g.inside, g.max, g.n.flat().reduce((a, b) => a + b, 0)]).toEqual([3, 2, 3]);
    expect([strength(0, 9), strength(9, 9), strength(1, 9) < strength(3, 9)]).toEqual([0, 1, true]);
    expect(sparse(pts, 0, 1, 0, 1)).toEqual([false, false, true, true]);
  });
});
