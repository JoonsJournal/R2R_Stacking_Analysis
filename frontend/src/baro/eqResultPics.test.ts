import { describe, expect, it } from 'vitest';
import { mapHi, phRows } from './eqResultPics';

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
});
