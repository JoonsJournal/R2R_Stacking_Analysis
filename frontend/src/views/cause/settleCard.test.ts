// 걸음 0 S7 자리 잡기 §2: the card's rolls — found ones (a size and a fit), the representative at the middle |A|, n = ng_split's.
import { describe, expect, it } from 'vitest';
import { settleRolls } from './settleCard';
import type { CauseFamily } from '../../api';

const fam = (per: (number | null)[], k: (number | null)[], n?: number) => ({
  key: 'settle', per_roll: per, fit: per.map((A) => (A ? { A, tau: 2, level: 0, k0: 8 } : null)), settled_at: k,
  ...(n ? { ng_split: { n, first: { ng: 1, bars: 10, rate: 0.1 }, rest: { ng: 1, bars: 90, rate: 0.011 } } } : {}),
}) as unknown as CauseFamily;

describe('settleRolls', () => {
  it('found = a size and a fit · the representative has the middle |A| · n from ng_split, else the middle settled bar', () => {
    const s = settleRolls(fam([10, 0, -18, null, 4], [5, null, 7, null, 3], 6) as never)!;
    expect(s.found.map((x) => x.i)).toEqual([0, 2, 4]);
    expect(s.rep.i).toBe(0); // (|A| 10 is the middle of 4 · 10 · 18)
    expect(s.n).toBe(6);
    expect(settleRolls(fam([10, -18, 4], [5, 7, 3]) as never)!.n).toBe(5);
  });
  it('nothing found → no card', () => {
    expect(settleRolls(fam([0, null], [null, null]) as never)).toBeNull();
  });
});
