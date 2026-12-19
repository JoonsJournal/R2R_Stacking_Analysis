import { describe, expect, it } from 'vitest';
import { colours, pieces, textW } from './m1Factors';

describe('m1Factors (걸음 0 판 8 §4 · 검토 S8-20 G8-1)', () => {
  it('%p = 100 × µm ÷ L · the rest up to 100 − margin · the end = 100 − margin', () => {
    const p = pieces({ factors: [{ key: 'f_twist', um: 4 }, { key: 'f_tilt', um: 2 }], len_um: 40, margin: 75 });
    expect(p.unit).toBe('%p');
    expect(p.ps.map((q) => [q.key, +q.v.toFixed(2)])).toEqual([['f_twist', 10], ['f_tilt', 5], ['rest', 10]]);
    expect(p.total).toBeCloseTo(25);
    expect(p.bad).toBe(false);
  });
  it('rc10 #1: each piece keeps the factor\'s own µm — the folded words\' number (data-um)', () => {
    const p = pieces({ factors: [{ key: 'f_twist', um: 4 }, { key: 'f_tilt', um: -2 }], len_um: 40, margin: 95 });
    expect(p.ps.find((q) => q.key === 'f_twist')?.um).toBe(4);
    expect(p.off.find((q) => q.key === 'f_tilt')?.um).toBe(-2);
    expect(p.ps.find((q) => q.rest)?.um).toBeUndefined();
  });
  it('the giving-back factors are offsets: taking 13.3 − giving 4.5 = 8.8 = 100 − 91.2', () => {
    const p = pieces({ factors: [{ key: 'f_twist', um: 3.8 }, { key: 'f_residual', um: 3.6 }, { key: 'f_scale_drift', um: 5.9 }, { key: 'f_bow', um: -4.5 }], len_um: 100, margin: 91.2 });
    expect(+p.total.toFixed(1)).toBe(8.8);
    expect(+p.off.reduce((a, q) => a + q.v, 0).toFixed(1)).toBe(4.5);
    expect(+(p.span - p.off.reduce((a, q) => a + q.v, 0)).toFixed(1)).toBe(8.8);
  });
  it('factors that cannot add up are said, not stacked', () => {
    const p = pieces({ factors: [{ key: 'f_twist', um: 20 }], len_um: 100, margin: 91.2 });
    expect([p.bad, p.n]).toEqual([true, 1]);
  });
  it('L unknown → µm · one colour per factor · the deciding one orange', () => {
    const p = pieces({ factors: [{ key: 'f_a', um: 3 }], len_um: null, margin: 80 });
    expect([p.unit, p.total]).toEqual(['µm', 3]);
    const c = colours(['f_a', 'f_b', 'rest', 'f_a'], ['f_b']);
    expect(c.get('f_b')).toBe('#fb923c');
    expect(c.size).toBe(3);
  });
  it('a 12 px label width (검토 S8-27b ②): Hangul 12 · others 7', () => {
    expect(textW('간격 추세 2.0')).toBe(4 * 12 + 5 * 7);
  });
});
