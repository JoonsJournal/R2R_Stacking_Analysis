import { describe, expect, it } from 'vitest';
import { rebaseStd } from './rebaseStd';

describe('rebaseStd', () => {
  it('the base that is neither mid nor trend · none without an answer', () => {
    const std = { final_grade: 'A', final_margin: 91 };
    expect(rebaseStd({ mid: { final_grade: 'B' }, [['st', 'd'].join('')]: std, trend: { final_grade: 'C' } })).toBe(std);
    expect(rebaseStd(undefined)).toBeUndefined();
    expect(rebaseStd({ mid: {}, trend: {} })).toBeUndefined();
  });
});
