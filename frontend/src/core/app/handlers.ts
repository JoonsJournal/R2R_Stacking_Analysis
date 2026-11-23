// What a window's body does for a command that needs its drawing (ARCH_05 6.4 `needs: 'view'` — stage 4 차례 4 걸음 9):
// the body says its handlers; the command asks the window in use. A window in another browser window is asked later.
import { useEffect, useRef } from 'react';

const reg = new Map<string, Map<string, () => boolean | void>>();

/** The body of window `win` does these (by command id); a handler may say false = not now (nothing to act on). */
export function useWindowHandlers(win: string, handlers: Record<string, () => boolean | void>): void {
  const cur = useRef(handlers); cur.current = handlers;
  useEffect(() => {
    const m = new Map<string, () => boolean | void>();
    for (const id of Object.keys(cur.current)) m.set(id, () => cur.current[id]?.());
    reg.set(win, m);
    return () => { if (reg.get(win) === m) reg.delete(win); };
  }, [win, Object.keys(handlers).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Ask window `win` to do `id`: false when it has no such handler (or said not now). */
export function runHandler(win: string | null, id: string): boolean {
  const f = win ? reg.get(win)?.get(id) : undefined;
  if (!f) return false;
  return f() !== false;
}
/** Whether window `win` can do `id` now. */
export const hasHandler = (win: string | null, id: string): boolean => !!(win && reg.get(win)?.has(id));
