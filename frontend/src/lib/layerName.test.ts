import { describe, expect, it } from 'vitest';
import { datumBandName, layerName, shownLayer } from './layerName';

describe('layerName (U-133 — the machine\'s layer number)', () => {
  it('no dummy layers: the number as it is', () => {
    expect([shownLayer(1), shownLayer(600, 0), layerName(20)]).toEqual([1, 600, '20층']);
  });
  it('n dummy layers: internal k reads k + n (a negative or missing n reads as 0)', () => {
    expect([shownLayer(1, 2), layerName(20, 5), shownLayer(7, -1)]).toEqual([3, '25층', 7]);
  });
  it("the Datum band's name: its n layers past the dummies · no range when n is not known (S6-13 §2)", () => {
    expect([datumBandName(20), datumBandName(20, 5), datumBandName(12, 0), datumBandName(null, 5), datumBandName(0)])
      .toEqual(['Datum 층 1~20', 'Datum 층 6~25', 'Datum 층 1~12', 'Datum 층', 'Datum 층']);
  });
});
