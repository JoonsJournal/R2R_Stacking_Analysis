import { describe, expect, it } from 'vitest';
import { overlapPct, perSide, refNote } from './sizeRef';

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
});
