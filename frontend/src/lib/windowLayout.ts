// RC6 7-4 창 배치 (RC6_MULTIWINDOW 7): a separate window remembers where it was, how big, and what it showed when it is
// closed (this browser — localStorage); [창 배치 열기] opens the remembered ones again; two named layouts can be kept.
// A browser that blocks the popups says so once; more than five windows at once get a one-line memory notice.
// (A place on another monitor: Chrome opens it there when the page may — otherwise beside the main window, moved once.)
import { useEffect } from 'react';

export type Placed = { name: string; url: string; x: number; y: number; w: number; h: number; at: number };
const NOW = 'r2r.layout.now', SLOT = (n: 1 | 2) => `r2r.layout.slot${n}`, SLOT_NAME = (n: 1 | 2) => `r2r.layout.slot${n}.name`;
export const MAX_QUIET = 5;

const read = (k: string): Record<string, Placed> => { try { return JSON.parse(localStorage.getItem(k) ?? '{}') as Record<string, Placed>; } catch { return {}; } };
const write = (k: string, v: Record<string, Placed>) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: not kept */ } };

/** In a separate window: keep its place, size and address when it closes (and when it moves or resizes, lightly). */
export function useRememberWindow(): void {
  useEffect(() => {
    if (!window.opener && !window.name.startsWith('r2r-')) return; // (only the app's own separate windows)
    const keep = () => {
      const all = read(NOW);
      all[window.name || 'r2r-window'] = { name: window.name || 'r2r-window', url: location.pathname + location.search, x: window.screenX, y: window.screenY,
        w: window.outerWidth, h: window.outerHeight, at: Date.now() };
      write(NOW, all);
    };
    keep();
    const t = window.setInterval(keep, 5000); // (a move has no event: looked at every few seconds)
    window.addEventListener('pagehide', keep);
    window.addEventListener('beforeunload', keep);
    return () => { window.clearInterval(t); window.removeEventListener('pagehide', keep); window.removeEventListener('beforeunload', keep); };
  }, []);
}

export const remembered = (slot?: 1 | 2): Placed[] => Object.values(read(slot ? SLOT(slot) : NOW)).sort((a, b) => a.at - b.at);
export const slotName = (n: 1 | 2): string => { try { return localStorage.getItem(SLOT_NAME(n)) ?? (n === 1 ? '모니터 2대' : '모니터 3대'); } catch { return n === 1 ? '모니터 2대' : '모니터 3대'; } };
export function saveSlot(n: 1 | 2, name: string): number {
  const now = read(NOW);
  write(SLOT(n), now);
  try { localStorage.setItem(SLOT_NAME(n), name); } catch { /* none */ }
  return Object.keys(now).length;
}
export function forget(name: string): void { const all = read(NOW); delete all[name]; write(NOW, all); }

/** Open the remembered windows again → how many opened, how many the browser blocked. */
export function openLayout(slot?: 1 | 2): { opened: number; blocked: number; total: number } {
  const list = remembered(slot);
  let opened = 0, blocked = 0;
  for (const p of list) {
    const w = window.open(p.url, p.name, `popup,left=${Math.round(p.x)},top=${Math.round(p.y)},width=${Math.round(p.w)},height=${Math.round(p.h)}`);
    if (w) { opened++; try { w.moveTo(p.x, p.y); w.resizeTo(p.w, p.h); } catch { /* another origin or not allowed */ } } else blocked++;
  }
  return { opened, blocked, total: list.length };
}
