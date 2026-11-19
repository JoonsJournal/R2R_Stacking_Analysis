import { describe, expect, it } from 'vitest';
import {
  type BrushAxis, dragRange, formatLocal, hitKind, parseLocal, pxToTime, queryToRange, rangeToQuery, snap, timeToPx, toInputValue,
} from './brush';

const H = 3600_000;
const T0 = parseLocal('2026-10-23T08:00:00');
const ax: BrushAxis = { t0: T0, t1: T0 + 37 * H, binMs: H, width: 750, pad: 10 };

describe('local wall-clock times (no zone shift)', () => {
  it('runs in a non-UTC zone', () => {
    // npm test sets TZ=Asia/Seoul so a UTC conversion would show up as a 9 h shift
    expect(new Date(T0).getTimezoneOffset()).toBe(-540);
  });
  it('parses and formats without shifting', () => {
    for (const s of ['2026-10-23T08:00:00', '2026-10-24T23:59:59', '2026-01-01T00:00:00']) {
      expect(formatLocal(parseLocal(s))).toBe(s);
      expect(new Date(parseLocal(s)).getHours()).toBe(Number(s.slice(11, 13)));
    }
    expect(formatLocal(parseLocal('2026-10-24 08:12:38.500000'))).toBe('2026-10-24T08:12:38');
    expect(toInputValue(parseLocal('2026-10-23T08:00:00'))).toBe('2026-10-23T08:00');
    expect(formatLocal(parseLocal('2026-10-23T08:00'))).toBe('2026-10-23T08:00:00');
  });
  it('round-trips the URL bounds (to is inclusive: hi − 1 s)', () => {
    const r = [parseLocal('2026-10-23T08:00:00'), parseLocal('2026-10-24T00:00:00')] as [number, number];
    expect(rangeToQuery(ax, r)).toEqual(['2026-10-23T08:00:00', '2026-10-23T23:59:59']);
    expect(queryToRange(ax, '2026-10-23T08:00:00', '2026-10-23T23:59:59')).toEqual(r);
    expect(rangeToQuery(ax, [ax.t0, ax.t1])).toEqual([null, null]);
  });
});

describe('px ↔ time', () => {
  it('maps the padded width linearly and clamps', () => {
    expect(timeToPx(ax, ax.t0)).toBe(10);
    expect(timeToPx(ax, ax.t1)).toBe(740);
    expect(pxToTime(ax, timeToPx(ax, T0 + 5 * H))).toBeCloseTo(T0 + 5 * H, -1);
    expect(pxToTime(ax, -50)).toBe(ax.t0);
    expect(pxToTime(ax, 9999)).toBe(ax.t1);
  });
});

describe('snap and drag bounds', () => {
  it('snaps to bin edges unless Alt', () => {
    expect(snap(ax, T0 + 1.4 * H)).toBe(T0 + H);
    expect(snap(ax, T0 + 1.6 * H)).toBe(T0 + 2 * H);
    expect(snap(ax, T0 + 1.6 * H, false)).toBe(T0 + 1.6 * H);
    expect(snap(ax, T0 + 99 * H)).toBe(ax.t1);
  });
  it('new range: ordered, snapped, at least one bin', () => {
    expect(dragRange(ax, 'new', null, T0 + 5.2 * H, T0 + 2.1 * H)).toEqual([T0 + 2 * H, T0 + 5 * H]);
    expect(dragRange(ax, 'new', null, T0 + 5.2 * H, T0 + 5.3 * H)).toEqual([T0 + 5 * H, T0 + 6 * H]);
    expect(dragRange(ax, 'new', null, ax.t1, ax.t1)).toEqual([ax.t1 - H, ax.t1]);
  });
  it('resize keeps the other end and a minimum width of one bin', () => {
    const r: [number, number] = [T0 + 4 * H, T0 + 10 * H];
    expect(dragRange(ax, 'lo', r, 0, T0 + 6.2 * H)).toEqual([T0 + 6 * H, T0 + 10 * H]);
    expect(dragRange(ax, 'lo', r, 0, T0 + 30 * H)).toEqual([T0 + 9 * H, T0 + 10 * H]);
    expect(dragRange(ax, 'hi', r, 0, T0 + 1 * H)).toEqual([T0 + 4 * H, T0 + 5 * H]);
    expect(dragRange(ax, 'hi', r, 0, T0 + 99 * H)).toEqual([T0 + 4 * H, ax.t1]);
  });
  it('move keeps the width, snaps and stays inside the axis', () => {
    const r: [number, number] = [T0 + 4 * H, T0 + 10 * H];
    expect(dragRange(ax, 'move', r, T0 + 5 * H, T0 + 7.4 * H)).toEqual([T0 + 6 * H, T0 + 12 * H]);
    expect(dragRange(ax, 'move', r, T0 + 5 * H, T0 - 50 * H)).toEqual([ax.t0, ax.t0 + 6 * H]);
    expect(dragRange(ax, 'move', r, T0 + 5 * H, T0 + 99 * H)).toEqual([ax.t1 - 6 * H, ax.t1]);
  });
  it('hit test: handles, inside, outside', () => {
    const r: [number, number] = [T0 + 4 * H, T0 + 10 * H];
    expect(hitKind(ax, r, timeToPx(ax, r[0]) + 3)).toBe('lo');
    expect(hitKind(ax, r, timeToPx(ax, r[1]) - 4)).toBe('hi');
    expect(hitKind(ax, r, timeToPx(ax, T0 + 7 * H))).toBe('move');
    expect(hitKind(ax, r, timeToPx(ax, T0 + 20 * H))).toBe('new');
    expect(hitKind(ax, null, 100)).toBe('new');
  });
});
