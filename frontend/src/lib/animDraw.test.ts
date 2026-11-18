// RC6 ANIMATION 2.5 · 3 · 7.1: the playback sequence (parity, NG, span), the afterimages' alpha by age, the drawn move
// between two layers of the same parity, the robust largest move.
import { describe, expect, it } from 'vitest';
import type { FpLayers } from '../api';
import { ageStyle, buildSeq, maxMove, moveAt, moveBetween, refOf } from './animDraw';

const bar = (uid: string, roll: string, n: number, f: (k: number, c: number) => [number, number], ng = false) => {
  const layer = Array.from({ length: n }, (_, k) => k + 1), odd = layer.map((L) => L % 2 === 1);
  const vals = layer.map((_, k) => [0, 1].map((c) => f(k, c)));
  return { uid, label: uid, roll, ng, t0: null, t1: null, layer, odd, raw: vals, actual: vals, rel: vals, datum_odd: [[0, 0], [0, 0]], datum_even: [[0, 0], [0, 0]] };
};
const D: FpLayers = { equip_id: 'E', product: 'P', rolls: ['R'], cams: [{ name: 'FP1', corner: 'TL', xy: [-1, 1] }, { name: 'FP2', corner: 'TR', xy: [1, 1] }],
  bars: [bar('B1', 'R', 10, (k) => [k, 0]), bar('B2', 'R', 10, (k) => [10 + k, 0], true), bar('B3', 'R', 10, (k) => [20 + k, 0])] };

describe('animation model', () => {
  it('steps by parity, leaves NG bars out unless asked, and keeps to a span', () => {
    expect(buildSeq(D, 'all', true, null).n).toBe(30);
    expect(buildSeq(D, 'odd', true, null).n).toBe(15);
    const s = buildSeq(D, 'all', false, null);
    expect(s.n).toBe(20);
    expect(s.barOf).toEqual([0, 2]);
    expect(buildSeq(D, 'all', true, { from: ['B1', 5], to: ['B2', 3] }).n).toBe(6 + 3);
    expect(buildSeq(D, 'all', true, { from: ['B1', 1], to: ['B2', 100000] }).n).toBe(20); // (to the end of B2, not beyond)
  });
  it('gives the afterimages the ten steps of 2.5 by age', () => {
    expect([1, 2, 3, 10].map((n) => +ageStyle(n).a.toFixed(2))).toEqual([0.9, 0.81, 0.72, 0.09]);
    expect(ageStyle(1).r).toBeCloseTo(4.75);
    expect(+ageStyle(3, 3, true).a.toFixed(2)).toBe(0.09); // ("끝이 사라지게": the last of three is the faintest)
  });
  it('joins a layer to the next of its own parity (7.1 rule 2 · 4)', () => {
    const s = buildSeq(D, 'all', true, null), ref = refOf(D, 'actual');
    expect(moveBetween(D, 'actual', ref, s, 2, true)[0]![0]).toBeCloseTo(2);
    expect(moveBetween(D, 'actual', ref, s, 2.5, true)[0]![0]).toBeCloseTo(2.5); // (halfway to layer 5, the same parity's next: 2 → 4)
    expect(moveAt(D, 'rel', refOf(D, 'rel'), 2, 3)[0]![0]).toBe(23);
  });
  it('takes the usual largest move, not one camera jumping', () => {
    const J: FpLayers = { ...D, bars: D.bars.map((b) => ({ ...b, actual: b.actual.map((row) => [row[0], [(row[1][0] ?? 0) + (b.uid === 'B3' ? 300 : 0), 0]]) })) };
    const m = maxMove(J, 'actual', refOf(J, 'actual'), buildSeq(J, 'all', true, null));
    expect(m).toBeLessThan(50);
  });
});
