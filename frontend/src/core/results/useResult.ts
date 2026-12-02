// A window's result (ARCH_04 6.1 · 6.4 — stage 4 차례 4 걸음 7): the window says its question; the frame's one store asks
// the server (one question once — several windows share it), keeps the answer with its stamp and tells the cell's state.
// The window never fetches and never writes a waiting word — the frame's `CellSay` does (core/frame).
import { createContext, useContext, useEffect, useState } from 'react';
import type { Results } from './store';
import type { Cell, Piece, Question } from './types';

export const ResultsContext = createContext<Results | null>(null);
/** S7-75 §2 (가): a tag the frame puts around what draws beside a window (the detail pane's parts) — added to the window's key,
 *  so a part never takes the body's watch (the store keeps one per key; the same question is still asked once). */
export const ResultsScope = createContext('');

export function useResult(win: string, q: Question | null, piece: Piece, o?: { start?: 'auto' | 'ask' }):
  { cell: Cell | null; start: () => void; leave: () => void } {
  const store = useContext(ResultsContext);
  const tag = useContext(ResultsScope);
  const w = tag ? `${win}${tag}` : win;
  const [cell, setCell] = useState<Cell | null>(null);
  const key = q ? `${JSON.stringify(q)}|${piece}|${o?.start ?? 'auto'}` : '';
  useEffect(() => {
    if (!store) return;
    return store.watch(w, q, piece, setCell, o);
  }, [store, w, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { cell, start: () => store?.start(w), leave: () => { void store?.leave(w); } };
}
