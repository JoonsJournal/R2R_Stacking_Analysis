// SP-4 step 2 (spike only — never merged): a window's options from outside. In the old frame there is no provider and the
// hook is exactly useSessionState (same keys, same storage). In the new frame a window host provides its own store.
import { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import { useSessionState } from './viewState';

export type WinOptStore = { get: (key: string) => unknown; set: (key: string, v: unknown) => void; sub: (f: () => void) => () => void };
export const WinOptContext = createContext<WinOptStore | null>(null);
const none = () => () => {};

export function useWinOpt<T>(screen: 'roll', key: string, initial: T): [T, (v: T) => void] {
  const store = useContext(WinOptContext);
  const legacy = useSessionState<T>(screen, key, initial);
  const v = useSyncExternalStore(store ? store.sub : none, () => (store ? (store.get(key) as T | undefined) : undefined));
  const set = useCallback((x: T) => { store?.set(key, x); }, [store, key]);
  return store ? [v === undefined ? initial : v, set] : legacy;
}
