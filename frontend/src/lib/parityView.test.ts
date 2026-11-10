import { describe, expect, it } from 'vitest';
import type { LayerSeries } from '../api';
import { colorValues } from './colors';
import { heatRows, nearestVisible, rowTicks, stepVisible, visibleIdx, visiblePos } from './parityView';

const bar = (first: number, n: number) => {
  const z = Array.from({ length: n }, (_, i) => first + i);
  return { z, odd: z.map((l) => l % 2 === 1) };
};

describe('parity view: the shown layers (D2 2.8)', () => {
  it('전체 / 홀수층 / 짝수층 with an even and an odd layer count, and a bar without layers 1…20', () => {
    for (const [first, n] of [[1, 120], [1, 121], [37, 64]] as const) {
      const { z, odd } = bar(first, n);
      expect(visibleIdx(odd, 'all')).toHaveLength(n);
      const o = visibleIdx(odd, 'odd'), e = visibleIdx(odd, 'even');
      expect(o.length + e.length).toBe(n);
      expect(o.every((i) => z[i] % 2 === 1) && e.every((i) => z[i] % 2 === 0)).toBe(true);
    }
    expect(visibleIdx(bar(1, 121).odd, 'odd')).toHaveLength(61);
    expect(visibleIdx(bar(37, 64).odd, 'odd')[0]).toBe(0); // layer 37
  });
  it('the odd column decides, not the layer number (LAYER_NAME, D4)', () => {
    expect(visibleIdx([true, true, false], 'odd')).toEqual([0, 1]);
  });
  it('a hidden layer moves to the nearest shown one; a tie goes to the lower layer', () => {
    const { z, odd } = bar(1, 10); // layers 1…10
    const o = visibleIdx(odd, 'odd'); // 1, 3, 5, 7, 9
    expect(z[nearestVisible(o, 3, z)!]).toBe(3); // layer 4 → 3 (tie 3 / 5)
    expect(z[nearestVisible(o, 9, z)!]).toBe(9); // layer 10 → 9
    expect(nearestVisible(o, 4, z)).toBe(4); // shown stays
    const e = visibleIdx(odd, 'even');
    expect(z[nearestVisible(e, 0, z)!]).toBe(2); // layer 1 → 2
    expect(nearestVisible([], 0, z)).toBeNull();
  });
  it('slider and ↑/↓ steps go over the shown layers only, stopping at the ends', () => {
    const { z, odd } = bar(1, 10);
    const o = visibleIdx(odd, 'odd');
    expect(z[stepVisible(o, 0, 1, z)!]).toBe(3);
    expect(z[stepVisible(o, 0, 10, z)!]).toBe(9); // Shift = 10, clamped
    expect(z[stepVisible(o, 8, -1, z)!]).toBe(7);
    expect(z[stepVisible(o, null, 1, z)!]).toBe(1); // nothing selected: ↑ from the bottom
    expect(z[stepVisible(o, null, -1, z)!]).toBe(9);
    expect(z[stepVisible(o, 3, 1, z)!]).toBe(5); // from a hidden layer (4 → its 3) one up
    expect(visiblePos(o, 8, z)).toBe(4); // "홀수층 5 / 5"
  });
});

describe('③ layer heatmap rows', () => {
  it('rows = that parity\'s layer numbers over the selected rolls, ticks are layer numbers', () => {
    const a = [true, false, true, false, true], b = [true, false, true, false, true, false, true]; // 5 and 7 layers
    expect(heatRows([a, b], 7, 'all')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(heatRows([a, b], 7, 'odd')).toEqual([1, 3, 5, 7]);
    expect(heatRows([a, b], 7, 'even')).toEqual([2, 4, 6]);
    expect(heatRows([undefined, [null, null, true, false]], 4, 'odd')).toEqual([3]); // a bar from layer 3 on
    expect(rowTicks([1, 3, 5, 7])).toEqual([7, 3, 1]);
    expect(rowTicks([])).toBeNull();
  });
});

describe('④ colour range auto from the shown layers', () => {
  it('a large value on a hidden layer does not stretch the range', () => {
    const n = 40;
    const L = { layer_idx: Array.from({ length: n }, (_, i) => i + 1), tx: Array(n).fill(0), ty: Array(n).fill(0),
      residual: Array.from({ length: n }, (_, i) => (i % 2 === 1 ? 50 : 1)), sx: Array(n).fill(0), sy: Array(n).fill(0), theta: Array(n).fill(0) } as unknown as LayerSeries;
    const oddShown = L.layer_idx.map((l) => l % 2 === 1);
    expect(colorValues(L, 'residual', 31, 'auto').vmax).toBe(50);
    expect(colorValues(L, 'residual', 31, 'auto', oddShown).vmax).toBe(1);
    expect(colorValues(L, 'residual', 31, 'fixed', oddShown).vmax).toBe(5); // fixed: the display table
  });
});
