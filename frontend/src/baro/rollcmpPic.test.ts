import { describe, expect, it } from 'vitest';
import { cmpAxis, cmpGroups } from './rollcmpPic';

describe('rollcmpPic (rc10 #25)', () => {
  it('per group: a mean per roll · the middle = sorted[n / 2] · the spread = highest − lowest (the words\' own reckoning)', () => {
    const g = cmpGroups([{ group: 'A', roll: 'r1', ys: [1, 3] }, { group: 'B', roll: 'r9', ys: [5] }, { group: 'A', roll: 'r2', ys: [6] }, { group: 'A', roll: 'r3', ys: [4, 4] }]);
    expect(g.map((x) => x.group)).toEqual(['A', 'B']);
    expect(g[0].means).toEqual([{ roll: 'r1', m: 2 }, { roll: 'r2', m: 6 }, { roll: 'r3', m: 4 }]);
    expect(g[0].mid).toBe(4);
    expect(g[0].spread).toBe(4);
    expect(g[1].mid).toBe(5);
  });
  it('one axis over all groups, padded · one value → ± 1 · none → 0 ~ 1', () => {
    const [lo, hi] = cmpAxis(cmpGroups([{ group: 'A', roll: 'r1', ys: [0] }, { group: 'B', roll: 'r2', ys: [10] }]));
    expect(lo).toBeCloseTo(-0.5); expect(hi).toBeCloseTo(10.5);
    expect(cmpAxis(cmpGroups([{ group: 'A', roll: 'r1', ys: [2] }]))).toEqual([1, 3]);
    expect(cmpAxis([])).toEqual([0, 1]);
  });
});
