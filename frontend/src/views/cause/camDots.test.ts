import { describe, expect, it } from 'vitest';
import { noiseTop, offsetSpan, offsetsOf } from './camDots';

describe('camDots (rc10 #36)', () => {
  const so = [[1, 0, 0, 0, 10, 0, 0, 0], [3, 0, 0, 0, null, 0, 0, 0], [2, 0, 0, 0, 14, 0, 0, 0]];
  it("a camera · axis column of the start offsets (X = c · Y = c + 4) · nulls left out", () => {
    expect(offsetsOf(so, 0, 0)).toEqual([{ i: 0, v: 1 }, { i: 1, v: 3 }, { i: 2, v: 2 }]);
    expect(offsetsOf(so, 0, 1)).toEqual([{ i: 0, v: 10 }, { i: 2, v: 14 }]);
  });
  it('one µm scale (the largest distance from a column middle) · the shake top ≥ 2', () => {
    expect(offsetSpan(so, 4)).toBe(2);
    expect(offsetSpan([[0, 0, 0, 0, 0, 0, 0, 0]], 4)).toBe(1);
    expect(noiseTop([1, 0.9, null, 3.2])).toBe(3.2);
    expect(noiseTop(null)).toBe(2);
  });
});
