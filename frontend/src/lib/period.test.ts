import { describe, expect, it } from 'vitest';
import { nextHour, parseInput, preset, siteParts } from './period';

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

describe('[다음 1시간 →]', () => {
  const later = new Date('2026-12-31T00:00:00Z'); // far after every case below (no cut)
  it('on the hour: 08:00:00–08:59:59 → 09:00:00–09:59:59', () => {
    expect(nextHour('2026-11-05 08:59:59', 'Asia/Seoul', later)).toEqual({ from: '2026-11-05 09:00:00', to: '2026-11-05 09:59:59', cut: false });
  });
  it('off the hour: end 08:30:15 → 08:30:16–09:30:15', () => {
    expect(nextHour('2026-11-05 08:30:15', 'Asia/Seoul', later)).toEqual({ from: '2026-11-05 08:30:16', to: '2026-11-05 09:30:15', cut: false });
  });
  it('over midnight and a month end', () => {
    expect(nextHour('2026-11-05 23:59:59', 'Asia/Seoul', later)).toEqual({ from: '2026-11-06 00:00:00', to: '2026-11-06 00:59:59', cut: false });
    expect(nextHour('2026-11-30 23:59:59', 'Asia/Seoul', later)).toEqual({ from: '2026-12-01 00:00:00', to: '2026-12-01 00:59:59', cut: false });
  });
  it('past "now − 20 min": cut there (진행 중 구간), nothing when the start is past it', () => {
    const now = new Date('2026-11-09T01:30:00Z'); // 10:30:00 KST → limit 10:10:00
    expect(nextHour('2026-11-09 09:59:59', 'Asia/Seoul', now)).toEqual({ from: '2026-11-09 10:00:00', to: '2026-11-09 10:10:00', cut: true });
    expect(nextHour('2026-11-09 10:10:00', 'Asia/Seoul', now)).toBeNull();
    expect(nextHour('2026-11-09 08:59:59', 'Asia/Seoul', now)).toEqual({ from: '2026-11-09 09:00:00', to: '2026-11-09 09:59:59', cut: false });
  });
  it('an unreadable end gives nothing', () => {
    expect(nextHour('2026-11-09 오전 9:00', 'Asia/Seoul', later)).toBeNull();
  });
});
