// v0.7 2판 4단계 차례 5 걸음 4 (the second exemplar — ④'s FP 차트 · ARCH_05 6.9 ① ②): what ④'s FP window reads of the app's
// one store (the coordinate display · the 3D section and range · layer k · parity · the moving average · the FP windows'
// scale · spans · overlays · [정렬]) from outside. In the old frame there is no host: the hook gives the store itself — the
// same object, the same reads and writes. In the 2판 frame the window host gives an object of the same shape: its options
// and the sync group's view (the body does not know which).
import { createContext, useContext } from 'react';

/** The host's object: the store's fields the window reads, `set` for the ones it writes, and the data set to ask in. */
/** The pointer of a 2판 window's group (차례 5 걸음 6): the layer this chart points at goes out (`set`), the other windows'
 *  comes in (`sub` — their own only, never this window's). The old frame: none (its hover stays its own). */
export type WinPointer = { set: (layer: number | null) => void; sub: (f: (layer: number | null) => void) => () => void };
export type WinBarHost = Record<string, unknown> & { set: (patch: Record<string, unknown>) => void; dataset?: string | null; pointer?: WinPointer };
export const WinBarContext = createContext<WinBarHost | null>(null);

/** The store in the old frame (`old` — what the body read before); the window host's object in the 2판 frame. */
export function useWinBar<T>(old: T): T {
  const host = useContext(WinBarContext);
  return (host ?? old) as T;
}
/** The data set a 2판 window asks in (none in the old frame — the app's one). */
export const useWinBarDataset = (): string | null | undefined => useContext(WinBarContext)?.dataset;
export const useWinPointer = (): WinPointer | undefined => useContext(WinBarContext)?.pointer;
