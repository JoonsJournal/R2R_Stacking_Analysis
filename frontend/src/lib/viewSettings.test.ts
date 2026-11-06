import { describe, expect, it } from 'vitest';
import { decide, oddWindow, parse, refLabel, refN } from './viewSettings';

describe('moving-average window', () => {
  it('is odd and within 5…201', () => {
    expect(oddWindow(31)).toBe(31);
    expect(oddWindow(30)).toBe(31);
    expect(oddWindow(2)).toBe(5);
    expect(oddWindow(4)).toBe(5);
    expect(oddWindow(202)).toBe(201);
    expect(oddWindow(500)).toBe(201);
    expect(oddWindow(Number.NaN)).toBe(31);
  });
});

describe('reference N', () => {
  it('mean: default all layers, beyond the bar = all; early: default 20, capped', () => {
    expect(refN('mean', null, 400)).toBeNull();
    expect(refN('mean', 50, 400)).toBe(50);
    expect(refN('mean', 400, 400)).toBeNull();
    expect(refN('mean', 9999, 400)).toBeNull();
    expect(refN('early', null, 400)).toBe(20);
    expect(refN('early', 9999, 400)).toBe(400);
    expect(refN('median', 50, 400)).toBeNull();
    expect(refLabel('mean', null)).toBe('1~전체층 평균');
    expect(refLabel('mean', 50)).toBe('1~50층 평균');
    expect(refLabel('median', null)).toBe('기존 (bar 중앙값)');
    expect(refLabel('datum', null)).toBe('회사 Datum (홀짝별 1~20층 평균)');
    expect(parse({ ref: 'datum' })).toEqual({ ref: 'datum' });
  });
});

describe('who decides', () => {
  it('URL → browser → dataset default → built-in, key by key', () => {
    const ds = { ref: 'mean' as const, n: 40, ma: 51 };
    expect(decide({}, {}, null)).toEqual({ ref: 'median', n: null, ma: 31 });
    expect(decide({}, {}, ds)).toEqual(ds);
    expect(decide({}, { ma: 21 }, ds)).toEqual({ ref: 'mean', n: 40, ma: 21 });
    expect(decide({ ref: 'raw' }, { ma: 21 }, ds)).toEqual({ ref: 'raw', n: null, ma: 21 });
    expect(decide(parse({ ref: 'early', n: '30', ma: '40' }), {}, ds)).toEqual({ ref: 'early', n: 30, ma: 41 });
    expect(parse({ ref: 'bogus', n: 'x', ma: '' })).toEqual({});
  });
});
