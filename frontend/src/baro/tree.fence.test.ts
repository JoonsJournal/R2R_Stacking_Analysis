// 걸음 3-1 (U-152 · S7_차례0_걸음3_걸음0 §2): the set's fence narrows the tree — `only.eq` · `only.model` (same key: or ·
// keys: and · empty: all); the explorer asks with it (an equipment left with no model: hidden) and counts what is inside.
import { afterEach, describe, expect, it, vi } from 'vitest';
import './terms';
import { BaroTree, fenced } from './tree';
import { baroSource } from './explorer';

const roll = (r: string) => ({ roll: r, n_bars: 3, n_all: 3, worst: 'B', start: null });
const TREE = { n_rolls: 4, equipments: [
  { equip: 'EQ001', n_bars: 9, products: [{ product: 'CM03', n_bars: 6, rolls: [roll('R1'), roll('R2')] }, { product: 'CM05', n_bars: 3, rolls: [roll('R3')] }] },
  { equip: 'EQ002', n_bars: 3, products: [{ product: 'CM05', n_bars: 3, rolls: [roll('R4')] }] },
] };
afterEach(() => { vi.unstubAllGlobals(); });

async function ready() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200,
    json: async () => (url.includes('/q/roots/') ? { state: 'ready' } : url.includes('/explorer?') ? TREE : null) }) as Response));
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
    expect(src.info({ root: 'ds1', kind: 'eq', id: 'EQ001' }).count).toBe('롤 2');
    expect(ids(src.children({ root: 'ds1', kind: 'eq', id: 'EQ001' }))).toEqual(['EQ001|CM03']); // (an equipment's rows: its models inside)
  });
});
