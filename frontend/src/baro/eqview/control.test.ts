import { describe, expect, it } from 'vitest';
import { changesQuestion, controlQuestion, EQVIEW_CHANGES, EQVIEW_CONTROL, scales, type Control } from './control';

// 7단계 차례 3 걸음 5: the control chart's questions and scales.
describe('control chart', () => {
  it('asks one equipment and a metric; the changes of many', () => {
    expect(EQVIEW_CONTROL.url(controlQuestion('ds', 'k', 'EQ1', 'Tilt'), 'sum')).toBe('/eqview/control?eq=EQ1&metric=Tilt');
    expect(EQVIEW_CHANGES.url(changesQuestion('ds', 'k', 'le_c', ['EQ1', 'EQ2']), 'sum')).toBe('/eqview/changes?metric=le_c&eqs=EQ1%2CEQ2');
    expect(EQVIEW_CHANGES.url(changesQuestion('ds', 'k', 'le_c', []), 'sum')).toBe('/eqview/changes?metric=le_c');
  });
  it('the scales hold the points and the limits; a flat line still has a height', () => {
    const c: Control = { eq: 'E', metric: 'Tilt', unit: '', n: 2, few: false, centre: 5, ucl: 8, lcl: 2,
      points: [{ roll: 'a', product: 'M', t0: '2026-11-01T00:00:00', v: 4 }, { roll: 'b', product: 'M', t0: '2026-11-02T00:00:00', v: 9 }] };
    const s = scales(c, 400, 200);
    expect(s.lo).toBeLessThan(2); expect(s.hi).toBeGreaterThan(9);
    expect(s.x(Date.parse('2026-11-01T00:00:00'))).toBeGreaterThan(48);
    expect(s.x(Date.parse('2026-11-02T00:00:00'))).toBeLessThan(400 - 12);
    expect(s.y(s.hi)).toBeCloseTo(10); expect(s.y(s.lo)).toBeCloseTo(200 - 26);
    const flat = scales({ ...c, centre: 3, ucl: 3, lcl: 3, points: c.points.map((p) => ({ ...p, v: 3 })) }, 400, 200);
    expect(flat.hi - flat.lo).toBeGreaterThan(0.9);
  });
});
