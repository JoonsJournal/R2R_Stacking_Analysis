// rc5 #1 (S9a §1-4 · 검토 S7-63 §2-8): the workspace's shape 1 → 2 — the 작업판 become tabs; through `load`, the old place
// untouched. Three boards · an empty slot · a closed board · a window in no slot · a window with no frame.
import { describe, expect, it } from 'vitest';
import { load } from './load';
import { view } from './view';
import { arrangedOf, arrOf, shownTab, tabsOf } from './place';
import { boardsToTabs, movedOf } from './up';
import { keyOf } from '../targets/types';
import { ref } from '../testkit/process';

type E = { at: number; by: string; value?: unknown; gone?: true };
const head = (kind: string, host: string | null, board = 'b1', slot = '0') => ({ kind, group: 'g1', binding: { set: 'follow', pick: 'all' }, place: host ? { host, board, slot } : null });
const old = (): Map<string, E> => new Map<string, E>([
  ['win.a', { at: 10, by: 'x', value: head('chart', 'h1', 'b1', '0') }],
  ['win.b', { at: 11, by: 'x', value: head('trend', 'h1', 'b1', '1') }],
  ['win.c', { at: 12, by: 'x', value: head('chart', 'h1', 'b2', '0') }],
  ['win.d', { at: 13, by: 'x', value: head('chart', 'h1', 'b3', '2') }],
  ['win.lost', { at: 14, by: 'x', value: head('chart', 'h1', 'b9', '0') }], // (in no slot — its board gone)
  ['win.free', { at: 15, by: 'x', value: head('chart', null) }],
  ['win.fixed', { at: 18, by: 'x', value: { ...head('chart', 'h1', 'b2', '1'), binding: { set: 'follow', pick: { fixed: keyOf(ref('box', 'A1')) } } } }], // (a binding of the invented process — kept)
  ['win.dead', { at: 16, by: 'x', gone: true }],
  ['win.a.opt', { at: 17, by: 'x', value: { k: 1 } }],
  ['host.h1.boards', { at: 20, by: 'x', value: { active: 'b2', list: [
    { id: 'b1', layout: 'two', slots: ['a', 'b', null, null], name: '견줌' },
    { id: 'b2', layout: 'one', slots: ['c', 'fixed', null, null] },
    { id: 'b3', layout: 'four', slots: [null, 'dead', 'd', null] },
  ] } }],
  ['host.h1.closed', { at: 21, by: 'x', value: ['b0'] }],
  ['host.h1.side', { at: 22, by: 'x', value: { detail: { open: true } } }],
]);

describe('shape 1 → 2: the boards become tabs', () => {
  it('every window a tab in the boards\' order · the tab in use = the first window of the board in use · nothing else lost', () => {
    const m = boardsToTabs(old());
    const w = view(m);
    expect(tabsOf(w, 'h1')).toEqual(['a', 'b', 'c', 'fixed', 'd', 'lost']);
    expect(shownTab(w, 'h1')).toBe('c');
    expect(w.windows.fixed.binding).toEqual({ set: 'follow', pick: { fixed: keyOf(ref('box', 'A1')) } });
    expect(w.windows.free.place).toBeNull();
    expect(w.windows.a).toMatchObject({ kind: 'chart', opt: { k: 1 } });
    expect((m.get('win.a')!.value as Record<string, unknown>).place).toBeUndefined(); // (the head without its place)
    expect([m.has('host.h1.boards'), m.has('host.h1.closed'), m.has('host.h1.side')]).toEqual([false, false, true]);
    expect(m.get('win.a.place')).toMatchObject({ at: 10, by: 'x' }); // (stamped as its head was)
    expect(movedOf(m)).toEqual({ boards: 3, wins: 5 });
    expect(arrOf(w, 'h1')).toBeNull(); // (the board in use had one slot)
  });
  it('the board in use side by side (two · four) stays so: its windows arranged', () => {
    const src = old();
    src.set('host.h1.boards', { at: 20, by: 'x', value: { ...(src.get('host.h1.boards')!.value as object), active: 'b1' } });
    const w = view(boardsToTabs(src));
    expect([arrOf(w, 'h1')?.how, arrangedOf(w, 'h1'), tabsOf(w, 'h1')]).toEqual(['side', ['a', 'b'], ['c', 'fixed', 'd', 'lost']]);
  });
  it('through load: shape 2 empty → copied up once from shape 1, which is left as it was', () => {
    const store = new Map<string, string>();
    const raw = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
      key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } };
    const one = load('tt', 1, {}, { raw });
    for (const [k, e] of old()) if (e.gone) one.store.gone(k, e.at, e.by); else one.store.put(k, e.value, e.at, e.by);
    const before = JSON.stringify([...store].filter(([k]) => k.includes('.ws1.')).sort());
    const two = load('tt', 2, { 1: boardsToTabs }, { raw });
    expect(two.from).toEqual({ copiedFrom: 1 });
    expect(tabsOf(view(two.model), 'h1')).toEqual(['a', 'b', 'c', 'fixed', 'd', 'lost']);
    expect(JSON.stringify([...store].filter(([k]) => k.includes('.ws1.')).sort())).toBe(before);
    expect(load('tt', 1, {}, { raw }).newer).toBe(true); // (S7-63 Q1: rc4 in the same browser reads only)
  });
});
