import { describe, expect, it } from 'vitest';
import { stripTop, strips } from './judgeStrip';

describe('judgeStrip (rc10 #10)', () => {
  it('rolls as dots (|size|, nulls left out) · common · spread · one axis', () => {
    const ss = strips([{ key: 'settle', title: '자리 잡기', per_roll: [2, null, -4], share: { common: 3, spread: 1 }, verdict: '설비' }, { key: 'x', title: 'x', per_roll: [], share: {}, verdict: '' }]);
    expect(ss).toHaveLength(1);
    expect(ss[0].dots).toEqual([{ i: 0, v: 2 }, { i: 2, v: 4 }]);
    expect(stripTop(ss)).toBe(4);
    expect(stripTop([])).toBe(1);
  });
});
