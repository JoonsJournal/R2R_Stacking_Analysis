// One roll with extreme values (5× the others): the colour of the other rolls' cells must not depend
// on the selection in fixed mode, and every panel uses one pooled range in auto mode.
import { describe, expect, it } from 'vitest';
import { layerScale } from './layerScale';
import { rgbAt } from './matrixColor';

const L = 400, N = 6;
function roll(amp: number, seed: number): Float32Array {
  const v = new Float32Array(N * L);
  let s = seed;
  for (let p = 0; p < N; p++) for (let l = 0; l < L; l++) {
    s = (s * 16807) % 2147483647;
    v[p * L + l] = amp * ((l - L / 2) / (L / 2)) + (s / 2147483647 - 0.5); // linear ±amp + noise
  }
  return v;
}
const A = roll(8, 1), B = roll(8, 2), C = roll(40, 3); // C = 5× the others
const cell = (g: Float32Array, p: number, l: number) => g[p * L + l - 1];
const colourOf = (sc: ReturnType<typeof layerScale>, g: Float32Array) => [3, 120, 200, 350].map((l) => rgbAt(sc, cell(g, 2, l)).map(Math.round).join(','));

describe('layer heatmap colour range shared across selected rolls', () => {
  it('fixed: other rolls keep their colours whatever is selected with them', () => {
    const ab = layerScale([A, B], 'diverging', 'fixed', 10);
    const abc = layerScale([A, B, C], 'diverging', 'fixed', 10);
    const a = layerScale([A], 'diverging', 'fixed', 10);
    expect(abc).toEqual(ab);
    expect(colourOf(abc, A)).toEqual(colourOf(ab, A));
    expect(colourOf(a, A)).toEqual(colourOf(ab, A));
    expect(colourOf(abc, B)).toEqual(colourOf(ab, B));
  });
  it('auto: one pooled range for every panel, widened by the extreme roll (no per-roll range)', () => {
    const ab = layerScale([A, B], 'diverging', 'auto', 10);
    const abc = layerScale([A, B, C], 'diverging', 'auto', 10);
    expect(ab.hi).toBeGreaterThan(7);
    expect(ab.hi).toBeLessThan(9);
    expect(abc.hi).toBeGreaterThan(30); // the extreme roll sets the shared range…
    expect(abc.lo).toBe(-abc.hi);
    // …and A is drawn with that same range (paler), not with an A-only range
    const perRollA = layerScale([A], 'diverging', 'auto', 10);
    expect(colourOf(abc, A)).not.toEqual(colourOf(perRollA, A));
    expect(colourOf(abc, A)).toEqual(colourOf(layerScale([C, B, A], 'diverging', 'auto', 10), A)); // order-free
  });
  it('sequential and difference ranges', () => {
    expect(layerScale([A], 'sequential', 'fixed', 5)).toEqual({ kind: 'sequential', lo: 0, hi: 5, invert: false });
    const d = new Float32Array([-1, 2, NaN, -3]);
    expect(layerScale([A, B], 'diverging', 'fixed', 10, d)).toMatchObject({ lo: -10, hi: 10 });
    expect(layerScale([A, B], 'diverging', 'auto', 10, d)).toMatchObject({ lo: -3, hi: 3 });
  });
});
