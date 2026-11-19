// Odd / even layers (D4): the normalised odd column the API sends (LAYER_NAME first, else the layer
// number); the layer number's parity only when a series has none.
import type { LayerSeries } from '../api';

export function isOdd(L: Pick<LayerSeries, 'layer_idx' | 'odd'>, k: number): boolean {
  const o = L.odd?.[k];
  return o == null ? L.layer_idx[k] % 2 === 1 : o;
}

export function oddArray(L: Pick<LayerSeries, 'layer_idx' | 'odd'>): boolean[] {
  return L.layer_idx.map((_, k) => isOdd(L, k));
}
