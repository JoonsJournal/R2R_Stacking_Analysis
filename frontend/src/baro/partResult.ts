// S7-73 §2 ① (found with it): the detail pane's parts ask the body's question under their own watch — the store keeps one
// watch per key, so a part on the window's own key took the body's place (after a reload both came up before the answer:
// the body never heard it). The store shares the flight by the question — nothing is asked twice.
import { useId } from 'react';
import { useResult, type Question } from '../core/results';
import type { Piece } from '../core/results/types';

export function usePartResult(win: string, q: Question | null, piece: Piece) {
  return useResult(`${win}:part${useId()}`, q, piece);
}
