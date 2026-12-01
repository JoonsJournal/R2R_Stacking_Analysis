import { describe, expect, it } from 'vitest';
import { ROLL_LINK_KIND, rollLinkOf } from './rollLinks';
import { KINDS } from './kinds';

describe('the roll conclusion fragments → windows (검토 S7-57b #6 · L2)', () => {
  it('every rc8 tab names a window kind that exists', () => {
    const ids = new Set(KINDS.list.map((k) => k.id));
    expect(Object.values(ROLL_LINK_KIND).filter((k) => !ids.has(k))).toEqual([]);
  });
  it('a tab alone opens its window · a layer opens it on the group\'s chosen layer (the rest of the choice kept)', () => {
    expect(rollLinkOf({ tab: 'margin' }, undefined, 'w1')).toEqual({ kind: 'rollmargin' });
    const r = rollLinkOf({ tab: 'layers', layer: 37 }, { roll: 'R1', uid: 'u', layer: 3, span: null, from: 'x', at: 1, n: 4 }, 'w1');
    expect(r?.kind).toBe('rollheat');
    expect(r?.at?.sel).toMatchObject({ roll: 'R1', uid: 'u', layer: 37, from: 'w1', n: 5 });
  });
  it('an unknown tab opens nothing', () => { expect(rollLinkOf({ tab: 'nope' }, undefined, 'w1')).toBeNull(); });
});
