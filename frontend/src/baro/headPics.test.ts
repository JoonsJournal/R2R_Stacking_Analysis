import { describe, expect, it } from 'vitest';
import { bandSegs, ciHalf, ciX } from './headPics';

describe('headPics (rc10 차례 13 ~ 17)', () => {
  it('#8 an axis centred on 0 holding the effect and the CI ends · never empty', () => {
    expect(ciHalf([0.5, -0.75, 1.9])).toBeCloseTo(1.9 * 1.08);
    expect(ciHalf([-3, null, 1])).toBeCloseTo(3 * 1.08);
    expect(ciHalf([null, undefined, NaN])).toBe(1);
  });
  it('#8 x on −m ~ +m, clamped · 0 in the middle', () => {
    expect(ciX(0, 2, 10, 200)).toBe(110);
    expect(ciX(2, 2, 10, 200)).toBe(210);
    expect(ciX(-5, 2, 10, 200)).toBe(10);
  });
  it('#4 · #21 a stacked bar: parts by share in order · empty states take 0 · they add up to w', () => {
    expect(bandSegs([1, 0, 3], 200)).toEqual([{ x: 0, w: 50 }, { x: 50, w: 0 }, { x: 50, w: 150 }]);
    expect(bandSegs([0, 0], 200)).toEqual([{ x: 0, w: 0 }, { x: 0, w: 0 }]);
    const s = bandSegs([1, 1, 1], 200);
    expect(s[2].x + s[2].w).toBeCloseTo(200);
  });
});
