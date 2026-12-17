import { describe, expect, it } from 'vitest';
import { marginRange, sameLine } from './m1MarginLine';

describe('m1MarginLine (걸음 0 판 8 §2)', () => {
  const m = { z: [1, 2, 3], now: [90, 80, null], after: [90, 85, 70], limits: { A: 60, B: 40, C: null } };
  it('the range takes the lines and the limits, padded', () => {
    const [lo, hi] = marginRange(m);
    expect(lo).toBeLessThan(40);
    expect(hi).toBeGreaterThan(90);
  });
  it('one line when now = assumed', () => {
    expect(sameLine(m)).toBe(false);
    expect(sameLine({ ...m, after: [...m.now] })).toBe(true);
  });
});
