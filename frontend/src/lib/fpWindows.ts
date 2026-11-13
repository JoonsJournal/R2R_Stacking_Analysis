// W FP chart windows (PLAN bar 3.1 · 3.2): open / close / bring to front, the remembered place of each camera's
// window (this browser) and the automatic layout by the camera's corner.
import { useUI } from '../store';

export interface Rect { x: number; y: number; w: number; h: number; moved?: boolean }
const KEY = (cam: string) => `r2r.fpwin.${cam}`;
export const MIN_W = 280, MIN_H = 220;

export function toggleFp(cam: string): void {
  const { fpOpen, set } = useUI.getState();
  if (fpOpen.some((w) => w.cam === cam && !w.pin)) set({ fpOpen: fpOpen.filter((w) => !(w.cam === cam && !w.pin)) });
  else openFp(cam);
}
export function openFp(cam: string): void {
  const { fpOpen, set } = useUI.getState();
  if (fpOpen.some((w) => w.cam === cam && !w.pin)) { front(cam, null); return; }
  set({ fpOpen: [...fpOpen, { cam, pin: null, z: topZ() + 1 }] });
}
export function closeFp(cam: string, pinUid: string | null): void {
  const { fpOpen, set } = useUI.getState();
  set({ fpOpen: fpOpen.filter((w) => !(w.cam === cam && (w.pin?.uid ?? null) === pinUid)) });
}
export function closeAllFp(): void { useUI.getState().set({ fpOpen: [] }); }
export function arrangeFp(): void {
  const s = useUI.getState();
  s.fpOpen.forEach((w) => saveRect(w.cam, null));
  s.set({ fpArrange: s.fpArrange + 1 });
}
export function pinFp(cam: string, pin: { uid: string; label: string } | null): void {
  const { fpOpen, set } = useUI.getState();
  set({ fpOpen: fpOpen.map((w) => (w.cam === cam && !w.pin ? { ...w, pin } : w)) });
}
function topZ(): number { return Math.max(0, ...useUI.getState().fpOpen.map((w) => w.z)); }
export function front(cam: string, pinUid: string | null): void {
  const { fpOpen, set } = useUI.getState();
  const z = topZ() + 1;
  set({ fpOpen: fpOpen.map((w) => (w.cam === cam && (w.pin?.uid ?? null) === pinUid ? { ...w, z } : w)) });
}

export function loadRect(cam: string): Rect | null {
  try { const r = JSON.parse(localStorage.getItem(KEY(cam)) ?? 'null') as Rect | null; return r && r.moved ? r : null; } catch { return null; }
}
export function saveRect(cam: string, r: Rect | null): void {
  try { if (r) localStorage.setItem(KEY(cam), JSON.stringify(r)); else localStorage.removeItem(KEY(cam)); } catch { /* not kept */ }
}

/** W2 automatic place: by the camera's corner (FP1 top left …, a middle camera half way down), the size by how
 *  many windows are open; inside `area` (the ④ main area). */
export function autoRect(pos: string, n: number, area: DOMRect, designX = 0): Rect {
  const [w, h] = n <= 2 ? [420, 360] : n <= 4 ? [340, 280] : [300, 240];
  const left = pos === 'TL' || pos === 'BL', top = pos === 'TL' || pos === 'TR';
  // a middle camera half way down, on its own side (several middle cameras do not stack)
  const midX = designX < 0 ? area.left + area.width * 0.3 - w / 2 : designX > 0 ? area.left + area.width * 0.7 - w / 2 : area.left + (area.width - w) / 2;
  const x = left ? area.left + 8 : pos === 'mid' ? midX : area.right - w - 8;
  const y = pos === 'mid' ? area.top + (area.height - h) / 2 : top ? area.top + 8 : area.bottom - h - 8;
  return { x, y, w, h };
}

export function clampRect(r: Rect): Rect {
  const w = Math.max(MIN_W, Math.min(r.w, window.innerWidth - 8)), h = Math.max(MIN_H, Math.min(r.h, window.innerHeight - 8));
  return { ...r, w, h, x: Math.max(4, Math.min(r.x, window.innerWidth - w - 4)), y: Math.max(4, Math.min(r.y, window.innerHeight - h - 4)) };
}
