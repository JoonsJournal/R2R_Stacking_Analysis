// 걸음 3-1 (U-152 · S7_차례0_걸음3_걸음0 §2): the set's fence narrows the tree — `only.eq` · `only.model` (same key: or ·
// keys: and · empty: all); the explorer asks with it (an equipment left with no model: hidden) and counts what is inside.
import { afterEach, describe, expect, it, vi } from 'vitest';
import './terms';
import { BaroTree, fenced } from './tree';
import { baroSource } from './explorer';
import { lastDays, sliceLists, withOnly } from './sliceLists';
import { filterCommands } from './filterCommands';
import { pickedLevel } from './pickedLevel';

const DAY: Record<string, string> = { R1: '2026-11-09T10:00:00', R2: '2026-11-12T23:00:00', R3: '2026-11-15T08:00:00', R4: '2026-11-20T01:00:00' };
const roll = (r: string) => ({ roll: r, n_bars: 3, n_all: 3, worst: 'B', start: DAY[r] });
const TREE = { n_rolls: 4, equipments: [
  { equip: 'EQ001', n_bars: 9, products: [{ product: 'CM03', n_bars: 6, rolls: [roll('R1'), roll('R2')] }, { product: 'CM05', n_bars: 3, rolls: [roll('R3')] }] },
  { equip: 'EQ002', n_bars: 3, products: [{ product: 'CM05', n_bars: 3, rolls: [roll('R4')] }] },
] };
afterEach(() => { vi.unstubAllGlobals(); });

async function ready(tree: unknown = TREE) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200,
    json: async () => (url.includes('/q/roots/') ? { state: 'ready' } : url.includes('/explorer?') ? tree : null) }) as Response));
  const t = new BaroTree('/api', () => 'w1', 1000);
  t.loadOf(t.rootRef('ds1'));
  await vi.waitFor(() => expect(t.loadOf(t.rootRef('ds1')).state).toBe('ready'));
  return t;
}
const ids = (l?: { id: string }[]) => l?.map((r) => r.id);

