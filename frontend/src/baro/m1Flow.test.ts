import { describe, expect, it } from 'vitest';
import { flowOf, flowRange, middle, together } from './m1Flow';

describe('m1Flow (rc10 판 8 §2-1 — 롤의 흐름 두 선)', () => {
  const bars = [{ uid: 'b1', roll: 'r2' }, { uid: 'a1', roll: 'r1' }, { uid: 'b2', roll: 'r2' }, { uid: 'a2', roll: 'r1' }];
  const raw = { a1: [6, 4, 1, 1.1], a2: [-8, -5, 1, 1.2], b1: [5, 2, 2, 2.1], b2: [null, 3, 1, 1] } as Record<string, (number | null)[]>;
  it('the bars in the matrix order — rolls by the given order, bars kept in order within a roll', () => {
    const f = flowOf(bars, raw, ['r1', 'r2'])!;
    expect(f.uids).toEqual(['a1', 'a2', 'b1', 'b2']);
    expect(f.starts).toEqual([{ roll: 'r1', at: 0 }, { roll: 'r2', at: 2 }]);
  });
  it('the bigger change first · the way by |after| − |now| (a signed twist counts by size)', () => {
    const f = flowOf(bars, raw, ['r1', 'r2'])!;
    expect(f.series.map((s) => s.key)).toEqual(['twist', 'tilt']);
    expect(f.series[0].now).toEqual([6, -8, 5, null]);
    expect(f.series[0].size).toBe(3); // |−2| · |−3| · |−3| → 3
    expect(f.series[0].dir).toBe(-1);
    expect(f.series[1].dir).toBe(1);
    expect(together(f.series)).toBe('apart');
  });
  it('together · the middle · the range', () => {
    const s = (dir: -1 | 0 | 1) => ({ key: 'twist' as const, now: [], after: [], size: 1, dir });
    expect(together([s(-1), s(-1)])).toBe('down');
    expect(together([s(1), s(1)])).toBe('up');
    expect(together([s(0), s(1)])).toBe('one');
    expect(together([s(0), s(0)])).toBe('none');
    expect(middle([3, 1, 2, 4])).toBe(2.5);
    expect(middle([])).toBeNull();
    const [lo, hi] = flowRange({ key: 'tilt', now: [1, null], after: [3], size: 0, dir: 0 });
    expect(lo).toBeLessThan(1); expect(hi).toBeGreaterThan(3);
  });
  it('no answer · no values → none', () => {
    expect(flowOf(bars, null, [])).toBeNull();
    expect(flowOf(bars, {}, ['r1'])).toBeNull();
  });
});
