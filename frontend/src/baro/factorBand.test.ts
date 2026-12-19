import { describe, expect, it } from 'vitest';
import { bandRange, bandX } from './factorBand';

describe('factorBand (rc10 #28)', () => {
  it('one axis over every value shown · 0 inside · never empty', () => {
    expect(bandRange([{ bar: 3, roll: null, eqm: 1, q25: 0.5, q75: 2 }, { bar: -1, roll: 6, eqm: null, q25: null, q75: null }])).toEqual([-1, 6]);
    expect(bandRange([{ bar: 2, roll: 1, eqm: 1, q25: 1, q75: 1.5 }])).toEqual([0, 2]);
    expect(bandRange([])).toEqual([0, 1]);
  });
  it('x on the axis, clamped', () => {
    expect(bandX(3, [0, 6], 10, 120)).toBe(70);
    expect(bandX(9, [0, 6], 10, 120)).toBe(130);
    expect(bandX(-2, [0, 6], 10, 120)).toBe(10);
  });
});
