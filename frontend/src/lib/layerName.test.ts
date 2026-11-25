import { describe, expect, it } from 'vitest';
import { layerName, shownLayer } from './layerName';

describe('layerName (U-133 — the machine\'s layer number)', () => {
  it('no dummy layers: the number as it is', () => {
    expect([shownLayer(1), shownLayer(600, 0), layerName(20)]).toEqual([1, 600, '20층']);
  });
  it('n dummy layers: internal k reads k + n (a negative or missing n reads as 0)', () => {
    expect([shownLayer(1, 2), layerName(20, 5), shownLayer(7, -1)]).toEqual([3, '25층', 7]);
  });
});
