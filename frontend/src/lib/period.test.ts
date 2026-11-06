import { describe, expect, it } from 'vitest';
import { parseInput, preset, siteParts } from './period';

const KST = 'Asia/Seoul';
const at = (iso: string) => new Date(iso); // instants in UTC; the site clock is KST (UTC+9)

describe('① DB period presets — site wall clock, 24-hour', () => {
  it('Monday 2026-11-09 14:30:05 KST', () => {
    const now = at('2026-11-09T05:30:05Z');
    expect(preset('today', KST, now)).toEqual(['2026-11-09 00:00:00', '2026-11-09 14:30:05']);
    expect(preset('1d', KST, now)).toEqual(['2026-11-08 00:00:00', '2026-11-08 23:59:59']);
    expect(preset('3d', KST, now)).toEqual(['2026-11-06 00:00:00', '2026-11-08 23:59:59']);
    expect(preset('1w', KST, now)).toEqual(['2026-11-02 00:00:00', '2026-11-08 23:59:59']);
  });
  it('just after midnight: today is the new day, −1d the whole previous day', () => {
    const now = at('2026-11-09T15:00:30Z'); // 2026-11-10 00:00:30 KST
    expect(preset('today', KST, now)).toEqual(['2026-11-10 00:00:00', '2026-11-10 00:00:30']);
    expect(preset('1d', KST, now)).toEqual(['2026-11-09 00:00:00', '2026-11-09 23:59:59']);
  });
  it('month end, year end and a leap day', () => {
    expect(preset('1d', KST, at('2026-12-01T01:00:00Z'))).toEqual(['2026-11-30 00:00:00', '2026-11-30 23:59:59']);
    expect(preset('1w', KST, at('2027-01-02T03:00:00Z'))).toEqual(['2026-12-26 00:00:00', '2027-01-01 23:59:59']);
    expect(preset('1d', KST, at('2028-03-01T03:00:00Z'))).toEqual(['2028-02-29 00:00:00', '2028-02-29 23:59:59']);
  });
  it('another site time zone (Manila, UTC+8)', () => {
    expect(siteParts('Asia/Manila', at('2026-11-09T16:30:00Z'))).toMatchObject({ y: 2026, m: 11, d: 10, h: 0, mi: 30 });
  });
});

describe('24-hour input', () => {
  it('accepts space or T, fills seconds for start / end', () => {
    expect(parseInput('2026-11-03 08:00')).toBe('2026-11-03T08:00:00');
    expect(parseInput('2026-11-03 08:00', true)).toBe('2026-11-03T08:00:59');
    expect(parseInput('2026-11-03T23:59:59')).toBe('2026-11-03T23:59:59');
    expect(parseInput('2026-11-03 0:05')).toBe('2026-11-03T00:05:00');
  });
  it('refuses 오전/오후 and impossible values', () => {
    for (const bad of ['2026-11-03 오전 12:01', '2026-11-03 24:00', '2026-02-30 10:00', '2026-11-03 10:60', '11/03/2026 10:00', ''])
      expect(parseInput(bad)).toBeNull();
  });
});
