// v0.7.0 H7 (docs/v070/V070_06 7장): 발표 보기 — the explorer and the detail window folded, the ribbon down to its tab row, the
// frame's letters larger; Esc (or 보기 › 발표 보기 again) brings back what was open. Only <html data-present> changes — the
// remembered explorer · detail · ribbon states are not touched (B-14: a reload in 발표 보기 left them folded).
import { useSyncExternalStore } from 'react';

const subs = new Set<() => void>();
let on = false;
// (rc1 field F8: never on when the app starts — whatever an address or a page left behind)
try { document.documentElement.removeAttribute('data-present'); } catch { /* tests */ }

export const present = {
  on: () => on,
  toggle: () => present.set(!on),
  set: (v: boolean) => {
    if (v === on) return;
    on = v;
    try { document.documentElement.toggleAttribute('data-present', v); } catch { /* tests */ }
    subs.forEach((f) => f());
  },
};

export function usePresent(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => on, () => on);
}
