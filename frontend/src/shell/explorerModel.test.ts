import { describe, expect, it } from 'vitest';
import type { ExplorerTree } from '../api';
import { action, kBar, kEq, kProd, kRoll, NO_FILTER, picked, rows } from './explorerModel';

const r = (roll: string, n: number, worst: string | null, start: string) => ({ roll, n_bars: n, n_all: n, worst, start, end: start });
const T: ExplorerTree = { n_rolls: 5, n_bars: 0, equipments: [
  { equip: 'EQ10', n_bars: 30, products: [{ product: 'M1', n_bars: 30, rolls: [r('R2@b', 10, 'A', '2026-01-02'), r('R1@a', 20, 'C', '2026-01-03')] }] },
  { equip: 'EQ2', n_bars: 9, products: [{ product: 'M2', n_bars: 4, rolls: [r('R9@x', 4, 'B', '2026-01-01')] }, { product: 'M1', n_bars: 5, rolls: [r('R8@y', 5, null, '2026-01-04')] }] },
] };
const labels = (o: Set<string>, f = NO_FILTER) => rows('d:x', 'DS', T, o, f, new Map()).map((x) => `${x.level}:${x.label}`);

describe('explorer rows', () => {
  it('names in order, numbers by size (EQ2 before EQ10); closed shows the dataset only', () => {
    expect(labels(new Set())).toEqual(['d:DS']);
    expect(labels(new Set(['d:x']))).toEqual(['d:DS', 'e:EQ2', 'e:EQ10']);
    expect(labels(new Set(['d:x', kEq('EQ2')]))).toEqual(['d:DS', 'e:EQ2', 'p:M1', 'p:M2', 'e:EQ10']);
  });
  it('rolls by name or by time; the roll code without its @time', () => {
    const o = new Set(['d:x', kEq('EQ10'), kProd('EQ10', 'M1')]);
    expect(labels(o).slice(-2)).toEqual(['r:R1', 'r:R2']);
    expect(labels(o, { ...NO_FILTER, sort: 'time' }).slice(-2)).toEqual(['r:R2', 'r:R1']);
  });
  it('filters: grade B or worse and bars ≥ n keep the parents; text opens the way to a match', () => {
    const o = new Set(['d:x', kEq('EQ10'), kProd('EQ10', 'M1'), kEq('EQ2'), kProd('EQ2', 'M2'), kProd('EQ2', 'M1')]);
    expect(labels(o, { ...NO_FILTER, grade: 'B' })).toEqual(['d:DS', 'e:EQ2', 'p:M2', 'r:R9', 'e:EQ10', 'p:M1', 'r:R1']);
    expect(labels(o, { ...NO_FILTER, minBars: 10 })).toEqual(['d:DS', 'e:EQ10', 'p:M1', 'r:R1', 'r:R2']);
    expect(labels(new Set(['d:x']), { ...NO_FILTER, text: 'r9' })).toEqual(['d:DS', 'e:EQ2', 'p:M2', 'r:R9']);
  });
  it('an open roll shows its bars, or reading / the failure', () => {
    const rk = kRoll('EQ2', 'M2', 'R9@x');
    const o = new Set(['d:x', kEq('EQ2'), kProd('EQ2', 'M2'), rk]);
    expect(rows('d:x', 'DS', T, o, NO_FILTER, new Map([[rk, 'loading']])).some((x) => x.loading)).toBe(true);
    expect(rows('d:x', 'DS', T, o, NO_FILTER, new Map([[rk, { error: 'x' }]])).some((x) => x.error === 'x')).toBe(true);
    const bs = rows('d:x', 'DS', T, o, NO_FILTER, new Map([[rk, [{ uid: 'EQ2|M2|t|Bar3|S1', bar_id: 3, label: 'Bar3', status: 'valid', n_layers: 600, grade: 'B', start: null }]]]));
    expect(bs.filter((x) => x.level === 'b').map((x) => `${x.label} ${x.n}`)).toEqual(['Bar 3 600층']);
  });
});

describe('what the choice can open (U-49)', () => {
  const none = () => null;
  it('nothing → off with a reason', () => expect(action(picked([], T, none)).off).toMatch(/롤을 고르세요/));
  it('rolls of one equipment · model → roll analysis', () => {
    const p = picked([kRoll('EQ10', 'M1', 'R1@a'), kRoll('EQ10', 'M1', 'R2@b')], T, none);
    expect(p.groups).toEqual([{ eq: 'EQ10', product: 'M1', rolls: ['R1@a', 'R2@b'] }]);
    expect(p.nBars).toBe(30);
    expect(action(p)).toMatchObject({ off: null, kind: 'rolls' });
  });
  it('two models of one equipment → off; two equipments → compare', () => {
    expect(action(picked([kProd('EQ2', 'M2'), kProd('EQ2', 'M1')], T, none)).off).toMatch(/하나의 롤만/);
    expect(action(picked([kEq('EQ2'), kEq('EQ10')], T, none)).kind).toBe('compare');
  });
  it('one equipment = its first model\'s rolls', () => {
    expect(picked([kEq('EQ2')], T, none).groups).toEqual([{ eq: 'EQ2', product: 'M1', rolls: ['R8@y'] }]);
  });
  it('a bar → open the bar', () => expect(action(picked([kBar('EQ2|M2|t|Bar3|S1')], T, none)).kind).toBe('bar'));
});
