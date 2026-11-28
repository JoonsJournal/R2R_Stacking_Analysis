// Review S6-23 §3 ①: the matrix's '흐리게' fades a cell without meaning toward the ramp's middle in the dark theme (white
// lifted it into a light grey); the light theme fades toward white as before; a cell with meaning is not faded.
import { afterEach, describe, expect, it } from 'vitest';
import type { RollMatrix } from '../api';
import { cellColors, type Scale } from './matrixColor';

const root = { dataset: {} as Record<string, string | undefined> };
(globalThis as unknown as { document: unknown }).document = { documentElement: root };
const set = (th: string) => { root.dataset.shell = 'v07'; root.dataset.theme = th; };
const lum = (css: string) => { const [r, g, b] = (css.match(/\d+/g) ?? []).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// three cells at the same value: no meaning (sig 0) · weak (sig 1) · meaning (sig 2)
const m = { kind: 'diverging', cells: { uid: ['a', 'b', 'c'], value: [0.1, 0.1, 0.1], sig: [0, 1, 2] } } as unknown as RollMatrix;
const s: Scale = { kind: 'diverging', lo: -1, hi: 1, invert: false };

describe("the matrix's 흐리게 by theme", () => {
  afterEach(() => set('light'));
  it('dark: a cell without meaning settles toward the paper (darker than the cell with meaning) · light: toward white', () => {
    set('dark'); const [d0, d1, d2] = cellColors(m, s, true).map(lum); const dPlain = lum(cellColors(m, s, false)[2]);
    set('light'); const [l0, , l2] = cellColors(m, s, true).map(lum);
    expect(d0).toBeLessThan(110); // (#3A4258 ≈ 64 — white mixed in gave ≈ 190)
    expect(d0).toBeLessThanOrEqual(d1 + 1);
    expect(l0).toBeGreaterThan(l2); // (light as before: lifted toward white)
    expect(d2).toBe(dPlain); // (with meaning: not faded)
  });
});
