import { describe, expect, it } from 'vitest';
import { median, repSize, scaleLens } from './partcmpPic';

describe('partcmpPic (rc10 #27)', () => {
  it('the words\' numbers: median (index ⌊n / 2⌋) · the repeat span · one scale', () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(3);
    expect(median([null])).toBeNaN();
    expect(repSize([[1, -2, null], [5, 0]])).toBe(7);
    expect(repSize([[null]])).toBeNaN();
    expect(scaleLens([2, 8, NaN, 4], 80)).toEqual([20, 80, 0, 40]);
    expect(scaleLens([0, NaN], 80)).toEqual([0, 0]);
  });
});
