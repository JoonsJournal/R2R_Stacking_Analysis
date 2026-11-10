import { describe, expect, it } from 'vitest';
import { decide, oddWindow, parse, refLabel } from './viewSettings';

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

describe('Datum N = 20 only', () => {
  it('ignores ?n=, a saved n and a dataset default n', () => {
    expect(refLabel()).toBe('Datum: 처음 20층 홀짝 각각 평균');
    expect(parse({ ref: 'datum', n: '40' })).toEqual({ ref: 'datum' });
    expect(parse({ n: '40' })).toEqual({});
    expect(decide(parse({ n: '40' }), parse({ ref: 'datum', n: 30, ma: 31 }), { ref: 'datum', n: 40, ma: 31 }).n).toBeNull();
  });
  it('reads the rc3 references (URL, this browser) as the Datum', () => {
    for (const ref of ['median', 'mean', 'raw', 'early']) expect(parse({ ref, n: '40' })).toEqual({ ref: 'datum' });
    expect(decide({}, parse({ ref: 'mean', n: 40, ma: 31 }), null)).toEqual({ ref: 'datum', n: null, ma: 31 });
  });
});

describe('who decides', () => {
  it('URL → browser → dataset default → built-in, key by key', () => {
    const ds = { ref: 'datum' as const, n: null, ma: 51 };
    expect(decide({}, {}, null)).toEqual({ ref: 'datum', n: null, ma: 31 });
    expect(decide({}, {}, ds)).toEqual(ds);
    expect(decide({}, { ma: 21 }, ds)).toEqual({ ref: 'datum', n: null, ma: 21 });
    expect(decide(parse({ ref: 'datum', ma: '40' }), {}, ds)).toEqual({ ref: 'datum', n: null, ma: 41 });
    expect(parse({ ref: 'bogus', n: 'x', ma: '' })).toEqual({});
  });
});
