// v0.7.0 (plan 2.2): the new frame (title bar · ribbon · explorer · document tabs · status bar) and the old v0.6 frame
// (top bar + "분석 단계" side bar) live side by side until the demo. One mark at the end of the address picks the old
// one (`?shell=old`) or the new one (`?shell=new`); the choice is remembered in this browser (localStorage r2r.shell).
// Without a mark or a stored choice: VITE_R2R_SHELL (the old e2e run sets it to 'old'), else the new frame.
import { useSyncExternalStore } from 'react';
import { store, stored } from './browserStore';

export type ShellMode = 'old' | 'new';

const KEY = 'shell';
const listeners = new Set<() => void>();

function parse(v: string | null | undefined): ShellMode | null {
  return v === 'old' || v === 'new' ? v : null;
}

export function defaultShellMode(): ShellMode {
  return parse(import.meta.env.VITE_R2R_SHELL as string | undefined) ?? 'new';
}

/** The mode for this address: the mark in the address wins (and is remembered), then this browser's choice. */
export function resolveShellMode(search: string, remembered: string | null, fallback: ShellMode): ShellMode {
  return parse(new URLSearchParams(search).get(KEY)) ?? parse(remembered) ?? fallback;
}

let current: ShellMode | null = null;

export function shellMode(): ShellMode {
  if (current) return current;
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const mark = parse(new URLSearchParams(search).get(KEY));
  if (mark) store(KEY, mark);
  current = resolveShellMode(search, stored(KEY), defaultShellMode());
  return current;
}

/** Switch frames now (no reload: the screen under it — address, selection — stays as it is). */
export function setShellMode(mode: ShellMode): void {
  store(KEY, mode);
  current = mode;
  // drop a stale mark from the address so a reload keeps this choice
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has(KEY)) {
      u.searchParams.delete(KEY);
      window.history.replaceState(window.history.state, '', u.pathname + (u.search ? u.search : '') + u.hash);
    }
  } catch { /* no window (tests) */ }
  listeners.forEach((l) => l());
}

export function useShellMode(): ShellMode {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    shellMode,
    shellMode,
  );
}

/** (tests) forget the cached mode. */
export function resetShellModeForTest(): void {
  current = null;
}
