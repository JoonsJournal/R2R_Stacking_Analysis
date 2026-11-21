// RC6 MULTIWINDOW 2.1 · 2.4: what a window takes from the others — never its own, never an older one, nothing with 🔗 off,
// not the zoom with 📌; the pointer goes to the listeners (the marks layers), not into the React state.
import { beforeEach, describe, expect, it } from 'vitest';
import { WIN_ID, __test, choose, clearSelection, getPointer, getSelection, setLinked, setPinned, subscribePointer, subscribeSelection } from './link';
import { useUI } from '../store';

const ptr = (from: string, seq: number, uid: string, layer: number) => ({ t: 'ptr' as const, from, seq, p: { uid, layer, play: null } });
const view = (from: string, seq: number, v: Record<string, unknown>) => ({ t: 'view' as const, from, seq, v });

describe('lib/link receive', () => {
  beforeEach(() => { __test.reset(); useUI.getState().set({ parity: 'all', rollZoom: null }); });
  it('takes another window\'s pointer and tells the listeners', () => {
    const got: string[] = [];
    const off = subscribePointer((p) => got.push(`${p.uid}:${p.layer}`));
    __test.receive(ptr('w2', 1, 'B1', 30));
    expect(getPointer()).toMatchObject({ uid: 'B1', layer: 30, from: 'w2' });
    expect(got).toEqual(['B1:30']);
    off();
  });
  it('never its own, never an older one', () => {
    __test.receive(ptr(WIN_ID, 5, 'MINE', 1));
    expect(getPointer().uid).toBeNull();
    __test.receive(ptr('w2', 3, 'B3', 3));
    __test.receive(ptr('w2', 2, 'B2', 2)); // late
    expect(getPointer().uid).toBe('B3');
  });
  it('view: parity and zoom from another window; 📌 keeps the zoom; 🔗 off takes nothing', () => {
    __test.receive(view('w2', 1, { parity: 'odd', rollZoom: [1, 3] }));
    expect(useUI.getState().parity).toBe('odd');
    expect(useUI.getState().rollZoom).toEqual([1, 3]);
    setPinned(true);
    __test.receive(view('w2', 2, { parity: 'even', rollZoom: [4, 6] }));
    expect(useUI.getState().parity).toBe('even');
    expect(useUI.getState().rollZoom).toEqual([1, 3]);
    setPinned(false); setLinked(false);
    __test.receive(view('w2', 3, { parity: 'all' }));
    __test.receive(ptr('w2', 4, 'B9', 9));
    expect(useUI.getState().parity).toBe('even');
    expect(getPointer().uid).toBeNull();
  });
  it('MULTIWINDOW 4.3: a hidden window holds the view (no fetch, no draw) and the pointer; nothing is lost', () => {
    const g = globalThis as { document?: unknown };
    const had = g.document;
    g.document = { visibilityState: 'hidden' };
    try {
      __test.receive(view('w3', 1, { parity: 'odd', rollZoom: [2, 4] }));
      __test.receive(ptr('w3', 2, 'B7', 7));
      expect(useUI.getState().parity).toBe('all');      // not applied yet
      expect(__test.held()).toEqual({ parity: 'odd', rollZoom: [2, 4] });
      expect(getPointer()).toMatchObject({ uid: 'B7', layer: 7 }); // kept, drawn when shown
    } finally { g.document = had; }
  });
  it('the pointer is not in the React store', () => {
    expect('rollHover' in useUI.getState()).toBe(false);
  });
});

describe('lib/link selection (RC7 2-1 · 2-3 · 2-4)', () => {
  beforeEach(() => { __test.reset(); });
  const sel = (from: string, at: number, uid: string, layer: number | null) =>
    ({ t: 'sel' as const, from, seq: 1, s: { roll: 'R1', uid, layer, span: null, from, at, n: 1 } });
  it('a choice here: a new bar clears the old layer, the same bar keeps it (a chart without layers passes it on)', () => {
    choose({ roll: 'R1', uid: 'B1', layer: 120 });
    expect(getSelection()).toMatchObject({ uid: 'B1', layer: 120, from: WIN_ID });
    choose({ uid: 'B1' });
    expect(getSelection().layer).toBe(120);
    choose({ uid: 'B2' });
    expect(getSelection()).toMatchObject({ uid: 'B2', layer: null });
  });
  it('the later act wins across windows, whichever window it came from; the same thing again still counts', () => {
    const got: string[] = [];
    const off = subscribeSelection(() => got.push(`${getSelection().uid}:${getSelection().layer}`));
    __test.receive(sel('w2', Date.now() + 1000, 'B5', 7));
    __test.receive(sel('w3', Date.now() + 500, 'B9', 1)); // (an older act arriving late)
    expect(getSelection()).toMatchObject({ uid: 'B5', layer: 7 });
    __test.receive(sel('w3', Date.now() + 2000, 'B5', 7)); // (the same again, later — taken)
    expect(getSelection().from).toBe('w3');
    choose({ uid: 'B6', layer: 3 }); // (here, after them)
    expect(getSelection()).toMatchObject({ uid: 'B6', from: WIN_ID });
    expect(got).toEqual(['B5:7', 'B5:7', 'B6:3']);
    off();
  });
  it('clearSelection lets go of bar, layer and span', () => {
    choose({ roll: 'R1', uid: 'B1', layer: 3, span: { bars: ['B1', 'B2'], layers: null } });
    clearSelection();
    expect(getSelection()).toMatchObject({ roll: 'R1', uid: null, layer: null, span: null });
  });
});
