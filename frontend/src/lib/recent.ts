// S4 최근 본 위치 (PLAN common 1.7): the last 5 places looked at — an equipment's rolls on ③, a bar on ④, an
// equipment's diagnosis on ② — recorded when the target changes (never a layer move inside one bar); in this browser.
export interface Place { kind: 'roll' | 'bar' | 'equip'; label: string; href: string; at: number }
const KEY = 'r2r.recent', MAX = 5;
type Listener = (p: Place[]) => void;
const listeners = new Set<Listener>();

export function recent(): Place[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Place[]; return Array.isArray(v) ? v : []; } catch { return []; }
}

/** Remember a place (the same target again moves to the top; the address without a layer / selection decides). */
export function visit(kind: Place['kind'], label: string, href: string): void {
  const base = (h: string) => h.replace(/([?&])(layer|sel|range)=[^&]*/g, '$1').replace(/[?&]+$/, '');
  const list = [{ kind, label, href, at: Date.now() }, ...recent().filter((p) => base(p.href) !== base(href))].slice(0, MAX);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* private mode */ }
  listeners.forEach((f) => f(list));
}

export function onRecent(f: Listener): () => void { listeners.add(f); return () => { listeners.delete(f); }; }
