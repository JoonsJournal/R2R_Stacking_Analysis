import { describe, expect, it } from 'vitest';
import { relBar } from './relPick';

describe('relBar (rc10 N3)', () => {
  it('ρ and its interval on −1 ~ 1 · 0 in the middle', () => {
    const r = relBar({ state: 'strong', rho: 0.5, lo: 0.2, hi: 0.7 }, 10, 200);
    expect(r).toEqual({ cx: 160, x1: 130, x2: 180, zero: 110 });
  });
  it("a 'part' view or a missing end → no interval · no ρ → no dot", () => {
    expect(relBar({ state: 'part', rho: -0.3, lo: -0.5, hi: 0 }, 0, 100)).toMatchObject({ cx: 35, x1: null, x2: null });
    expect(relBar({ state: 'cannot', rho: null, lo: null, hi: null }, 0, 100)).toMatchObject({ cx: null, x1: null, x2: null, zero: 50 });
  });
});
