import { describe, expect, it } from 'vitest';
import { gridLines } from './gridLines';

describe('the value axis grid (U-141 ②)', () => {
  it('자동: a 1 · 2 · 5 step giving 4 ~ 6 lines · the same width → the same step · a narrower axis → a smaller step', () => {
    const a = gridLines(-12, 31, 'auto'), b = gridLines(100, 143, 'auto'), z = gridLines(0, 8, 'auto');
    expect([1, 2, 5, 10].some((m) => [0.1, 1, 10, 100].some((p) => Math.abs(a.step - m * p) < 1e-9))).toBe(true);
    expect(a.vals.length).toBeGreaterThanOrEqual(4); expect(a.vals.length).toBeLessThanOrEqual(7);
    expect(b.step).toBe(a.step);
    expect(z.step).toBeLessThan(a.step);
  });
  it('a step given: that step · none: no lines', () => {
    expect(gridLines(-12, 31, 5)).toEqual({ step: 5, vals: [-10, -5, 0, 5, 10, 15, 20, 25, 30] });
    expect(gridLines(-12, 31, null).vals).toEqual([]);
  });
});
