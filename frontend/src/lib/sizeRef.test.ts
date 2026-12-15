import { describe, expect, it } from 'vitest';
import { overlapAreaLoss, overlapPct, perSide, refNote, shareWords } from './sizeRef';

describe('design-size reference (µm → ppm)', () => {
  it('scales inversely with the side and is absent without one', () => {
    expect(perSide(2.2, 220)).toBeCloseTo(10, 9);
    expect(perSide(2.2, 440)).toBeCloseTo(5, 9);
    expect(perSide(2.2, null)).toBeNull();
    expect(refNote(2.2, 'ppm', null)).toBe('');
    expect(refNote(2.2, 'ppm', 220)).toBe(' (10.0 ppm)');
  });
  it('overlap ratio from the losses', () => {
    expect(overlapPct(0, 0, 220)).toBe(100);
    expect(overlapPct(2200, 0, 220)).toBeCloseTo(99, 9);
    expect(overlapPct(1, 1, undefined)).toBeNull();
  });
  it('검토 S8-9a Q-2: the overlap area lost against the design rectangle 2a × 2b · ppm under 0.1 % · % above', () => {
    expect(overlapAreaLoss(0, 0, 1000, 500)).toBe(0);
    expect(overlapAreaLoss(20, 0, 1000, 500)).toBeCloseTo(0.01, 12); // (2a = 2000 µm: 20 µm = 1 %)
    expect(overlapAreaLoss(20, 10, 1000, 500)).toBeCloseTo(1 - (1980 * 990) / (2000 * 1000), 12);
    expect(overlapAreaLoss(1, 1, null, 500)).toBeNull();
    expect(shareWords(0.0005)).toBe('500 ppm');
    expect(shareWords(0.000123)).toBe('123 ppm');
    expect(shareWords(0.001)).toBe('0.100 %');
    expect(shareWords(0.0266)).toBe('2.66 %');
  });
});
