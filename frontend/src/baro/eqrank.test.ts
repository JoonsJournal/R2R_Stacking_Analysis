import { describe, expect, it } from 'vitest';
import { narrow } from './eqrankBody';
import type { Ok } from '../views/timeline/CompareView';

// 7단계 차례 2 걸음 1: 설비 순위 — the rows drawn narrowed to the target; the funnel's limits stay the data set's.
describe('narrow', () => {
  it('keeps the picked equipment only · the funnel limits untouched · null keeps all', () => {
    const r = { effects: [{ equip: 'A' }, { equip: 'B' }, { equip: 'C' }], funnel: { n: [1, 2], limits: { '95': { hi: [1], lo: [0] } }, points: [{ equip: 'A' }, { equip: 'C' }] } } as unknown as Ok;
    const s = narrow(r, new Set(['C']));
    expect(s.effects.map((e) => e.equip)).toEqual(['C']);
    expect(s.funnel.points.map((p) => p.equip)).toEqual(['C']);
    expect(s.funnel.limits).toBe(r.funnel.limits);
    expect(narrow(r, null)).toBe(r);
  });
});
