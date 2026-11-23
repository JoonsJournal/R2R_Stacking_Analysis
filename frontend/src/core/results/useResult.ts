// A window's result (ARCH_04 6.1 · 6.4 — stage 4 차례 4 걸음 7): the window says its question; the frame's one store asks
// the server (one question once — several windows share it), keeps the answer with its stamp and tells the cell's state.
// The window never fetches and never writes a waiting word — the frame's `CellSay` does (core/frame).
import { createContext, useContext, useEffect, useState } from 'react';
import type { Results } from './store';
import type { Cell, Piece, Question } from './types';

export const ResultsContext = createContext<Results | null>(null);

export function useResult(win: string, q: Question | null, piece: Piece, o?: { start?: 'auto' | 'ask' }):
  { cell: Cell | null; start: () => void; leave: () => void } {
  const store = useContext(ResultsContext);
  const [cell, setCell] = useState<Cell | null>(null);
  const key = q ? `${JSON.stringify(q)}|${piece}|${o?.start ?? 'auto'}` : '';
  useEffect(() => {
    if (!store) return;
    return store.watch(win, q, piece, setCell, o);
  }, [store, win, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { cell, start: () => store?.start(win), leave: () => { void store?.leave(win); } };
}
