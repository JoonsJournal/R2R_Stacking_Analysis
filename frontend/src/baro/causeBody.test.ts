import { describe, expect, it } from 'vitest';
import { causeEntry, marksOf } from './causeBody';

// 7단계 차례 4 걸음 1: the window's target → rc8 ⑤'s address.
describe('causeEntry (U-178 · 검토 S7-87d §2-1)', () => {
  it('the unit is the equipment — its rolls marked in order, any model · none: the models marked · none: the equipment whole', () => {
    const eqRef = { kind: 'eq', id: 'EQ1' };
    const marks = [{ kind: 'roll', id: 'EQ1|CM03|R2' }, { kind: 'roll', id: 'EQ1|CM09|R7' }, { kind: 'roll', id: 'EQ2|CM03|R9' }, { kind: 'bar', id: 'x' }];
    expect(causeEntry(eqRef, marks)).toEqual({ eq: 'EQ1', rolls: ['R2', 'R7'], models: [], url: '/cause?eq=EQ1&rolls=R2%2CR7' });
    expect(causeEntry(eqRef, [{ kind: 'product', id: 'EQ1|CM03' }, { kind: 'product', id: 'EQ1|CM09' }])).toEqual({ eq: 'EQ1', rolls: [], models: ['CM03', 'CM09'], url: '/cause?eq=EQ1&models=CM03%2CCM09' });
    expect(causeEntry(eqRef, [])?.url).toBe('/cause?eq=EQ1');
    expect(causeEntry({ kind: 'product', id: 'EQ1|CM03' }, [])).toEqual({ eq: 'EQ1', rolls: [], models: ['CM03'], url: '/cause?eq=EQ1&models=CM03' });
    expect(causeEntry({ kind: 'bar', id: 'x' }, [])).toBeNull();
  });
});

describe('marksOf (U-178 · 검토 S7-88b §1-①: a following window)', () => {
  const eqRef = { kind: 'eq', id: 'EQ1' };
  it('the lead a roll → the body gets that roll · a model → that model · another equipment or none → its own marks', () => {
    const roll = { kind: 'roll', id: 'EQ1|CM03|R2' };
    expect(causeEntry(eqRef, marksOf(eqRef, [], roll))?.rolls).toEqual(['R2']);
    expect(causeEntry(eqRef, marksOf(eqRef, [], { kind: 'product', id: 'EQ1|CM09' }))?.models).toEqual(['CM09']);
    expect(marksOf(eqRef, [roll], { kind: 'roll', id: 'EQ2|CM03|R9' })).toEqual([roll]);
    expect(marksOf(eqRef, [roll], null)).toEqual([roll]);
    expect(marksOf(eqRef, [], { kind: 'eq', id: 'EQ1' })).toEqual([]);
    // (the pick's current one — a model row pressed under the picked equipment moves the current only: rule #28)
    expect(causeEntry(eqRef, marksOf(eqRef, [], { kind: 'product', id: 'EQ1|CM03' }))?.url).toBe('/cause?eq=EQ1&models=CM03');
  });
});
