// NOTE_1201b §2: the detail pane's mount points for a kind's tab parts — the pane gives a node per tab while it follows a
// window whose kind fills that tab; the board draws the parts into them (a portal — the window's own props, no second
// resolve). One node per tab: the pane follows one window.
import { useSyncExternalStore } from 'react';
import type { DetailTabKey } from '../windows/kind';

const nodes = new Map<DetailTabKey, HTMLElement | null>();
const subs = new Set<() => void>();
/** The pane's ref callback for a tab's node (null when it goes). */
export function setDetailSlot(tab: DetailTabKey, el: HTMLElement | null): void {
  if ((nodes.get(tab) ?? null) === el) return;
  nodes.set(tab, el);
  subs.forEach((f) => f());
}
export const detailSlot = (tab: DetailTabKey): HTMLElement | null => nodes.get(tab) ?? null;
/** The node of a tab now (the board's portal) — redrawn when the pane gives another. */
export function useDetailSlot(tab: DetailTabKey): HTMLElement | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => detailSlot(tab), () => null);
}
