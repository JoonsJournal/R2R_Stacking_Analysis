import { describe, expect, it } from 'vitest';
import { barQuery, search } from './searchModel';

const tree = { n_rolls: 3, n_bars: 9, equipments: [
  { equip: 'EQ003', n_bars: 6, products: [{ product: 'CM03', n_bars: 6, rolls: [{ roll: 'R00301000@1', n_bars: 3, n_all: 3, worst: 'A', start: null, end: null }, { roll: 'R00301001@2', n_bars: 3, n_all: 3, worst: 'B', start: null, end: null }] }] },
  { equip: 'EQ010', n_bars: 3, products: [{ product: '10B105', n_bars: 3, rolls: [{ roll: 'R01001000@3', n_bars: 3, n_all: 3, worst: null, start: null, end: null }] }] },
] };
const cmds = [{ id: 'win.fit', label: '모두 정렬', desc: '창을 다시 놓음', off: null }, { id: 'chart.full', label: '전체 보기', desc: '전체 범위', off: null }, { id: 'roll.layers', label: '층\n히트맵', desc: '층 히트맵', off: null }];

describe('search', () => {
  it('groups by kind, five per group with the count', () => {
    const g = search('003', { tree, cmds, bars: null, roll: null });
    expect(g.map((x) => x.key)).toEqual(['eq', 'roll']);
    expect(g[1].total).toBe(2);
    const many = search('R', { tree, cmds: [], bars: null, roll: null });
    expect(many.find((x) => x.key === 'roll')!.total).toBe(3);
  });
  it('finds a function by its name, its description and English words', () => {
    expect(search('히트', { tree, cmds, bars: null, roll: null })[0].hits[0]).toMatchObject({ kind: 'cmd', id: 'roll.layers', label: '층히트맵' });
    expect(search('fit', { tree, cmds, bars: null, roll: null })[0].hits[0]).toMatchObject({ id: 'chart.full' });
    expect(search('heat', { tree, cmds, bars: null, roll: null })[0].hits[0]).toMatchObject({ id: 'roll.layers' });
  });
  it('a bar of the roll looked at; without a roll it says to choose one; empty finds nothing', () => {
    expect(barQuery('bar 22')).toBe(22); expect(barQuery('Bar22')).toBe(22); expect(barQuery('bar')).toBeNull();
    const roll = { eq: 'EQ003', product: 'CM03', roll: 'R00301000@1' };
    const bars = [{ uid: 'u1', bar_id: 1, label: 'Bar1', status: 'valid', n_layers: 600, grade: 'A', start: null }, { uid: 'u2', bar_id: 2, label: 'Bar2', status: 'valid', n_layers: 600, grade: 'B', start: null }];
    expect(search('bar 2', { tree, cmds, bars, roll }).find((x) => x.key === 'bar')!.hits).toEqual([{ kind: 'bar', ...roll, uid: 'u2', label: 'Bar2', grade: 'B' }]);
    expect(search('bar 2', { tree, cmds, bars: null, roll: null }).find((x) => x.key === 'bar')!.note).toMatch('롤을 먼저');
    expect(search('bar 9', { tree, cmds, bars, roll }).find((x) => x.key === 'bar')!.note).toMatch('Bar 9 이 없습니다');
    expect(search('   ', { tree, cmds, bars, roll })).toEqual([]);
  });
});
