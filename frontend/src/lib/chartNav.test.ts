import { describe, expect, it } from 'vitest';
import { clampRange, panBy, wheelFactor, zoomAt } from './chartNav';

describe('chart controls: ranges (RC5 2.2)', () => {
  it('zooms about a point and keeps it in place', () => {
    const r = zoomAt(null, [0, 100], 25, 0.5)!;
    expect(r).toEqual([12.5, 62.5]);
    expect((25 - r[0]) / (r[1] - r[0])).toBeCloseTo(0.25);
  });
  it('a zoom out to the whole range is null (= whole)', () => {
    expect(zoomAt([10, 20], [0, 100], 15, 20)).toBeNull();
  });
  it('keeps the minimum span and stays inside', () => {
    expect(clampRange([50, 50.5], [0, 100], 3)).toEqual([50, 53]);
    expect(clampRange([-10, 10], [0, 100])).toEqual([0, 20]);
    expect(clampRange([95, 110], [0, 100])).toEqual([85, 100]);
  });
  it('pans only a zoomed window, its width kept', () => {
    expect(panBy(null, [0, 100], 10)).toBeNull();
    expect(panBy([10, 30], [0, 100], 80)).toEqual([80, 100]);
  });
  it('a wheel notch: up = in', () => {
    expect(wheelFactor(-100)).toBeLessThan(1);
    expect(wheelFactor(100)).toBeGreaterThan(1);
  });
});
