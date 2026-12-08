// 상자 걸음 1 (S7_rc6_걸음0_상자_능선_밀도 §1 · §7): numpy's linear quantiles · the shape by the count · at most 30 points
// outside · the shared axis · nothing random.
import { describe, expect, it } from 'vitest';
import { boxDomain, OUT_MAX, quantile, shapeOf, stripY, summarize } from './box';

describe('box', () => {
  it('quantiles as numpy (linear)', () => {
    const s = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    // (numpy.quantile(range(1, 11), [.05, .25, .5, .75, .95]) = 1.45 · 3.25 · 5.5 · 7.75 · 9.55)
    expect([0.05, 0.25, 0.5, 0.75, 0.95].map((q) => quantile(s, q))).toEqual([1.45, 3.25, 5.5, 7.75, 9.55].map((v) => expect.closeTo(v, 12)));
    expect(quantile([7], 0.3)).toBe(7);
    expect(Number.isNaN(quantile([], 0.5))).toBe(true);
  });
  it('the shape by the count: few · strip · box', () => {
    expect(shapeOf({ key: 'a', label: 'a', values: [1, 2] }).kind).toBe('few');
    expect(shapeOf({ key: 'a', label: 'a', values: [1, 2, 3, NaN] }).kind).toBe('strip');
    expect(shapeOf({ key: 'a', label: 'a', values: Array.from({ length: 10 }, (_, i) => i) }).kind).toBe('box');
    const sum = summarize([1, 2, 3])!;
    expect(shapeOf({ key: 'a', label: 'a', sum: { ...sum, n: 40 } }).kind).toBe('box'); // (the server's five numbers — its n)
  });
  it('the points outside: the farthest first, at most 30, the rest counted · NG kept', () => {
    const v = [...Array.from({ length: 1000 }, (_, i) => i / 1000), -50, -40, 60];
    const ng = v.map((x) => x === 60), ids = v.map((_, i) => `b${i}`);
    const s = summarize(v, ng, ids)!;
    expect(s.out.length).toBe(OUT_MAX);
    expect(s.outMore).toBe(v.filter((x) => x < s.q05 || x > s.q95).length - OUT_MAX); // (the rest counted)
    expect(s.out.slice(0, 3).map((o) => o.v)).toEqual([60, -50, -40]);
    expect(s.out[0].ng).toBe(true);
    expect(s.out[0].id).toBe('b1002');
  });
  it('one axis for every row: the whiskers (or a strip\'s points) + 5 %', () => {
    const a = shapeOf({ key: 'a', label: 'a', values: Array.from({ length: 21 }, (_, i) => i) }); // q05 1 · q95 19
    const b = shapeOf({ key: 'b', label: 'b', values: [-10, 0, 5] });
    const [lo, hi] = boxDomain([a, b]);
    expect(lo).toBeCloseTo(-10 - 29 * 0.05, 9);
    expect(hi).toBeCloseTo(19 + 29 * 0.05, 9);
  });
  it('the same picture every time (no randomness)', () => {
    expect([0, 1, 2, 3, 4, 5].map((k) => stripY(k, 6, 20))).toEqual([0, 1, 2, 3, 4, 5].map((k) => stripY(k, 6, 20)));
    expect(stripY(0, 1, 20)).toBe(10);
  });
});
