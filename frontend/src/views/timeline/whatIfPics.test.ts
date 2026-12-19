import { describe, expect, it } from 'vitest';
import { gainBars, wiTop, wiX } from './whatIfPics';

describe('whatIfPics (rc10 N2)', () => {
  it('the axis end holds every value · x on it', () => {
    expect(wiTop([0.04, 0.034, null])).toBe(0.1);
    expect(wiTop([0.3, 0.12])).toBe(0.5);
    expect(wiTop([0.1])).toBe(0.1);
    expect(wiTop([0.8, 1.2])).toBe(1);
    expect(wiX(0.05, 0.1, 10, 200)).toBeCloseTo(110, 9);
    expect(wiX(2, 0.1, 10, 200)).toBe(210);
  });
  it('gain bars on the largest gain · all zero → no length', () => {
    expect(gainBars([{ gain_pp: 18 }, { gain_pp: 4.5 }, { gain_pp: -1 }], 120).map((f) => f.len)).toEqual([120, 30, 0]);
    expect(gainBars([{ gain_pp: 0 }, { gain_pp: 0 }], 120).map((f) => f.len)).toEqual([0, 0]);
    expect(gainBars(null, 120)).toEqual([]);
  });
});
