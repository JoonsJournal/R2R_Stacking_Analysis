// 6단계 걸음 1 나 (PRECHECK_6 §2 — the values one at a time): rc8's Bar screen reads the old store part by part. A 2판
// window gives a host instead; `useBarUI(key)` is exactly the old store's read when there is none (the old frame — the
// same subscription, nothing more heard: the lesson of rc6_anim #24) and the host's value when there is one (it does not
// listen to the old store then — a constant selector). Which values go through here and whose they are: baro/barStore.
import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { useUI } from '../store';

type UIState = ReturnType<typeof useUI.getState>;

export type BarHost = {
  get: <K extends keyof UIState>(key: K) => UIState[K] | undefined;
  /** the moved values set (6단계 요인 폭포 — a part that sets them, not only reads): it keeps what it owns and gives back the
   *  rest (the values not moved yet — the old store's still) */
  set?: (patch: Partial<UIState>) => Partial<UIState>;
  /** the window's data set — the old frame's parts that ask the server themselves ask it of this one */
  dataset?: string | null;
  /** a live value told as it changes (the group's pointer — hoverLayer: many a second, not through React's props) */
  sub?: (key: keyof UIState, fn: () => void) => () => void;
};
export const BarHostContext = createContext<BarHost | null>(null);

/** The Bar screen's setter: the window's host's in a 2판 window (it keeps the moved values — barStore.MOVED), the old store's
 *  otherwise (the very same function as before). */
export function useBarSet(): (patch: Partial<UIState>) => void {
  const host = useContext(BarHostContext);
  const own = useUI((s) => (host?.set ? null : s.set));
  const hs = host?.set;
  const via = useMemo(() => (hs ? (patch: Partial<UIState>) => { const rest = hs(patch); if (Object.keys(rest).length) useUI.getState().set(rest); } : null), [hs]);
  return via ?? own ?? useUI.getState().set;
}

/** The value `key` now (outside a render — a handler, a frame): the host's in a 2판 window, the old store's otherwise. */
export function useBarNow(): <K extends keyof UIState>(key: K) => UIState[K] {
  const host = useContext(BarHostContext);
  return useCallback(<K extends keyof UIState>(key: K) => { const v = host?.get(key); return (v === undefined ? useUI.getState()[key] : v) as UIState[K]; }, [host]);
}

/** The data set a part asks the server about: the window's in a 2판 window — none (the old frame's own) otherwise. */
export function useBarDataset(): string | null {
  return useContext(BarHostContext)?.dataset ?? null;
}

const warned = new Set<string>();
function warnOnce(key: string) { if (!warned.has(key)) { warned.add(key); console.warn(`[barHost] '${key}' read through a host that does not give it — the old store's value, not heard (move it: baro/barStore MOVED)`); } }

/** The value `key` of the Bar screen: the window's host's in a 2판 window, the old store's otherwise. */
export function useBarUI<K extends keyof UIState>(key: K): UIState[K] {
  const host = useContext(BarHostContext);
  const own = useUI((s) => (host ? undefined : s[key])); // (with a host: a constant — the old store never redraws the window)
  // (a live value: the host tells it — no host: nothing to hear, a constant)
  const subscribe = useCallback((fn: () => void) => (host?.sub ? host.sub(key, fn) : () => {}), [host, key]);
  const live = useSyncExternalStore(subscribe, () => (host?.sub ? host.get(key) : undefined));
  if (!host) return own as UIState[K];
  const v = host.sub ? live : host.get(key);
  if (v === undefined && import.meta.env.DEV) warnOnce(key); // (a host that does not give it: the old store's, unheard — barStore.MOVED only)
  return (v === undefined ? useUI.getState()[key] : v) as UIState[K]; // (not given: the old store's value as it is now)
}
