// What a window's body does for a command that needs its drawing (ARCH_05 6.4 `needs: 'view'` — stage 4 차례 4 걸음 9):
// the body says its handlers; the command asks the window in use. A window in another browser window is asked later.
import { useEffect, useRef } from 'react';

type Handlers = Record<string, () => boolean | void>;
const reg = new Map<string, (id: string) => (() => boolean | void) | undefined>();
const cans = new Map<string, (id: string) => boolean>();

/** The body of window `win` does these (by command id); a handler may say false = not now (nothing to act on). A ref:
 *  the handlers as they are when asked (S4-60 (ㄴ) — a part that gives its own by name; nobody lists them again). */
export function useWindowHandlers(win: string, handlers: Handlers | { current: Handlers }, can?: (id: string) => boolean): void {
  const live = 'current' in handlers && typeof handlers.current === 'object';
  const cur = useRef<Handlers>({}); cur.current = live ? (handlers as { current: Handlers }).current : (handlers as Handlers);
  const src = useRef(handlers); src.current = handlers;
  const canR = useRef(can); canR.current = can;
  useEffect(() => { const f = (id: string) => canR.current?.(id) ?? true; cans.set(win, f); return () => { if (cans.get(win) === f) cans.delete(win); }; }, [win]);
  useEffect(() => {
    const now = (): Handlers => (live ? (src.current as { current: Handlers }).current : cur.current);
    const f = (id: string) => (now()[id] ? () => now()[id]?.() : undefined);
    reg.set(win, f);
    return () => { if (reg.get(win) === f) reg.delete(win); };
  }, [win, live]);
}

/** Ask window `win` to do `id`: false when it has no such handler (or said not now). */
export function runHandler(win: string | null, id: string): boolean {
  const f = win ? reg.get(win)?.(id) : undefined;
  if (!f) return false;
  return f() !== false;
}
/** Whether window `win` can do `id` now (it has the handler and — when it says — it is not without what it acts on). */
export const hasHandler = (win: string | null, id: string): boolean => !!(win && reg.get(win)?.(id) && (cans.get(win)?.(id) ?? true));
