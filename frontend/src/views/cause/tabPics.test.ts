import { describe, expect, it } from 'vitest';
import { markState, timeSpan, timeX } from './tabPics';

describe('tabPics (rc10 #37)', () => {
  it("a test's answer as a mark: found · looked, not found · cannot judge", () => {
    expect(markState('T4', 'again')).toBe('yes');
    expect(markState('T4', 'not_again')).toBe('none');
    expect(markState('T14', null)).toBe('cannot');
    expect(markState('T17', 'radius')).toBe('yes');
    expect(markState('T17', 'line')).toBe('none');
  });
  it('the dates: span of the given times (bad ones left out) · x on it · one time in the middle', () => {
    const sp = timeSpan(['2026-11-02T06:00:00', null, 'x', '2026-11-04T06:00:00'])!;
    expect(sp[1] - sp[0]).toBe(2 * 86400000);
    expect(timeX(sp[0] + 86400000, sp[0], sp[1], 20, 100)).toBe(70);
    expect(timeX(5, 5, 5, 20, 100)).toBe(70);
    expect(timeSpan([null])).toBeNull();
  });
});
