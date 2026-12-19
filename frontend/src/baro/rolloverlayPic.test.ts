import { describe, expect, it } from 'vitest';
import { farBars, groupLayerN } from './rolloverlayPic';

describe('rolloverlayPic (rc10 #26)', () => {
  it('the farthest k, largest first, on one scale (the largest = w)', () => {
    const b = farBars([{ id: 'a', dev: 1 }, { id: 'b', dev: 4 }, { id: 'c', dev: 2 }, { id: 'd', dev: NaN }], 2, 100);
    expect(b.map((x) => [x.id, x.w])).toEqual([['b', 100], ['c', 50]]);
    expect(farBars([], 5, 100)).toEqual([]);
  });
  it('a group\'s layers: the longest bar over the rows · 0 when the group is absent', () => {
    const rows = [{ groups: [{ key: 'A', bars: [{ v: [1, 2] }, { v: [1, 2, 3] }] }] }, { groups: [{ key: 'A', bars: [{ v: [1] }] }, { key: 'B', bars: [{ v: [1, 2, 3, 4] }] }] }];
    expect(groupLayerN(rows, 'A')).toBe(3);
    expect(groupLayerN(rows, 'B')).toBe(4);
    expect(groupLayerN(rows, 'C')).toBe(0);
  });
});
