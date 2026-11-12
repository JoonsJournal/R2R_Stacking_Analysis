import { describe, expect, it } from 'vitest';
import { autoExaggeration, fmtUm, maxDeviation, rulerUm } from './ruler';

describe('3D deviation magnification and ruler (PLAN I5)', () => {
  it('auto fit: the largest deviation ≈ 15 % of the square', () => {
    expect(autoExaggeration(30, 10000)).toBe(50); // 30 µm × 50 = 1.5 mm = 15 % of 10 mm
    expect(autoExaggeration(0, 10000)).toBe(1);
    expect(autoExaggeration(0.5, 10000)).toBe(500); // capped
  });
  it('max deviation over corners and layers', () => {
    expect(maxDeviation({ l1_x: [3, 0], l1_y: [4, 0], l2_x: [1], l2_y: [1] })).toBe(5);
  });
  it('ruler: a 1·2·5 length whose magnified length is near 15 % of the square', () => {
    expect(rulerUm(50, 10000)).toBe(20); // 30 µm ideal → 20 or 50: log-closest is 20 (×1.5 vs ×1.67)
    expect(rulerUm(1, 10000)).toBe(2000); // 1.5 mm ideal → 2 mm
    for (const X of [1, 7, 33, 200, 500]) {
      const um = rulerUm(X, 10000);
      expect(um * X).toBeGreaterThan(1500 / 3.2);
      expect(um * X).toBeLessThan(1500 * 3.2);
      expect([1, 2, 5]).toContain(Number((um / 10 ** Math.floor(Math.log10(um) + 1e-9)).toFixed(6)));
    }
    expect(fmtUm(10)).toBe('10 µm');
    expect(fmtUm(2000)).toBe('2 mm');
    expect(fmtUm(0.5)).toBe('0.5 µm');
  });
});