describe('the fence narrows the tree (걸음 3-1)', () => {
  it('fenced: only a key with ids narrows', () => {
    expect([fenced({}), fenced({ only: {} }), fenced({ only: { eq: [] } }), fenced({ only: { eq: ['EQ001'] } })]).toEqual([false, false, false, true]);
  });
  it('equipment · model: same key or · keys and · empty all', async () => {
    const t = await ready(), root = t.rootRef('ds1');
    const eq1 = { root: 'ds1', kind: 'eq', id: 'EQ001' };
    expect(ids(t.children(root, {}))).toEqual(['EQ001', 'EQ002']);
    expect(ids(t.children(root, { only: { eq: ['EQ002'] } }))).toEqual(['EQ002']);
    expect(ids(t.children(root, { only: { eq: ['EQ001', 'EQ002'] } }))).toEqual(['EQ001', 'EQ002']);
    expect(ids(t.children(eq1, { only: { model: ['CM05'] } }))).toEqual(['EQ001|CM05']);
    expect(ids(t.children(eq1, { only: { eq: ['EQ001'], model: ['CM03'] } }))).toEqual(['EQ001|CM03']);
    expect(t.inFence({ root: 'ds1', kind: 'roll', id: 'EQ002|CM05|R4' }, { only: { eq: ['EQ001'], model: ['CM05'] } })).toBe(false);
    expect(t.inFence({ root: 'ds1', kind: 'roll', id: 'EQ001|CM05|R3' }, { only: { eq: ['EQ001'], model: ['CM05'] } })).toBe(true);
  });
  it('the explorer asks with it: an equipment left with no model is hidden · the counts are what is inside', async () => {
    const t = await ready(), root = t.rootRef('ds1');
    const src = baroSource({ tree: t, root: 'ds1', rootName: 'ds', others: [], filter: '', go: () => {}, fence: { only: { model: ['CM03'] } } });
    expect(ids(src.children(root))).toEqual(['EQ001']);
    expect([src.info({ root: 'ds1', kind: 'eq', id: 'EQ001' }).count, src.info(root).count]).toEqual(['롤 2', '롤 2']); // (the data set's row: inside too)
    expect(ids(src.children({ root: 'ds1', kind: 'eq', id: 'EQ001' }))).toEqual(['EQ001|CM03']); // (an equipment's rows: its models inside)
  });
  it('걸음 3-2 the slice: equipment all · models of the equipment kept · the counts inside · every id = all (an empty key)', async () => {
    const t = await ready();
    const a = sliceLists(t, 'ds1', {})!, b = sliceLists(t, 'ds1', { only: { eq: ['EQ002'] } })!, c = sliceLists(t, 'ds1', { only: { model: ['CM05'] } })!;
    expect([a.eq.map((x) => `${x.id}:${x.rolls}`), a.model.map((x) => `${x.id}:${x.rolls}`), a.rolls, a.bars]).toEqual([['EQ001:3', 'EQ002:1'], ['CM03:2', 'CM05:2'], 4, 12]);
    expect([b.model.map((x) => x.id), b.rolls, b.bars]).toEqual([['CM05'], 1, 3]);
    expect([c.rolls, c.bars]).toEqual([2, 6]);
    expect(withOnly({ only: { model: ['CM03'] } }, 'eq', ['EQ001', 'EQ002'], ['EQ001', 'EQ002'])).toEqual({ only: { model: ['CM03'], eq: [] } });
    expect(withOnly({}, 'eq', ['EQ002'], ['EQ001', 'EQ002'])).toEqual({ only: { eq: ['EQ002'] } });
  });
  it('걸음 3-5 the period: a roll whose start date is in it (both ends in) · and the other keys · the explorer hides an equipment left with none', async () => {
    const t = await ready(), root = t.rootRef('ds1');
    const rolls = (f: Parameters<typeof sliceLists>[2]) => sliceLists(t, 'ds1', f)!.rolls;
    expect([rolls({ period: ['2026-11-12', '2026-11-15'] }), rolls({ period: ['2026-11-13', '2026-11-14'] }), rolls({ period: ['2026-11-12', '2026-11-20'], only: { eq: ['EQ001'] } })]).toEqual([2, 0, 2]);
    const src = baroSource({ tree: t, root: 'ds1', rootName: 'ds', others: [], filter: '', go: () => {}, fence: { period: ['2026-11-09', '2026-11-12'] } });
    expect([ids(src.children(root)), ids(src.children({ root: 'ds1', kind: 'eq', id: 'EQ001' }))]).toEqual([['EQ001'], ['EQ001|CM03']]);
  });
  it('S7-23 §3 the period keeps the rolls that OVERLAP it — begun before and running in · not begun after its end · not ended before its start', async () => {
    const ends: Record<string, string> = { R1: '2026-11-10T04:00:00', R2: '2026-11-13T06:00:00', R3: '2026-11-15T20:00:00', R4: '2026-11-20T09:00:00' };
    const withEnds = { ...TREE, equipments: TREE.equipments.map((e) => ({ ...e, products: e.products.map((p) => ({ ...p, rolls: p.rolls.map((r) => ({ ...r, end: ends[r.roll] })) })) })) };
    const t = await ready(withEnds);
    const rolls = (f: Parameters<typeof sliceLists>[2]) => sliceLists(t, 'ds1', f)!.rolls;
    // R2 (11/12 23:00 → 11/13 06:00) runs into 11/13 ~ 11/14; R1 (11/09 → 11/10 04:00) runs into 11/10 10:00-; R3 begins after 11/14
    expect([rolls({ period: ['2026-11-13', '2026-11-14'] }), rolls({ period: ['2026-11-10T03:00:00', '2026-11-11'] }), rolls({ period: ['2026-11-10T05:00:00', '2026-11-11'] }), rolls({ period: ['2026-11-16', '2026-11-19'] })])
      .toEqual([1, 1, 0, 0]);
  });
  it('걸음 3-5 the period\'s quick choices count back from the data\'s last day (its first day the floor) · all = none', async () => {
    const L = sliceLists(await ready(), 'ds1', {})!;
    expect([L.days, lastDays(L, 7), lastDays(L, 28), lastDays(L, null)]).toEqual([['2026-11-09', '2026-11-20'], ['2026-11-14', '2026-11-20'], ['2026-11-09', '2026-11-20'], undefined]);
  });
  it('걸음 3-5 거르기: a row in the set acts on the set · out of it on the row · a key replaced, the others kept', async () => {
    const t = await ready(), cmds = filterCommands(t), got: unknown[] = [];
    const r = (id: string) => ({ root: 'ds1', kind: 'roll', id });
    const run = (id: string, c: Record<string, unknown>) => cmds.find((x) => x.id === id)!.run!({ win: null, members: [], fence: { only: { model: ['CM03'] } }, setFence: (f: unknown) => got.push(f), ...c } as never);
    run('baro.filter.period', { members: [r('EQ001|CM03|R1'), r('EQ001|CM05|R3')], hit: r('EQ001|CM03|R1'), hits: [r('EQ001|CM03|R1')] });
    run('baro.filter.period', { members: [r('EQ001|CM03|R1'), r('EQ001|CM05|R3')], hit: r('EQ002|CM05|R4') });
    run('baro.filter.eq', { members: [{ root: 'ds1', kind: 'eq', id: 'EQ002' }] });
    expect(got).toEqual([{ only: { model: ['CM03'] }, period: ['2026-11-09', '2026-11-15'] }, { only: { model: ['CM03'] }, period: ['2026-11-20', '2026-11-20'] }, { only: { model: ['CM03'], eq: ['EQ002'] } }]);
  });
  it('7단계 걸음 3-4 빼고 거르기: the equipment kept (all when none) without the place\'s — never all of them (off + why)', async () => {
    const t = await ready(), cmds = filterCommands(t), got: unknown[] = [];
    const e = (id: string) => ({ root: 'ds1', kind: 'eq', id });
    const out = cmds.find((x) => x.id === 'baro.filter.eqOut')!;
    const c = (fence: unknown, hits: unknown[]) => ({ win: 'w1', members: [], fence, setFence: (f: unknown) => got.push(f), hit: hits[0], hits, place: 'row' }) as never;
    expect(out.place?.at).toEqual(['row', 'cell', 'region']);
    expect(cmds.find((x) => x.id === 'baro.filter.eq')!.place?.at).toEqual(['row', 'cell', 'region']);
    out.run!(c({}, [e('EQ001')]));
    out.run!(c({ only: { eq: ['EQ001', 'EQ002'], model: ['CM05'] } }, [e('EQ002')]));
    expect(got).toEqual([{ only: { eq: ['EQ002'] } }, { only: { eq: ['EQ001'], model: ['CM05'] } }]);
    expect(out.when!(c({}, [e('EQ001'), e('EQ002')]))).toBe('baro.off.nothingLeft');
    expect(out.when!(c({}, [e('EQ001')]))).toBeNull();
    expect(out.hide!(c({}, [{ root: 'ds1', kind: 'roll', id: 'EQ001|CM03|R1' }]))).toBe(true);
  });
  it('걸음 3-6 pickedLevel: nothing picked — no filter D · filtered F with the counts inside · one equipment E1 · one × one model EP (S7-12 물음 4)', async () => {
    const t = await ready(), lv = (fence: Parameters<typeof pickedLevel>[2]['fence']) => { const p = pickedLevel([], t, { fence, root: 'ds1' }); return `${p.level} ${p.n.eq}·${p.n.model}·${p.n.ep}·${p.n.roll}`; };
    expect([lv({}), lv({ only: { model: ['CM05'] } }), lv({ only: { eq: ['EQ001'] } }), lv({ only: { eq: ['EQ001'], model: ['CM03'] } }), lv({ period: ['2026-11-19', '2026-11-21'] })])
      .toEqual(['D 0·0·0·0', 'F 2·1·2·2', 'E1 1·2·2·3', 'EP 1·1·1·2', 'EP 1·1·1·1']);
    expect(pickedLevel([{ root: 'ds1', kind: 'roll', id: 'EQ001|CM03|R1' }], t, { fence: { only: { eq: ['EQ002'] } }, root: 'ds1' }).level).toBe('R1'); // (a pick: its own level)
  });
});
