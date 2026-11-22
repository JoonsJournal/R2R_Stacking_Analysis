// What is open on top (ARCH_05 6.7 Esc ① — a menu · a panel · a dialog): each part says "I am open" and how it
// closes; the frame's one place for keys closes the newest first, one per Esc (REQ-본-6). No part listens for Esc.
import { useEffect, useRef } from 'react';

type Entry = { id: number; close: () => void };
const stack: Entry[] = [];
let next = 0;

/** While `open`, this part is on top; Esc (through the frame) calls `close`. */
export function useOnTop(open: boolean, close: () => void): void {
  const fn = useRef(close);
  fn.current = close;
  useEffect(() => {
    if (!open) return;
    const e: Entry = { id: ++next, close: () => fn.current() };
    stack.push(e);
    return () => { const i = stack.indexOf(e); if (i >= 0) stack.splice(i, 1); };
  }, [open]);
}

/** Close the newest thing on top; false when nothing is open. */
export function closeTop(): boolean {
  const e = stack.pop();
  if (!e) return false;
  e.close();
  return true;
}

export const onTopCount = (): number => stack.length;
