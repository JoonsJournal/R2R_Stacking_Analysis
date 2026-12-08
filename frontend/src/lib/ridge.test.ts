// 능선 걸음 4: thinning keeps the first and last · one height scale for every row · ◂ only where the middle jumps.
import { describe, expect, it } from 'vitest';
import { changed, scaleOf, thin } from './ridge';

const row = (k: number, ys: number[]) => ({ key: `r${k}`, label: `R${k}`, x: ys.map((_, i) => i), y: ys });

describe('ridge', () => {
  it('more than 40 rows: 40 kept evenly — the first and the last always', () => {
    const t = thin(Array.from({ length: 100 }, (_, i) => i));
    expect([t.length, t[0], t[t.length - 1]]).toEqual([40, 0, 99]);
    expect(thin([1, 2, 3])).toEqual([1, 2, 3]);
  });
  it('one scale: the tallest row rises 1.6 steps — a smaller row is not stretched', () => {
    const s = scaleOf([row(0, [0, 1, 0]), row(1, [5, 9, 5])], 10);
    expect([s.span, s.k]).toEqual([4, 4]); // (1.6 × 10 / 4)
  });
  it('◂ where the middle jumps more than 95 % of the steps', () => {
    const rows = [0, 0.1, 0.2, 0.3, 5, 5.1].map((m, i) => row(i, [m, m, m]));
    expect(changed(rows)).toEqual([false, false, false, false, true, false]);
    expect(changed(rows.slice(0, 3))).toEqual([false, false, false]);
  });
});
