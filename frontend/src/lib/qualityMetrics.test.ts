import { describe, expect, it } from 'vitest';
import type { GradeDist } from '../api';
import { pickMetric, sumDist } from './qualityMetrics';

const d = (A: number, B: number, C: number, D: number, score: number): GradeDist => {
  const n = A + B + C + D;
  return { n, n_none: 0, n_ng: 0, counts: { A, B, C, D, E: 0 }, shares: { A: A / n, B: B / n, C: C / n, D: D / n, E: 0 },
    p_le_c: (C + D) / n, p_d: D / n, p_a: A / n, score };
};

describe('grade quality (PLAN H2 · H5 · H7)', () => {
  it('roll distributions add up to the bars', () => {
    const s = sumDist([d(2, 1, 1, 0, 80), d(0, 0, 1, 1, 40), undefined])!;
    expect(s.counts).toEqual({ A: 2, B: 1, C: 2, D: 1, E: 0 });
    expect(s.p_le_c).toBeCloseTo(3 / 6, 9);
    expect(s.score).toBeCloseTo((80 * 4 + 40 * 2) / 6, 9);
    expect(sumDist([undefined])).toBeNull();
  });
  it('the default index is the final grade; the URL and an earlier choice win', () => {
    expect(pickMetric(null, 'x.none', ['final_grade', 'Tilt'])).toBe('final_grade');
    expect(pickMetric('Tilt', 'x.none', ['final_grade', 'Tilt'])).toBe('Tilt');
    expect(pickMetric('nope', 'x.none', ['final_grade', 'Tilt'])).toBe('final_grade');
  });
});
