import { describe, expect, it } from 'vitest';
import { datumN, decide, oddWindow, parse, refLabel } from './viewSettings';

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

describe('Datum N', () => {
  it('is even 4…100, null = 20', () => {
    expect([null, 1, 3, 4, 7, 20, 21, 100, 101, 5000].map(datumN)).toEqual([null, 4, 4, 4, 6, 20, 20, 100, 100, 100]);
    expect(refLabel(null)).toBe('Datum: 처음 20층 홀짝 각각 평균');
    expect(refLabel(40)).toBe('Datum: 처음 40층 홀짝 각각 평균');
  });
  it('reads the rc3 references (URL, this browser) as the Datum and drops their N', () => {
    for (const ref of ['median', 'mean', 'raw', 'early']) expect(parse({ ref, n: '40' })).toEqual({ ref: 'datum' });
    expect(parse({ ref: 'datum', n: '7' })).toEqual({ ref: 'datum', n: 6 });
    expect(parse({ n: '40' })).toEqual({ n: 40 });
    // a browser value saved by rc3 ({ref:'mean', n:40}) → Datum 20
    expect(decide({}, parse({ ref: 'mean', n: 40, ma: 31 }, true), null)).toEqual({ ref: 'datum', n: null, ma: 31 });
    // this browser's own n: null (= 20) beats a dataset default N; a URL without ?n= does not
    expect(decide({}, parse({ ref: 'datum', n: null, ma: 31 }, true), { ref: 'datum', n: 40, ma: 31 }).n).toBeNull();
    expect(decide(parse({ n: null }), {}, { ref: 'datum', n: 40, ma: 31 }).n).toBe(40);
  });
});

describe('who decides', () => {
  it('URL → browser → dataset default → built-in, key by key', () => {
    const ds = { ref: 'datum' as const, n: 40, ma: 51 };
    expect(decide({}, {}, null)).toEqual({ ref: 'datum', n: null, ma: 31 });
    expect(decide({}, {}, ds)).toEqual(ds);
    expect(decide({}, { ma: 21 }, ds)).toEqual({ ref: 'datum', n: 40, ma: 21 });
    expect(decide(parse({ ref: 'median' }), { ma: 21 }, ds)).toEqual({ ref: 'datum', n: null, ma: 21 });
    expect(decide(parse({ ref: 'datum', n: '30', ma: '40' }), {}, ds)).toEqual({ ref: 'datum', n: 30, ma: 41 });
    expect(parse({ ref: 'bogus', n: 'x', ma: '' })).toEqual({});
  });
});
