import { describe, expect, it } from 'vitest';
import { deviations, repeatLayers, spanBars, valueRange, type OverRow } from './rolloverlayBody';

const row = (bars: number[][]): OverRow => ({ key: 'r', name: 'FP1 X', groups: [{ key: 'EQ1|CM1', color: 'series-1', name: 'EQ1 · CM1', bars: bars.map((v, i) => ({ uid: `b${i}`, label: `Bar${i}`, roll: 'R1@t', v })) }] });

describe('rc5 #4 ③ 겹쳐 보기 — the 튐 of a bar and the repeat layers (pure)', () => {
  it('a bar far from its group\'s middle line has the largest distance', () => {
    const d = deviations([row([[0, 0, 0], [1, 1, 1], [0, 0, 0], [9, 9, 9]])]);
    const far = [...d.entries()].sort((a, b) => b[1].dev - a[1].dev)[0];
    expect([far[0], d.get('b0')!.dev < far[1].dev]).toEqual(['b3', true]);
  });
  it('the repeat layers: the middle line\'s largest |value| first, a layer once', () => {
    expect(repeatLayers([row([[0, 5, -7], [0, 5, -7], [1, 4, -6]])], 'EQ1|CM1', 2).map((x) => x.layer)).toEqual([3, 2]);
  });
});

describe('이 구간 겹쳐 보기 — the bars of a span (pure)', () => {
  const d = { equip_id: 'EQ1', product: 'CM1', rolls: [], cams: [], bars: ['a', 'b', 'c', 'd'].map((uid) => ({ uid })) } as unknown as Parameters<typeof spanBars>[0];
  it('first · last in either order → the bars between · none of this group → [] · no span → null', () => {
    expect(spanBars(d, ['b', 'c'])!.map((b) => b.uid)).toEqual(['b', 'c']);
    expect(spanBars(d, ['d', 'b'])!.map((b) => b.uid)).toEqual(['b', 'c', 'd']);
    expect(spanBars(d, ['x', 'y'])).toEqual([]);
    expect(spanBars(d, null)).toBeNull();
  });
});

describe('값 맞춤 — a row\'s value range (검토 S7-83 §1 ①)', () => {
  it('[가운데]: the 1 ~ 99 % — a far bar does not widen it · [전체]: all', () => {
    const vs = Array.from({ length: 200 }, (_, i) => (i % 2 ? 1 : -1)); // (200 values within ±1)
    const r = row([vs, [...vs.slice(0, 199), 500]]);
    expect(valueRange(r, false)).toEqual([-1, 1]);
    expect(valueRange(r, true)).toEqual([-1, 500]);
  });
});
