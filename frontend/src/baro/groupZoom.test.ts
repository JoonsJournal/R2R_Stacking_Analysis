// The group's zoom read by another kind: as it is ([a, b]) · kept by the FP run chart for the same rolls (any order) · for
// other rolls (the whole axis) · anything else (none) — never an object where a pair is read (the blank page before).
import { describe, expect, it } from 'vitest';
import { groupZoom, zoomFor } from './groupZoom';

describe('the group zoom for another kind', () => {
  const mine = zoomFor('ds1', 'EQ001', 'CM03', ['R1', 'R2']);
  it('as it is', () => { expect(groupZoom([3, 8], mine)).toEqual([3, 8]); });
  it("the FP run chart's kept one — for the same rolls (any order): its pair", () => {
    expect(groupZoom({ v: [2, 7], for: 'ds1|EQ001|CM03|R2|R1' }, mine)).toEqual([2, 7]);
  });
  it('kept for other rolls, data set or model: the whole axis', () => {
    for (const f of ['ds1|EQ001|CM03|R1', 'ds2|EQ001|CM03|R1|R2', 'ds1|EQ001|CM04|R1|R2', 'ds1|EQ001|CM03|R1|R3']) expect(groupZoom({ v: [2, 7], for: f }, mine)).toBeNull();
  });
  it('anything else: none', () => {
    for (const v of [null, undefined, 'x', [1], [1, 'a'], { v: 'x', for: mine }, { a: 1 }]) expect(groupZoom(v, mine)).toBeNull();
  });
});
