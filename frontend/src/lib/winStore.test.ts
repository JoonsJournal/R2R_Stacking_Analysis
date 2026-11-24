// 5단계 차례 0-가 (review G4 §2 ①): a window's store — the owned fields from the window (options · the group's view) and
// written back there; the rest passes through to the app store (read · followed · written there).
import { describe, expect, it } from 'vitest';
import { create } from 'zustand';
import { makeWinStore, type UIStore } from './winStore';

type S = { parity: string; selectedLayer: number | null; theme: string; set: (p: Partial<S>) => void };
const appStore = () => create<S>((set) => ({ parity: 'all', selectedLayer: null, theme: 'dark', set: (p) => set(p) }));

describe('a window\'s store (lib/winStore)', () => {
  it('owned fields come from the links · a write goes to the link (and shows at once) · the rest is the app\'s', () => {
    const app = appStore();
    let opt = 'odd'; const wrote: unknown[] = [];
    const w = makeWinStore(() => ({ parity: { get: () => opt, set: (v) => { wrote.push(v); opt = v as string; } } }), app as unknown as UIStore);
    const st = () => w.store.getState() as unknown as S;
    expect([st().parity, st().theme]).toEqual(['odd', 'dark']);
    st().set({ parity: 'even' });
    expect([st().parity, wrote, app.getState().parity]).toEqual(['even', ['even'], 'all']); // (the app's own parity untouched)
    st().set({ theme: 'light' });
    expect(app.getState().theme).toBe('light'); // (not owned — written to the app store)
    expect(st().theme).toBe('light'); // (and followed)
    app.getState().set({ parity: 'odd', theme: 'dark' });
    expect([st().parity, st().theme]).toEqual(['even', 'dark']); // (the app's change does not reach an owned field)
    w.dispose();
  });
  it('refresh reads the owned fields again (the window\'s options or view changed)', () => {
    const app = appStore();
    let sel: number | null = null;
    const w = makeWinStore(() => ({ selectedLayer: { get: () => sel } }), app as unknown as UIStore);
    sel = 4; w.refresh();
    expect((w.store.getState() as unknown as S).selectedLayer).toBe(4);
    w.dispose();
    app.getState().set({ theme: 'light' });
    expect((w.store.getState() as unknown as S).theme).toBe('dark'); // (disposed — no longer follows)
  });
});
