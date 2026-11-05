import { describe, expect, it } from 'vitest';
import { localInput, preset, today } from './period';

describe('① DB period presets (from today)', () => {
  const now = new Date(2026, 10, 9, 14, 30); // Monday 2026-11-09 14:30 local
  it('−1d / −3d / −1w end now and start N days before', () => {
    expect(preset(1, now)).toEqual(['2026-11-08T14:30', '2026-11-09T14:30']);
    expect(preset(3, now)).toEqual(['2026-11-06T14:30', '2026-11-09T14:30']);
    expect(preset(7, now)).toEqual(['2026-11-02T14:30', '2026-11-09T14:30']);
  });
  it('today = 00:00 ~ 23:59; inputs are local wall clock', () => {
    expect(today(now)).toEqual(['2026-11-09T00:00', '2026-11-09T23:59']);
    expect(localInput(new Date(2026, 0, 2, 3, 4))).toBe('2026-01-02T03:04');
  });
});
