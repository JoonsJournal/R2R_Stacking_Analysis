import { describe, expect, it } from 'vitest';
import { barDiff, rank1 } from './heatDecomp';

describe('heatmap transforms (C7 · C8)', () => {
  it('neighbour difference: bar − the bar before, NaN where either is missing', () => {
    const L = 2, n = 3, v = new Float32Array([1, 2, 4, 6, NaN, 9]); // pos 0: [1,2], pos 1: [4,6], pos 2: [NaN,9]
    const d = barDiff(v, n, L);
    expect([...d.slice(0, 2)].every(Number.isNaN)).toBe(true);
    expect([d[2], d[3]]).toEqual([3, 4]);
    expect(Number.isNaN(d[4])).toBe(true);
    expect(d[5]).toBe(3);
  });
  it('a grid that is shape × size is recovered exactly (explained 1); missing cells are skipped', () => {
    const L = 5, n = 6, u = [1, 0.5, -0.3, 0.8, 0.2], s = [2, -1, 3, 0.5, 1.5, -2];
    const v = new Float32Array(n * L);
    for (let p = 0; p < n; p++) for (let r = 0; r < L; r++) v[p * L + r] = u[r] * s[p];
    v[7] = NaN;
    const r = rank1(v, n, L);
    expect(r.explained).toBeCloseTo(1, 6);
    for (let i = 0; i < v.length; i++) if (Number.isFinite(v[i])) expect(r.fit[i]).toBeCloseTo(v[i], 4);
    expect(Math.max(...r.shape.map(Math.abs))).toBeCloseTo(1, 9);
    const noisy = v.map((x, i) => (Number.isFinite(x) ? x + (i % 2 ? 0.3 : -0.3) : x));
    const q = rank1(new Float32Array(noisy), n, L);
    expect(q.explained!).toBeGreaterThan(0.8);
    expect(q.explained!).toBeLessThan(1);
  });
});

describe('C5 세로축 전환', () => {
  it('a pattern made by the layer number is explained by the layer axis better than by time, and the other way', async () => {
    const { rowR2, toTimeGrid } = await import('./heatDecomp');
    const L = 20, n = 8;
    // bar p stacks at its own speed (p + 1 min per layer); a stripe at layers 10–12 vs a drift with the minutes
    const t = (p: number, r: number) => r * (1 + p);
    const maxT = (L - 1) * n;
    const byLayer = new Float32Array(n * L), byTime = new Float32Array(n * L);
    for (let p = 0; p < n; p++) for (let r = 0; r < L; r++) {
      byLayer[p * L + r] = r >= 10 && r <= 12 ? 5 : 0;
      byTime[p * L + r] = t(p, r) * 0.1;
    }
    const a = rowR2([byLayer], n, L)!, at = rowR2([toTimeGrid(byLayer, n, L, t, maxT)], n, L)!;
    expect(a).toBeCloseTo(1, 6);
    expect(at).toBeLessThan(a);
    const b = rowR2([byTime], n, L)!, bt = rowR2([toTimeGrid(byTime, n, L, t, maxT)], n, L)!;
    expect(bt).toBeGreaterThan(b);
  });
});
