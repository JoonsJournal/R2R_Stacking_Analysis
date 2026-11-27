// v0.7 2판 4단계 차례 4 걸음 4 (ARCH_05 6.9 ① ② · SPIKE_4 · UI_05 1장 · 2.3): a window's options from outside its body.
// In the old frame there is no host: the hook is exactly what the body called before (useSessionState — the same keys,
// the same storage; or the body's own pair — the row height, the moving average's layers). In the 2판 frame the window
// host gives its options (the window's, its kind's, its group's, the app's — the body does not know which).
import { createContext, useCallback, useContext } from 'react';
import { useSessionState } from './viewState';

/** What a window host gives: one value by the body's key (undefined = not given — the first value) and its setter. */
export type WinOptHost = { get: (key: string) => unknown; set: (key: string, v: unknown) => void };
export const WinOptContext = createContext<WinOptHost | null>(null);

/** useSessionState in the old frame; the window's option in the 2판 frame. */
export function useWinOpt<T>(screen: 'roll' | 'bar', key: string, initial: T): [T, (v: T) => void] {
  const host = useContext(WinOptContext);
  const old = useSessionState<T>(screen, key, initial);
  const set = useCallback((x: T) => { host?.set(key, x); }, [host, key]);
  if (!host) return old;
  const v = host.get(key);
  return [v === undefined ? initial : (v as T), set];
}

/** The body's own pair in the old frame (a value it keeps elsewhere); the window's option in the 2판 frame. */
export function useWinOptOr<T>(key: string, own: [T, (v: T) => void]): [T, (v: T) => void] {
  const host = useContext(WinOptContext);
  const set = useCallback((x: T) => { host?.set(key, x); }, [host, key]);
  if (!host) return own;
  const v = host.get(key);
  return [v === undefined ? own[0] : (v as T), set];
}

/** Whether a window host gives the options (the 2판 frame) — for what only the old frame does. */
export const useWinHosted = (): boolean => useContext(WinOptContext) != null;
