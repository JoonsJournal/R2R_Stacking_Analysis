// The one place a layer number becomes what a person reads (U-133 ADDITIONAL_DATUM · review S5-5 §3 — the server's twin is
// backend/app/layer_name.py). The engine counts a bar's product layers from 1; when the source marks its first n layers as
// dummies, a person reads the machine's number: internal + n (the bar's `dummy` in the answers — 0 until dummies are
// received, so every number reads as before). A 2판 window shows the machine's number; the old frame keeps the internal
// one (S5-5 Q7).
import { useCallback, useContext } from 'react';
import { WinHostContext } from './winStore';
import { useWinHosted } from './winOpt';

/** The number a person reads for internal layer k of a bar with `dummy` dummy layers. */
export const shownLayer = (k: number, dummy = 0): number => k + (dummy > 0 ? dummy : 0);
/** The Datum band's name (6단계 걸음 12 — S6-13 §2): its first n product layers as a person reads them ('Datum 층 6~25' on a
 *  bar with 5 dummies) — no range when n is not known (none is guessed). */
export const datumBandName = (n: number | null | undefined, dummy = 0): string =>
  n && n > 0 ? `Datum 층 ${shownLayer(1, dummy)}~${shownLayer(n, dummy)}` : 'Datum 층';
/** '{k}층' as a person reads it. */
export const layerName = (k: number, dummy = 0): string => `${shownLayer(k, dummy)}층`;

/** In a 2판 window: the machine's number; in the old frame: k as it is. */
export function useShownLayer(): (k: number, dummy?: number) => number {
  // (the 6단계 Bar windows give their options through WinOptContext and no WinHost: hosted there too — review S7-3 §2, FP 모두)
  const host = useContext(WinHostContext)?.layers, hosted = useWinHosted(), on = !!host || hosted;
  return useCallback((k: number, dummy = 0) => (on ? shownLayer(k, dummy) : k), [on]);
}
