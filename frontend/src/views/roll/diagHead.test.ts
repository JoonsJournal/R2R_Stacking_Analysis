import { describe, expect, it } from 'vitest';
import { headBack, marginSegs } from './diagHead';

describe('diagHead (rc10 #31)', () => {
  it('되돌아감 as the words: clamped 0 ~ 100 · whole %', () => {
    expect(headBack(0.634)).toBe(63);
    expect(headBack(1.2)).toBe(100);
    expect(headBack(-0.1)).toBe(0);
    expect(headBack(null)).toBeNull();
  });
  it('the margin bar: four parts in order · full width · an empty part 0', () => {
    const s = marginSegs({ none: 22, small: 48, big: 25, grade: 5 }, 200);
    expect(s.map((g) => g.k)).toEqual(['none', 'small', 'big', 'grade']);
    expect(s[0]).toEqual({ k: 'none', v: 22, x: 0, w: 44 });
    expect(s[3].x + s[3].w).toBeCloseTo(200);
    expect(marginSegs({ none: 0, small: 0, big: 0, grade: 0 }, 200).every((g) => g.w === 0)).toBe(true);
  });
});
