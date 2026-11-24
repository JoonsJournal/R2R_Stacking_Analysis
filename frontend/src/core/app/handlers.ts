// What a window's body does for a command that needs its drawing (ARCH_05 6.4 `needs: 'view'` — stage 4 차례 4 걸음 9):
// the body says its handlers; the command asks the window in use. A window in another browser window is asked later.
import { useEffect, useRef } from 'react';

const reg = new Map<string, Map<string, () => boolean | void>>();
const cans = new Map<string, (id: string) => boolean>();

/** The body of window `win` does these (by command id); a handler may say false = not now (nothing to act on). */
export function useWindowHandlers(win: string, handlers: Record<string, () => boolean | void>, can?: (id: string) => boolean): void {
  const cur = useRef(handlers); cur.current = handlers;
  const canR = useRef(can); canR.current = can;
  useEffect(() => { const f = (id: string) => canR.current?.(id) ?? true; cans.set(win, f); return () => { if (cans.get(win) === f) cans.delete(win); }; }, [win]);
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
/** Whether window `win` can do `id` now (it has the handler and — when it says — it is not without what it acts on). */
export const hasHandler = (win: string | null, id: string): boolean => !!(win && reg.get(win)?.has(id) && (cans.get(win)?.(id) ?? true));
