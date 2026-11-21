// v0.7.0 H1 (docs/v070/V070_07 2장): the detail window's state — closed at first; a double click opens it on what was chosen;
// open, it follows the one selection unless pinned (고정). Width 360 ~ 560 (400 at first). This browser.
import { useSyncExternalStore } from 'react';
import { store, stored } from '../lib/browserStore';
import { getSelection, type Selection } from '../lib/link';
import { shellMode } from '../lib/shellMode';

type St = { open: boolean; pinned: Selection | null; width: number };
const subs = new Set<() => void>();
let st: St = { open: stored('detail.open') === '1', pinned: null, width: Math.min(560, Math.max(360, Number(stored('detail.width')) || 400)) };
const set = (p: Partial<St>) => {
  st = { ...st, ...p };
  store('detail.open', st.open ? '1' : null);
  store('detail.width', String(st.width));
  subs.forEach((f) => f());
};

export const detail = {
  get: () => st,
  open: () => set({ open: true }),
  close: () => set({ open: false, pinned: null }),
  toggle: () => set({ open: !st.open, pinned: st.open ? null : st.pinned }),
  pin: (on: boolean) => set({ pinned: on ? { ...getSelection() } : null }),
  width: (w: number) => set({ width: Math.min(560, Math.max(360, Math.round(w))) }),
};

export function useDetailState(): St {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => st, () => st);
}

/** U-43: in the new frame a double click on a chart point · bar · row opens the detail window (the click before it chose it);
 *  the old frame keeps v0.6 (a double click opens ④). Returns true when the double click was taken here. */
export function detailOnDouble(): boolean {
  if (shellMode() !== 'new') return false;
  detail.open();
  return true;
}
