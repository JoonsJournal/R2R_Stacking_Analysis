// v0.7.0 H4 (docs/v070/V070_09 1장): whether the DB connection window is open. Closing it never stops a load (the status
// line shows it and opens the window again).
import { useSyncExternalStore } from 'react';

const subs = new Set<() => void>();
let open = false;
export const dbWindow = {
  open: () => { open = true; subs.forEach((f) => f()); },
  close: () => { open = false; subs.forEach((f) => f()); },
  isOpen: () => open,
};
export function useDbWindow(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => open, () => open);
}
