import { describe, expect, it } from 'vitest';
import { cellW, moved, twistInk, wiRows } from './wi7Matrix';

const b = (roll: string, g0: string, g1: string, i = 0) => ({ uid: `${roll}-${i}`, roll, grade0: g0, grade1: g1 });

describe('wi7Matrix (걸음 0 판 7 ④ §1)', () => {
  it('raised · lowered · the same', () => {
    expect([moved(b('R', 'C', 'A')), moved(b('R', 'A', 'B')), moved(b('R', 'B', 'B'))]).toEqual([-1, 1, 0]);
  });
  it('rows in roll order · ▲ + ▼ = the off-diagonal of ② · grades now = ①', () => {
    const L = wiRows([b('R1', 'C', 'B', 0), b('R1', 'B', 'B', 1), b('R2', 'A', 'C', 0), b('R2', 'B', 'A', 1), b('R2', 'D', 'D', 2)]);
    expect(L.rows.map((r) => r.roll)).toEqual(['R1', 'R2']);
    expect([L.up, L.down]).toEqual([2, 1]);
    expect(L.now).toEqual({ C: 1, B: 2, A: 1, D: 1 });
    expect(wiRows([b('R1', 'C', 'B'), b('R2', 'A', 'C', 0), b('R2', 'B', 'A', 1)], true).rows[0].roll).toBe('R2');
  });
  it('a cell at least 3 px — a long roll scrolls', () => {
    expect(cellW(656, 56, 20)).toBe(30);
    expect(cellW(656, 56, 206)).toBe(3);
  });
  it('the twist gauge: none faint · the top fifth deepest', () => {
    expect(twistInk(null)).toBe('rgba(127,127,127,0.12)');
    expect(twistInk(95)).toBe('rgba(251,146,60,1.00)');
    expect(twistInk(70)).toBe('rgba(251,146,60,0.65)');
    expect(twistInk(30)).toBe('rgba(150,150,150,0.46)'); // (the lower three fifths grey — 검토 S8-20 G7-1)
  });
});
