// v0.7.0 H7 (docs/v070/V070_06 5장): "시작" — shown by itself on a first visit (no document tabs yet), again from 홈 › 시작 or
// the tab row's [시작]. Not an address: it lies over the screen until an analysis is chosen (plan 2.1 — addresses unchanged).
import { useSyncExternalStore } from 'react';
import { stored } from '../lib/browserStore';

const subs = new Set<() => void>();
let shown = stored('doc.tabs') == null && typeof window !== 'undefined' && window.location.pathname === '/'; // (a first visit of this browser to the start address — a link to a screen goes straight there)
const emit = () => subs.forEach((f) => f());
let at: string | null = null; // the screen it was opened over (a first visit: the screen / goes to)
export const startPanel = {
  open: () => { shown = true; at = window.location.pathname; emit(); },
  close: () => { shown = false; at = null; emit(); },
  shown: () => shown,
  /** another screen chosen elsewhere (explorer, ribbon, a tab): 시작 steps aside. (Each screen mounts its own frame, so
   *  this is kept here, not in the component.) */
  screen: (path: string) => { if (!shown || path === '/') return; if (at == null) at = path; else if (at !== path) startPanel.close(); },
};
export function useStartPanel(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => shown, () => shown);
}
