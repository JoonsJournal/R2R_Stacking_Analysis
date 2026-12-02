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
  const key = q ? `${JSON.stringify(q)}|${piece}|${o?.start ?? 'auto'}` : '';
  // (the cell with the key it came for — the first draw after the question changes still holds the one before: given as `old`,
  //  as the store marks it a moment later; S7-78 §3 · night 12/2: a part of the answer before was asked with the next target)
  const [got, setGot] = useState<{ k: string; cell: Cell } | null>(null);
  useEffect(() => {
    if (!store) return;
    const k = `${w}#${key}`;
    return store.watch(w, q, piece, (c) => setGot({ k, cell: c }), o);
  }, [store, w, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const cell = !got ? null : got.k === `${w}#${key}` ? got.cell : got.cell.data !== undefined ? { ...got.cell, old: true } : null;
  return { cell, start: () => store?.start(w), leave: () => { void store?.leave(w); } };
}
