import { describe, expect, it } from 'vitest';
import { span } from './relationPoints';

// 차례 6 걸음 3: the plots' scale — a few far rolls do not squash the rest (20 points or more: the 1st ~ 99th percentile).
describe('span', () => {
  it('fewer than 20: the whole range with room · 20 or more: one far value left out of the range', () => {
    const [a, b] = span([0, 10]);
    expect(a).toBeLessThan(0); expect(b).toBeGreaterThan(10);
    const many = [...Array.from({ length: 199 }, (_, i) => 90 + (i % 10)), 18];
    const [lo] = span(many);
    expect(lo).toBeGreaterThan(80);
  });
});
