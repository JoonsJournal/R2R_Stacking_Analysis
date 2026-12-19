import { describe, expect, it } from 'vitest';
import { ciHalf, ciX } from './headPics';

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
});
