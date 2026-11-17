// RC6 MULTIWINDOW 2.1 · 2.4: what a window takes from the others — never its own, never an older one, nothing with 🔗 off,
// not the zoom with 📌; the pointer goes to the listeners (the marks layers), not into the React state.
import { beforeEach, describe, expect, it } from 'vitest';
import { WIN_ID, __test, getPointer, setLinked, setPinned, subscribePointer } from './link';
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
  it('the pointer is not in the React store', () => {
    expect('rollHover' in useUI.getState()).toBe(false);
  });
});
