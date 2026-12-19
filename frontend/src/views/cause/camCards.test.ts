// rc10 S8-27d ④: the '돌아가 설치됨' line never prints 'undefined' — the list, '없음', or '—' when the answer has none.
import { describe, expect, it } from 'vitest';
import { turnedText } from './camCards';

describe('the turned cameras\' line (rc10 S8-27d ④)', () => {
  it('a list · an empty list · no list', () => {
    expect(turnedText(['FP1 X', 'FP3 Y'])).toBe('FP1 X, FP3 Y');
    expect(turnedText([])).toBe('없음');
    expect([turnedText(undefined), turnedText(null), turnedText('FP1 X')]).toEqual(['—', '—', '—']);
  });
});
