// 5단계 차례 3-가 걸음 1 ~ 3 (S5_차례3가_걸음0_매트릭스.md): the roll matrix as a kind — off until its body (U-46) · what it
// takes (the model whole — the rolls and bar picked are marks) · its options by whose (the index and the columns the
// group's — the same objects as the cards').
import { describe, expect, it } from 'vitest';
import { t } from '../core/terms';
import { KINDS } from './kinds';
import { METRIC } from './cardsOptions';
import { COL, MATRIX_OPTIONS } from './matrixOptions';
import { GRID_MAP } from '../core/windows/map';
import './terms';

describe('the roll matrix — steps 1 ~ 3', () => {
  const k = KINDS.get('rollmatrix')!;
  it('on the 롤 분석 tab (big) · done (걸음 15 켬): it opens here in every build, none goes to the old frame (the ribbon\'s old row gone — one button)', () => {
    expect([k.ribbon?.[0].tab, k.ribbon?.[0].big, k.off, k.done, k.toOld]).toEqual(['tab.roll', true, undefined, true, undefined]);
  });
  it('takes the model whole — rolls · bars picked are marks (rc8\'s 둘레 · risk 2) · several models = bands (3-나 걸음 3)', () => {
    // (7단계 차례 0 걸음 1: an equipment picked → its models as bands — down from an equipment only: baro/levels.test)
    expect([k.takes.unit, k.takes.fit, k.takes.downFrom, k.takes.part, k.takes.mark, k.takes.max, k.takes.mixed]).toEqual(['product', 'both', ['eq'], 'whole', ['roll', 'bar'], 1000, 'refuse']); // (3-나: several models = bands)
  });
  it('its options by whose: the index and the columns are the group\'s — the cards\' very options', () => {
    expect(MATRIX_OPTIONS).toContain(METRIC);
    expect([COL.scope, COL.initial, COL.values?.map((x) => x.id)]).toEqual(['group', 'bar', ['bar', 'cum', 'norm', 'time']]); // (+ 경과 시간 — S5-21b)
    const by = Object.fromEntries(MATRIX_OPTIONS.map((o) => [o.key, o.scope]));
    expect(by).toEqual({ metric: 'group', col: 'group', overlay: 'window', markPh: 'window', cell: 'app', range: 'app', dim: 'kind', sort: 'window', group: 'window', onlySel: 'window', assume: 'window' }); // (+ assume — 만약 보기 ⑤) // (group — 3-나 걸음 3 · markPh — 7단계 차례 7 걸음 2)
    for (const o of MATRIX_OPTIONS) { expect(t(o.term)).not.toBe(o.term); for (const x of o.values ?? []) expect(t(x.term)).not.toBe(x.term); }
  });
});

describe('the roll matrix — step 10 (UI_02 2.2b)', () => {
  it('its map is the grid map — one object for the grid kinds', () => {
    expect(KINDS.get('rollmatrix')!.map).toBe(GRID_MAP);
    expect(GRID_MAP.map((x) => t(x.does))).toEqual(expect.arrayContaining([expect.stringContaining('두 축'), expect.stringContaining('줄을 옮김')]));
  });
});
