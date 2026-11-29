// 걸음 3-5 나: one period — the fence's, as the roll windows ask with it (an end given as a date: the whole day · open ends)
import { describe, expect, it } from 'vitest';
import { periodOf, withPeriod } from './period';

describe('the one period (걸음 3-5 나)', () => {
  it('read: a date end takes the whole day · a time end as it is · none: null', () => {
    expect([periodOf({ period: ['2026-11-09', '2026-11-14'] }), periodOf({ period: ['2026-11-09T10:00', '2026-11-14T08:00'] }), periodOf({})])
      .toEqual([{ from: '2026-11-09T00:00:00', to: '2026-11-14T23:59:59' }, { from: '2026-11-09T10:00', to: '2026-11-14T08:00' }, null]);
  });
  it('read: open ends are none (the server is not asked with them)', () => {
    expect(periodOf({ period: ['', '~'] })).toEqual({ from: null, to: null });
  });
  it('set: the other keys kept · an open end kept open · none: let go', () => {
    const f = { only: { eq: ['EQ1'] } };
    expect([withPeriod(f, { from: '2026-11-09T10:00', to: null }), withPeriod({ ...f, period: ['a', 'b'] }, null), withPeriod(f, { from: null, to: null })])
      .toEqual([{ only: { eq: ['EQ1'] }, period: ['2026-11-09T10:00', '~'] }, { only: { eq: ['EQ1'] }, period: undefined }, { only: { eq: ['EQ1'] }, period: undefined }]);
  });
});
