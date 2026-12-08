// v0.7.0 (plan 2.2): the new frame (title bar · ribbon · explorer · document tabs · status bar) and the old v0.6 frame
// (top bar + "분석 단계" side bar) live side by side until the demo. One mark at the end of the address picks the old
// one (`?shell=old`) or the new one (`?shell=new`); the choice is remembered in this browser (localStorage r2r.shell).
// Without a mark or a stored choice: VITE_R2R_SHELL (the old e2e run sets it to 'old'), else the 2판 frame (U-197).
import { useSyncExternalStore } from 'react';
import { store, stored } from './browserStore';

/** `v07`: the 2판 frame (core/frame + baro) — since G4 the new frame: the old frame's door goes to it and its bridge opens
 *  rc8's frame (review G4 §2 ②). The 1판 frame (`new`) stays only by its address mark; the first frame opened stays the
 *  old one (until G10). */
export type ShellMode = 'old' | 'new' | 'v07';

const KEY = 'shell', NEW_MARKED = 'new.mark'; // (a 1판 chosen by its address mark — kept in the one key: no other r2r.* key, v07_check)
const listeners = new Set<() => void>();

function parse(v: string | null | undefined): ShellMode | null {
  return v === 'old' || v === 'new' || v === 'v07' ? v : v === NEW_MARKED ? 'new' : null;
}

export function defaultShellMode(): ShellMode {
  return parse(import.meta.env.VITE_R2R_SHELL as string | undefined) ?? 'v07'; // (U-197 · 검토 S7-146a: a browser opening first — Edge too — gets the 2판 frame)
}

/** The mode for this address: the mark in the address wins (and is remembered), then this browser's choice. */
export function resolveShellMode(search: string, remembered: string | null, fallback: ShellMode, byMark = false): ShellMode {
  const r = parse(remembered); byMark = byMark || remembered === NEW_MARKED;
  // (U-197: the 1판 frame only by its address mark — a '1판' remembered from before (a field PC that once opened it) goes to
  //  the 2판 frame; one remembered after `?shell=new` in this browser (byMark) stays — a reload drops the mark)
  return parse(new URLSearchParams(search).get(KEY)) ?? (r === 'new' && !byMark ? 'v07' : r) ?? fallback;
}

let current: ShellMode | null = null;

/** <html data-shell> — the v0.7.0 colour names and fonts apply under "new" only (styles/tokens.css); detached windows
 *  (no frame) follow the same choice, and the theme (lib/theme, H5). */
function markRoot(mode: ShellMode): void {
  try {
    const el = document.documentElement;
    el.dataset.shell = mode;
    if (mode === 'new') el.dataset.theme = stored('theme') === 'dark' ? 'dark' : 'light'; else delete el.dataset.theme; // (H5: dark in the new frame only)
  } catch { /* no document (tests) */ }
}

export function shellMode(): ShellMode {
  if (current) return current;
  const search = typeof window === 'undefined' ? '' : window.location.search;
  const inAddress = parse(new URLSearchParams(search).get(KEY));
  if (inAddress) store(KEY, inAddress === 'new' ? NEW_MARKED : inAddress);
  current = resolveShellMode(search, stored(KEY), defaultShellMode());
  if (!inAddress && current === 'v07' && stored(KEY) === 'new') store(KEY, 'v07'); // (U-197: moved once)
  markRoot(current);
  // the mark is read once: taken off the address (this history entry) so Back / a reload follow the remembered choice
  // and never an old mark (v0.7.0 G01-8)
  if (inAddress) dropMark();
  return current;
}

/** Switch frames now (no reload: the screen under it — address, selection — stays as it is). */
export function setShellMode(mode: ShellMode): void {
  store(KEY, mode === 'new' && stored(KEY) === NEW_MARKED ? NEW_MARKED : mode);
  current = mode;
  markRoot(mode);
  dropMark();
  listeners.forEach((l) => l());
}

function dropMark(): void {
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has(KEY)) {
      u.searchParams.delete(KEY);
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
    }
  } catch { /* no window (tests) */ }
}

// a page brought back from the back-forward cache keeps the frame it had then: take this browser's choice again
try {
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted || !current) return;
    const now = parse(stored(KEY)) ?? current;
    if (now !== current) { current = now; markRoot(now); listeners.forEach((l) => l()); }
  });
} catch { /* no window (tests) */ }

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
