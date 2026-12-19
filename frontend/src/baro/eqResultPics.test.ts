import { describe, expect, it } from 'vitest';
import { apartCounts, ctlScale, gaugeFrac, gridStrip, levelSegs, mapHi, paretoGeo, phRows, pickBar, splitHalves, topBars } from './eqResultPics';

describe('eqResultPics (rc10 차례 23 ~)', () => {
  it('#19 per phenomenon: the equipment it came out in · the highest (first on a tie) · the column counted by state', () => {
    const rows = [{ id: 'A' }, { id: 'B' }, { id: 'C' }], cols = [{ id: 'settle' }, { id: 'jig' }];
    const cells = { 'A|settle': { state: 'some', v: 0.2 }, 'B|settle': { state: 'some', v: 0.4 }, 'C|settle': { state: 'some', v: 0.4 },
      'A|jig': { state: 'zero', v: 0 }, 'B|jig': { state: 'short' }, 'C|jig': { state: 'pending' } };
    const r = phRows(rows, cols, cells);
    expect(r[0]).toEqual({ ph: 'settle', n: 3, top: { eq: 'B', v: 0.4 }, st: [3, 0, 0, 0, 0] });
    expect(r[1]).toEqual({ ph: 'jig', n: 0, top: null, st: [0, 1, 1, 1, 0] });
  });
  it('#19 the scale end = the map legend\'s (the largest value · never under 10 %)', () => {
    expect(mapHi({ a: { v: 0.35 }, b: { v: null }, c: {} })).toBe(0.35);
    expect(mapHi({ a: { v: 0.02 } })).toBe(0.1);
  });
  it('#23 the control strip: even steps in the roll order · the values and limits inside with a margin', () => {
    const s = ctlScale(3, [1, 3, null, 2], 10, 100, 0, 50);
    expect([s.x(0), s.x(1), s.x(2)]).toEqual([10, 60, 110]);
    expect(s.lo).toBeCloseTo(0.9); expect(s.hi).toBeCloseTo(3.1);
    expect(s.y(s.lo)).toBeCloseTo(50); expect(s.y(s.hi)).toBeCloseTo(0);
    expect(ctlScale(1, [2, 2], 0, 100, 0, 10).x(0)).toBe(50);
  });
  it('#15 the small Pareto: columns by share ÷ the largest · the running line on 0 ~ 100 % · the 80 % line', () => {
    const g = paretoGeo([{ share: 50, cum: 50 }, { share: 30, cum: 80 }, { share: 20, cum: 100 }], 0, 90, 10, 100);
    expect(g.bw).toBe(30);
    expect(g.bars.map((b) => b.h)).toEqual([100, 60, 40]);
    expect(g.bars[1].x).toBeCloseTo(34.5);
    expect(g.cum.map((c) => c.y)).toEqual([60, 30, 10]);
    expect(g.y80).toBe(30);
    expect(paretoGeo([], 0, 90, 0, 10).bars).toEqual([]);
  });
  it('#16 per factor the equipment told apart below · above (the interval off 0) · halves on one scale', () => {
    const apart = (c: { ci_lo: number; ci_hi: number }) => !(c.ci_lo < 0 && c.ci_hi > 0);
    const cells = { 'A|f1': { diff_pp: -2, ci_lo: -3, ci_hi: -1 }, 'B|f1': { diff_pp: 1, ci_lo: -0.5, ci_hi: 2 }, 'C|f1': { diff_pp: 0, ci_lo: 0, ci_hi: 0.4 },
      'A|f2': { diff_pp: 3, ci_lo: 1, ci_hi: 5 } };
    const n = apartCounts(['A', 'B', 'C'], [{ factor: 'f1' }, { factor: 'f2' }], cells, apart);
    expect(n).toEqual([{ lo: 1, hi: 1 }, { lo: 0, hi: 1 }]);
    expect(splitHalves([{ lo: 4, hi: 1 }, { lo: 0, hi: 2 }], 60)).toEqual([{ lo: 60, hi: 15 }, { lo: 0, hi: 30 }]);
    expect(splitHalves([{ lo: 0, hi: 0 }], 60)).toEqual([{ lo: 0, hi: 0 }]);
  });
  it('#18 an index\'s four shares as one 100 % bar · the largest marked (the first on a tie)', () => {
    const s = levelSegs([20, 50, 20, 10], 200);
    expect(s.map((x) => [x.x, x.w, x.big])).toEqual([[0, 40, false], [40, 100, true], [140, 40, false], [180, 20, false]]);
    expect(levelSegs([30, 30, 40, 0], 100).map((x) => x.big)).toEqual([false, false, true, false]);
    expect(levelSegs([40, 40, 10, 10], 100).map((x) => x.big)).toEqual([true, false, false, false]);
  });
  it('#20 the told cells on one dot strip — ends = the lowest ~ the highest (the words\' sort: stable on a tie)', () => {
    const g = gridStrip([{ k: 'A|m', v: 0.2 }, { k: 'B|m', v: 0.6 }, { k: 'C|m', v: 0.6 }, { k: 'D|m', v: 0.1 }, { k: 'E|m', v: 0.1 }], 10, 100);
    expect(g.hi).toEqual({ k: 'B|m', v: 0.6 });
    expect(g.lo).toEqual({ k: 'E|m', v: 0.1 });
    expect(g.x(0.1)).toBe(10); expect(g.x(0.6)).toBe(110); expect(g.x(0.35)).toBeCloseTo(60);
    const one = gridStrip([{ k: 'A|m', v: 3 }], 0, 80);
    expect(one.hi?.k).toBe('A|m'); expect(one.x(3)).toBe(40);
    expect(gridStrip([], 0, 80).hi).toBeNull();
  });
  it('#22 gauge a / b · the largest n on one scale (stable on a tie)', () => {
    expect(gaugeFrac(3, 12)).toBe(0.25); expect(gaugeFrac(5, 0)).toBe(0); expect(gaugeFrac(13, 12)).toBe(1);
    const t = topBars([{ k: 'a', v: 2 }, { k: 'b', v: 8 }, { k: 'c', v: 4 }, { k: 'd', v: 4 }, { k: 'e', v: 1 }], (x) => x.v, 4, 80);
    expect(t.map((x) => [x.x.k, x.len])).toEqual([['b', 80], ['c', 40], ['d', 40], ['a', 20]]);
    expect(topBars([], (x: number) => x, 4, 80)).toEqual([]);
  });
  it('N5 pickBar: v on the map scale end · ≥ 1 px above 0 · clamped', () => {
    expect(pickBar(0.05, 0.2, 40)).toEqual({ len: 10, f: 0.25 });
    expect(pickBar(0.001, 0.5, 40)).toEqual({ len: 1, f: 0.002 });
    expect(pickBar(0, 0.5, 40)).toEqual({ len: 0, f: 0 });
    expect(pickBar(0.9, 0.5, 40)).toEqual({ len: 40, f: 1 });
  });
});
