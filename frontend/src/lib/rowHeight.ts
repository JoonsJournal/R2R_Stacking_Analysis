// RC8 U-10 (REVIEW_NOTE_1120_1810): one row height for the line charts — the FP run chart's (its [낮게 · 보통 · 높게] and
// its drag, 140 px at first); the roll trend, the Datum trend and the quality chain draw their rows at the same height
// (the page grows downward rather than squeezing). Kept for this browser, followed by its other windows.
import { useSyncExternalStore } from 'react';

const KEY = 'r2r.roll.fp.h';
export const ROW_H_DEFAULT = 140;

function read(): number {
  try { const v = Number(localStorage.getItem(KEY)); return Number.isFinite(v) && v > 0 ? v : ROW_H_DEFAULT; } catch { return ROW_H_DEFAULT; }
}

let h = read();
const subs = new Set<() => void>();
const tell = () => { for (const f of subs) f(); };
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) { h = read(); tell(); } });

/** keep = false while dragging (kept on the drop). */
export function setRowHeight(v: number, keep = true): void {
  h = v;
  if (keep) { try { localStorage.setItem(KEY, String(v)); } catch { /* not kept */ } }
  tell();
}

export function useRowHeight(): number {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => h);
}
