import { describe, expect, it } from 'vitest';
import { boxHalf, boxScale, outside, pointGrade, ratePct } from './marginBox';

describe('margin boxes', () => {
  it('half widths on the stacking axes: Y → x = W, y = L; X → x = L, y = W; none without L / W or an axis', () => {
    expect(boxHalf('Y', 120, 100)).toEqual([100, 120]);
    expect(boxHalf('X', 150, 110)).toEqual([150, 110]);
    expect(boxHalf(null, 120, 100)).toBeNull();
    expect(boxHalf('Y', null, 100)).toBeNull();
    expect(boxHalf('Y', 0, 100)).toBeNull();
  });
  it('the arrow on the box edge = 0 %, outside = below 0 % (thick border)', () => {
    expect(ratePct(0, 120)).toBe(100);
    expect(ratePct(-120, 120)).toBe(0);
    expect(ratePct(132, 120)).toBeCloseTo(-10);
    expect(outside([99, 119], [100, 120])).toBe(false);
    expect(outside([100, 120], [100, 120])).toBe(false);
    expect(outside([0, 121], [100, 120])).toBe(true);
  });
  it('the fill grade = min(L %, W %) against A / B / C — below C is D, also below 0 % (outside the box: its own border)', () => {
    expect(pointGrade(98, 93, 97, 94, 90)).toEqual({ min: 93, grade: 'C' });
    expect(pointGrade(97, 99, 97, 94, 90)).toEqual({ min: 97, grade: 'A' });
    expect(pointGrade(-1, 99, 97, 94, 90)).toEqual({ min: -1, grade: 'D' });
    expect(pointGrade(null, 95, 97, 94, 90)).toEqual({ min: 95, grade: 'B' });
    expect(pointGrade(null, null, 97, 94, 90)).toEqual({ min: null, grade: null });
  });
  it('one exaggeration for boxes and arrows: the biggest fills the share; ×n against the design drawing', () => {
    const s = boxScale(120, 5, 70, 5000, 28); // 28 px for 120 µm; design 70 px = 5000 µm
    expect(s.pxPerUm).toBeCloseTo(28 / 120);
    expect(s.times).toBe(17); // (28 / 120) / (70 / 5000) = 16.67 → 2 significant digits
    expect(boxScale(10, 40, 70, 5000, 28).pxPerUm).toBeCloseTo(28 / 40); // a long arrow sets it
  });
});
