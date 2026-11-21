// v0.7.0 H7 (docs/v070/V070_06 7장): 발표 보기 — letters and spacing × 1.15, the explorer and the detail window folded, the
// ribbon down to its tab row; Esc (or 보기 › 발표 보기 again) brings back what was open before. This browser tab.
import { useSyncExternalStore } from 'react';
import { store, stored } from '../lib/browserStore';
import { detail } from './detailState';
import { explorerShown, setExplorerShown } from './explorerShown';

type Before = { explorer: boolean; detail: boolean; folded: boolean };
const subs = new Set<() => void>();
let on = false;
let before: Before | null = null;

function apply(v: boolean) {
  try { document.documentElement.toggleAttribute('data-present', v); } catch { /* tests */ }
}

export const present = {
  on: () => on,
  toggle: () => present.set(!on),
  set: (v: boolean) => {
    if (v === on) return;
    if (v) {
      before = { explorer: explorerShown(), detail: detail.get().open, folded: stored('ribbon.folded') === '1' };
      setExplorerShown(false);
      if (before.detail) detail.close();
      store('ribbon.folded', '1');
      window.dispatchEvent(new CustomEvent('r2r:ribbon-fold', { detail: true }));
    } else if (before) {
      setExplorerShown(before.explorer);
      if (before.detail) detail.open();
      store('ribbon.folded', before.folded ? '1' : null);
      window.dispatchEvent(new CustomEvent('r2r:ribbon-fold', { detail: before.folded }));
      before = null;
    }
    on = v;
    apply(v);
    subs.forEach((f) => f());
  },
};

export function usePresent(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => on, () => on);
}
