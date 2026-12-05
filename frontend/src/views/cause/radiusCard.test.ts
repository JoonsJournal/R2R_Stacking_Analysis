// 걸음 0 S7 변하는 모양 §A-2: the card's rolls — found (a way other than none · 8 bars) · core-relative (the last three bars at 0) ·
// the representative at the middle |dx| + |dy| · the stacked layers across when cum fits, else the bar order.
import { describe, expect, it } from 'vitest';
import { radiusRolls, type Radius } from './radiusCard';
import fx from './fixtures/radius_x7.json';

describe('radiusRolls', () => {
  it('the tension scene X7: six rolls, five reverse and one one-sided — all drawn · core at 0 · across by the stacked layers', () => {
    const s = radiusRolls(fx.family as unknown as Radius)!;
    expect(s.found.length).toBe(6);
    for (const r of s.found) { expect(Math.abs(r.x[r.x.length - 2])).toBeLessThan(1); expect(r.at[0]).toBe(0); }
    expect(s.byCum).toBe(true);
    expect(s.dx).toBeGreaterThan(2); expect(s.dy).toBeLessThan(0);
  });
  it('no cum → the bar order · nothing found → no card', () => {
    const f = { ...(fx.family as unknown as Radius), cum: undefined };
    expect(radiusRolls(f)!.byCum).toBe(false);
    expect(radiusRolls({ ...f, way: f.way!.map(() => 'none') })).toBeNull();
  });
});
