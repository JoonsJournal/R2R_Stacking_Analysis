import { describe, expect, it } from 'vitest';
import { candGeom, checkRows, px } from './checkFirst';

describe('checkFirst (rc10 #5)', () => {
  it('the candidates\' own numbers: p · range · ✔ ✘ counts', () => {
    const r = checkRows([{ id: 'a', p: 0.4, range_p: [0.2, 0.6], support: ['T1', 'T2'], oppose: ['T5'] }, { id: 'b', p: 0.1, support: [], oppose: [] }]);
    expect(r).toEqual([{ id: 'a', p: 0.4, lo: 0.2, hi: 0.6, sup: 2, opp: 1 }, { id: 'b', p: 0.1, lo: null, hi: null, sup: 0, opp: 0 }]);
  });
  it('px clamps to the bar', () => {
    expect(px(0.5, 100)).toBe(50);
    expect(px(1.3, 100)).toBe(100);
    expect(px(-0.1, 100)).toBe(0);
  });
  it('candGeom: ● at p · whisker ends at the range (ordered) · none without range numbers', () => {
    expect(candGeom(0.35, [0.2, 0.5], 80)).toEqual({ dot: 28, lo: 16, hi: 40 });
    expect(candGeom(0.35, [0.5, 0.2], 80)).toEqual({ dot: 28, lo: 16, hi: 40 });
    expect(candGeom(0.35, undefined, 80)).toEqual({ dot: 28, lo: null, hi: null });
  });
});
