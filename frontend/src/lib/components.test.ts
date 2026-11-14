import { describe, expect, it } from 'vitest';
import type { LayerSeries } from '../api';
import { COMPONENTS, componentLayers, cornerXi, part, piecewiseFit, pieces } from './components';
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
  it('추세 + 흔들림 = the component (1e-9); 추세 is a line in each segment of its signal', () => {
    const L = layers();
    const segs = [{ metric: 'twist', k_start: 1, k_end: 2 }, { metric: 'twist', k_start: 3, k_end: 5 }, { metric: 'tilt_md', k_start: 4, k_end: 5 }] as never;
    expect(pieces(L.layer_idx, segs, 'rotation')).toEqual([[0, 1], [2, 4]]);
    expect(pieces(L.layer_idx, segs, 'shear')).toEqual([[0, 1], [2, 2], [3, 4]]);
    expect(pieces(L.layer_idx, null, 'scale')).toEqual([[0, 4]]);
    const f = piecewiseFit([1, 3, 10, 11, 12], [[0, 1], [2, 4]]);
    f.forEach((v, k) => expect(v).toBeCloseTo([1, 3, 10, 11, 12][k], 12));
    for (const c of COMPONENTS) {
      const a = componentLayers(L, ARMS, [c]), t = componentLayers(L, ARMS, [c], 'trend', segs), j = componentLayers(L, ARMS, [c], 'jitter', segs);
      for (const key of Object.keys(L.d)) a.d[key].forEach((v, k) => expect(t.d[key][k] + j.d[key][k]).toBeCloseTo(v, 9));
    }
    const all = componentLayers(L, ARMS, [], 'jitter', segs), tr = componentLayers(L, ARMS, [], 'trend', segs);
    for (const key of Object.keys(L.d)) L.d[key].forEach((v, k) => expect(all.d[key][k] + tr.d[key][k]).toBeCloseTo(v, 9));
  });
});
