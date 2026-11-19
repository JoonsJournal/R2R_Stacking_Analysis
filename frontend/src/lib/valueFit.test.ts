import { describe, expect, it } from 'vitest';
import { fitDomain, minMax } from './valueFit';
import { columnValues, fitRow, maValue, visibleValues, type RowData } from './visibleValues';

describe('RC6 10.1 F1–F6: fitDomain', () => {
  it('F1 −3 … 7 → [−4.25, 8.25]', () => expect(fitDomain(-3, 7)).toEqual([-4.25, 8.25]));
  it('F2 4 … 7 → [3.625, 7.375]', () => expect(fitDomain(4, 7)).toEqual([3.625, 7.375]));
  it('F3 all 5, the narrowest span 2 µm → [3.75, 6.25]', () => expect(fitDomain(5, 5, { minSpan: 2 })).toEqual([3.75, 6.25]));
  it('F4 no value → null (the axis stays)', () => {
    const m = minMax([]);
    expect(m.n).toBe(0);
    expect(fitDomain(m.min, m.max)).toBeNull();
  });
  it('F5 null · NaN left out', () => {
    const m = minMax([null, -3, Number.NaN, 7, undefined]);
    expect([m.min, m.max, m.n]).toEqual([-3, 7, 2]);
    expect(fitDomain(m.min, m.max)).toEqual([-4.25, 8.25]);
  });
  it('F6 fill 0.9 → the values fill 90 %', () => {
    const [a, b] = fitDomain(-3, 7, { fill: 0.9 })!;
    expect(10 / (b - a)).toBeCloseTo(0.9, 10);
    expect((a + b) / 2).toBe(2);
  });
  it('V21 the ends are the computed values (never widened to round numbers)', () => {
    const [a, b] = fitDomain(0.123, 4.567)!;
    expect(a).toBeCloseTo(0.123 - (4.444 / 0.8 - 4.444) / 2, 12);
    expect(b).toBeCloseTo(4.567 + (4.444 / 0.8 - 4.444) / 2, 12);
  });
});

// the document's bar: odd layers 4 … 7, even layers −3 … 0 (10.1 V1–V3)
const odd = Array.from({ length: 20 }, (_, k) => k % 2 === 0); // layer 1 = column 0 = odd
const v = odd.map((o, k) => { const j = Math.floor(k / 2); return o ? 4 + (3 * j) / 9 : -3 + (3 * j) / 9; }); // odd 4 … 7, even −3 … 0
const row: RowData = { v, ma: v };
const all = () => true;

describe('visibleValues — one place for the shown values', () => {
  it('V1 전체: every layer; the axis [−4.25, 8.25]', () => {
    const f = fitRow(row, 'all', odd, all)!;
    expect(f.vis.n).toBe(20);
    expect(f.domain[0]).toBeCloseTo(-4.25, 10);
    expect(f.domain[1]).toBeCloseTo(8.25, 10);
  });
  it('V2 · V3 홀수층 / 짝수층: that parity only, the other parity none', () => {
    const o = fitRow(row, 'odd', odd, all)!, e = fitRow(row, 'even', odd, all)!;
    expect(o.vis.n).toBe(10);
    expect(o.domain).toEqual([3.625, 7.375]);
    expect(e.vis.n).toBe(10);
    expect(e.domain[0]).toBeCloseTo(-3.375, 10);
    expect(e.domain[1]).toBeCloseTo(0.375, 10);
    expect(odd.filter((x, k) => !x && columnValues(row, k, 'odd', odd)).length).toBe(0);
  });
  it('V4 the shown span only', () => {
    const half = visibleValues(row, 'all', odd, (k) => k < 10);
    expect([half.first, half.last, half.n]).toEqual([0, 9, 10]);
  });
  it('thinned: a column\'s odd and even min … max stay apart (C6)', () => {
    const t: RowData = { lo: [-3, -2], hi: [7, 6], lo_odd: [4, 5], hi_odd: [7, 6], lo_even: [-3, -2], hi_even: [0, -1], ma: [2, 2], ma_odd: [5, 5.5], ma_even: [-1.5, -1.5] };
    const fake = [false, false]; // (a thinned column's own odd flag means nothing)
    expect(visibleValues(t, 'odd', fake, all)).toMatchObject({ min: 4, max: 7, n: 4 });
    expect(visibleValues(t, 'even', fake, all)).toMatchObject({ min: -3, max: 0, n: 4 });
    expect(visibleValues(t, 'all', fake, all)).toMatchObject({ min: -3, max: 7 });
    expect(maValue(t, 1, 'odd', fake)).toBe(5.5);
    expect(maValue(t, 1, 'even', fake)).toBe(-1.5);
  });
  it('the moving average of a layer belongs to its parity only (not thinned)', () => {
    expect(maValue(row, 0, 'odd', odd)).toBe(v[0]);
    expect(maValue(row, 0, 'even', odd)).toBeNull();
  });
  it('trim: 1–99 % instead of min … max', () => {
    const many = Array.from({ length: 200 }, (_, k) => (k === 0 ? 1000 : k % 10));
    const r = visibleValues({ v: many }, 'all', many.map(() => true), all, true);
    expect(r.max).toBeLessThan(1000);
  });
});
