import { describe, expect, it } from 'vitest';
import { bandSegs, ciHalf, ciRows, ciX, topBars, varParts } from './headPics';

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
  it('#7 the variance shares in one order (설비 · 제품 모델 · 롤 · bar) · missing or empty left out · not renormalised', () => {
    expect(varParts({ bar: 0.2, roll: 0.4, model: 0.15, equipment: 0.25 }).map((x) => x.key)).toEqual(['equipment', 'model', 'roll', 'bar']);
    expect(varParts({ bar: 0.5, model: null, roll: 0.3 })).toEqual([{ key: 'roll', v: 0.3 }, { key: 'bar', v: 0.5 }]);
    expect(varParts(null)).toEqual([]);
  });
  it('#7 the first k of the margin-use ranking on one scale (the largest = w)', () => {
    const b = topBars([{ mean_pp: 3.5 }, { mean_pp: 1.75 }, { mean_pp: 0.7 }, { mean_pp: 0.5 }], 3, 120);
    expect(b.map((x) => Math.round(x.w * 1e6) / 1e6)).toEqual([120, 60, 24]);
    expect(topBars([], 3, 120)).toEqual([]);
  });
});

describe('ciRows (rc10 #17)', () => {
  it('one axis centred on 0 for all rows · ● at diff · ends at lo ~ hi', () => {
    const r = ciRows([{ diff: 1, lo: 0.5, hi: 1.5 }, { diff: -0.5, lo: -0.9, hi: -0.1 }], 0, 200);
    expect(r.m).toBeCloseTo(1.5 * 1.08, 9);
    expect(r.zero).toBeCloseTo(100, 9);
    expect(r.rows[0].cx).toBeCloseTo(100 + (1 / r.m) * 100, 9);
    expect(r.rows[1].x1).toBeCloseTo(100 - (0.9 / r.m) * 100, 9);
    expect(r.rows[1].x2).toBeLessThan(100);
  });
});
