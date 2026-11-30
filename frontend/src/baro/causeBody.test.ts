import { describe, expect, it } from 'vitest';
import { causeEntry } from './causeBody';

// 7단계 차례 4 걸음 1: the window's target → rc8 ⑤'s address.
describe('causeEntry', () => {
  it('the equipment of the model · its marked rolls in order · none without a model', () => {
    const ref = { kind: 'product', id: 'EQ1|CM03' };
    const marks = [{ kind: 'roll', id: 'EQ1|CM03|R2' }, { kind: 'roll', id: 'EQ1|CM03|R1' }, { kind: 'roll', id: 'EQ1|CM09|R7' }, { kind: 'bar', id: 'x' }];
    expect(causeEntry(ref, marks)).toEqual({ eq: 'EQ1', rolls: ['R2', 'R1'], url: '/cause?eq=EQ1&rolls=R2%2CR1' });
    expect(causeEntry(ref, [])?.url).toBe('/cause?eq=EQ1');
    expect(causeEntry({ kind: 'eq', id: 'EQ1' }, [])).toBeNull();
  });
});
