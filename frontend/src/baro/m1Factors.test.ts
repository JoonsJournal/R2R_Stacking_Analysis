import { describe, expect, it } from 'vitest';
import { colours, pieces } from './m1Factors';

describe('m1Factors (걸음 0 판 8 §4)', () => {
  it('%p = 100 × µm ÷ L · the rest up to 100 − margin · the sum = 100 − margin', () => {
    const p = pieces({ factors: [{ key: 'f_twist', um: 4 }, { key: 'f_tilt', um: 2 }, { key: 'f_x', um: -1 }], len_um: 40, margin: 75 });
    expect(p.unit).toBe('%p');
    expect(p.ps.map((q) => [q.key, +q.v.toFixed(2)])).toEqual([['f_twist', 10], ['f_tilt', 5], ['rest', 10]]);
    expect(p.total).toBeCloseTo(25);
  });
  it('L unknown → µm as they are · one colour per factor · the deciding one orange', () => {
    const p = pieces({ factors: [{ key: 'f_a', um: 3 }], len_um: null, margin: 80 });
    expect([p.unit, p.total]).toEqual(['µm', 3]);
    const c = colours(['f_a', 'f_b', 'rest', 'f_a'], ['f_b']);
    expect(c.get('f_b')).toBe('#fb923c');
    expect(c.size).toBe(3);
  });
});
