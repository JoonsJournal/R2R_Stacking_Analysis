import { describe, expect, it } from 'vitest';
import type { TargetRef } from '../core/targets/types';
import { bandsOf } from './matrixBands';

const m = (id: string): { ref: TargetRef } => ({ ref: { root: 'd', kind: 'product', id } });
const ROLLS: Record<string, number> = { 'EQ2|CM11': 3, 'EQ10|CM03': 9, 'EQ2|CM03': 6, 'EQ1|CM11': 4 };
const rollsOf = (r: TargetRef) => ROLLS[r.id];

describe('bandsOf (3-나 걸음 1 — one band per equipment · model)', () => {
  it('equipment › model (numbers in names in their order) · model › equipment', () => {
    const u = ['EQ10|CM03', 'EQ2|CM11', 'EQ1|CM11', 'EQ2|CM03'].map(m);
    expect(bandsOf(u, rollsOf, 'eq').bands.map((b) => b.model.id)).toEqual(['EQ1|CM11', 'EQ2|CM03', 'EQ2|CM11', 'EQ10|CM03']);
    expect(bandsOf(u, rollsOf, 'model').bands.map((b) => b.model.id)).toEqual(['EQ2|CM03', 'EQ10|CM03', 'EQ1|CM11', 'EQ2|CM11']);
  });
  it('cut at the roll cap — the bands left and their rolls said; the first band always shown', () => {
    const u = ['EQ10|CM03', 'EQ2|CM11', 'EQ1|CM11', 'EQ2|CM03'].map(m);
    const b = bandsOf(u, rollsOf, 'eq', 12); // 4 + 6 = 10 · + 3 > 12
    expect([b.bands.length, b.left, b.total]).toEqual([2, { bands: 2, rolls: 12 }, 22]);
    expect(bandsOf([m('EQ10|CM03')], rollsOf, 'eq', 5).bands.length).toBe(1); // (a model longer than the cap: whole)
  });
  it('a model not read yet counts 0 rolls · other kinds are not bands', () => {
    const b = bandsOf([m('EQ9|X'), { ref: { root: 'd', kind: 'roll', id: 'EQ1|CM11|R1' } }], rollsOf);
    expect([b.bands.map((x) => [x.model.id, x.rolls]), b.total]).toEqual([[['EQ9|X', 0]], 0]);
  });
});

describe('joinedHist (3-나 걸음 5 — the period bar of a mixed pick)', () => {
  it('counts added on one time line from the earliest start · another bin width left out', async () => {
    const { joinedHist } = await import('./matrixBands');
    const j = joinedHist([
      { start: '2026-11-09T02:00:00', bin_minutes: 60, counts: [1, 2, 3] },
      { start: '2026-11-09T00:00:00', bin_minutes: 60, counts: [5, 0, 1] },
      { start: '2026-11-09T00:00:00', bin_minutes: 30, counts: [9] },
      { start: null, bin_minutes: 60, counts: [] },
    ]);
    expect(j).toEqual({ hist: { start: '2026-11-09T00:00:00', bin_minutes: 60, counts: [5, 0, 2, 2, 3] }, left: 2 });
    expect(joinedHist([])).toBeNull();
  });
});
