import { describe, expect, it } from 'vitest';
import type { LayerSeries } from '../api';
import { COMPONENTS, componentLayers, cornerXi, part } from './components';
import type { Pt } from './stats';

const ARMS: Pt[] = [[-500, 400], [500, 400], [500, -400], [-500, -400]];
function layers(): LayerSeries {
  const n = 5, f = (s: number) => Array.from({ length: n }, (_, k) => Math.sin(k * s));
  return {
    layer_idx: [1, 2, 3, 4, 5], tx: f(1), ty: f(2), dx: f(3), dy: f(4), rot: f(5), shear: f(6), residual: f(7), outlier_corner: f(0).map(() => -1), grade: null,
    d: { l1_x: f(1.1), l1_y: f(1.2), l2_x: f(1.3), l2_y: f(1.4), l3_x: f(1.5), l3_y: f(1.6), l4_x: f(1.7), l4_y: f(1.8) },
  };
}

describe('layer components (X2 · X3)', () => {
  it('the five parts of every corner add up to its displacement (1e-9)', () => {
    const L = layers(), xi = cornerXi(ARMS);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) {
      const s = COMPONENTS.map((c) => part(L, xi, c, i, k)).reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]);
      expect(s[0]).toBeCloseTo(L.d[`l${i + 1}_x`][k], 9);
      expect(s[1]).toBeCloseTo(L.d[`l${i + 1}_y`][k], 9);
    }
  });
  it('all components = the bar as measured; one component = only its part', () => {
    const L = layers();
    expect(componentLayers(L, ARMS, [])).toBe(L);
    expect(componentLayers(L, ARMS, [...COMPONENTS])).toBe(L);
    const t = componentLayers(L, ARMS, ['translation']);
    expect(t.d.l3_x).toEqual(L.tx);
    const r = componentLayers(L, ARMS, ['rotation']);
    expect(r.d.l1_x[2]).toBeCloseTo((-L.rot[2] / 2) * 1, 12); // TL: η = +1
  });
});
