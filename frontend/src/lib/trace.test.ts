// §C 자취 부품: the plate's fills — what went out (actual \ design) and what it left (design \ actual).
import { describe, expect, it } from 'vitest';
import { minus } from './trace';

const area = (rs: { w: number; h: number }[]) => rs.reduce((s, r) => s + r.w * r.h, 0);

describe('minus (the plate fills)', () => {
  it('a move up: a strip above out · a strip below left', () => {
    const base = { x: 0, y: 0, w: 56, h: 56 }, act = { x: 0, y: -10, w: 56, h: 56 };
    expect(minus(act, base)).toEqual([{ x: 0, y: -10, w: 56, h: 10 }]);
    expect(minus(base, act)).toEqual([{ x: 0, y: 46, w: 56, h: 10 }]);
  });
  it('a growth across: two side strips out · nothing left', () => {
    const base = { x: 0, y: 0, w: 56, h: 56 }, act = { x: -4, y: 0, w: 64, h: 56 };
    expect(area(minus(act, base))).toBeCloseTo(8 * 56);
    expect(minus(base, act)).toEqual([]);
  });
  it('grown across and shrunk up and down: both kinds', () => {
    const base = { x: 0, y: 0, w: 56, h: 56 }, act = { x: -4, y: 3, w: 64, h: 50 };
    expect(area(minus(act, base))).toBeCloseTo(8 * 50);
    expect(area(minus(base, act))).toBeCloseTo(56 * 6);
  });
  it('apart: the whole box', () => {
    expect(minus({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 10, h: 10 })).toEqual([{ x: 0, y: 0, w: 10, h: 10 }]);
  });
});
