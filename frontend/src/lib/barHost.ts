// 6단계 걸음 1 나 (PRECHECK_6 §2 — the values one at a time): rc8's Bar screen reads the old store part by part. A 2판
// window gives a host instead; `useBarUI(key)` is exactly the old store's read when there is none (the old frame — the
// same subscription, nothing more heard: the lesson of rc6_anim #24) and the host's value when there is one (it does not
// listen to the old store then — a constant selector). Which values go through here and whose they are: baro/barStore.
import { createContext, useContext } from 'react';
import { useUI } from '../store';

type UIState = ReturnType<typeof useUI.getState>;

export type BarHost = { get: <K extends keyof UIState>(key: K) => UIState[K] | undefined };
export const BarHostContext = createContext<BarHost | null>(null);

/** The value `key` of the Bar screen: the window's host's in a 2판 window, the old store's otherwise. */
export function useBarUI<K extends keyof UIState>(key: K): UIState[K] {
  const host = useContext(BarHostContext);
  const own = useUI((s) => (host ? undefined : s[key])); // (with a host: a constant — the old store never redraws the window)
  if (!host) return own as UIState[K];
  const v = host.get(key);
  return (v === undefined ? useUI.getState()[key] : v) as UIState[K]; // (not given: the old store's value as it is now)
}
