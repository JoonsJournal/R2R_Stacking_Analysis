// W FP chart windows (PLAN bar 3.1 · 3.2): open / close / bring to front, the remembered place of each camera's
// window (this browser) and the automatic layout by the camera's corner.
import { useUI } from '../store';
import { store as keep } from './browserStore';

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
  const [w0, h0] = n <= 2 ? [460, 400] : n <= 4 ? [360, 300] : [300, 240]; // (RC5: the tool row takes 2–3 lines)
  const w = Math.max(280, Math.min(w0, area.width - 16)); // never past the 3D (fix 1: not over the right panel)
  const h = Math.max(220, Math.min(h0, n >= 2 ? (area.height - 90) / 2 : area.height - 90)); // a top and a bottom window never overlap
  const left = pos === 'TL' || pos === 'BL', top = pos === 'TL' || pos === 'TR';
  // a middle camera half way down, on its own side (several middle cameras do not stack)
  const midX = designX < 0 ? area.left + area.width * 0.3 - w / 2 : designX > 0 ? area.left + area.width * 0.7 - w / 2 : area.left + (area.width - w) / 2;
  const x = left ? area.left + 8 : pos === 'mid' ? midX : area.right - w - 8;
  // RC5 5.5: below the 3D's badge row (편차 확대 · 규격 …) and above its legend line
  const y = pos === 'mid' ? area.top + (area.height - h) / 2 : top ? area.top + 40 : area.bottom - h - 40;
  return { x, y, w, h };
}

export function clampRect(r: Rect): Rect {
  const w = Math.max(MIN_W, Math.min(r.w, window.innerWidth - 8)), h = Math.max(MIN_H, Math.min(r.h, window.innerHeight - 8));
  return { ...r, w, h, x: Math.max(4, Math.min(r.x, window.innerWidth - w - 4)), y: Math.max(4, Math.min(r.y, window.innerHeight - h - 4)) };
}

// rc4 10 where the FP windows are: floating over ④ · a band under the profiles · their own browser window (a second
// monitor) — remembered in this browser. The detached window and ④ keep the bar, the selected layer, the layer
// range, the parity view and the coordinate kind the same (a BroadcastChannel between the two; this browser only).
export type FpPlace = 'float' | 'dock' | 'detach';
const CHANNEL = 'r2r-fp';
export const DETACH_NAME = 'r2r-fp-window';

export function setFpPlace(place: FpPlace): void {
  const { set } = useUI.getState();
  keep('ui.fpPlace', place === 'float' ? null : place);
  set({ fpPlace: place });
  if (place === 'detach') openDetached();
}

/** The detached window (the same tab again when it is open). */
export function openDetached(): Window | null {
  const s = useUI.getState();
  const uid = s.fpBar;
  if (!uid) return null;
  const cams = s.fpOpen.filter((w) => !w.pin).map((w) => w.cam);
  const q = new URLSearchParams({ uid, cams: cams.join(',') });
  return window.open(`/fp-window?${q}`, DETACH_NAME, 'popup,width=1100,height=760');
}

/** The state both sides keep the same. */
export interface FpSync { uid: string | null; cams: string[]; selectedLayer: number | null; sectionMode: string; layerRange: [number, number]; parity: string; coord: string }

function snapshot(): FpSync {
  const s = useUI.getState();
  return { uid: s.fpBar, cams: s.fpOpen.filter((w) => !w.pin).map((w) => w.cam), selectedLayer: s.selectedLayer, sectionMode: s.sectionMode,
    layerRange: s.layerRange, parity: s.parity, coord: s.coord };
}

/** Both sides: send this side's state when it changes, apply the other side's (never echoed back). */
export function startFpSync(side: 'main' | 'detached'): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  const ch = new BroadcastChannel(CHANNEL);
  let applying = false;
  let last = '';
  const send = () => {
    const m = snapshot();
    const k = JSON.stringify(m);
    if (k === last || applying) return;
    last = k;
    ch.postMessage({ from: side, state: m });
  };
  ch.onmessage = (e: MessageEvent) => {
    const { from, state, hello, place } = (e.data ?? {}) as { from: string; state?: FpSync; hello?: boolean; place?: FpPlace };
    if (from === side) return;
    if (place && side === 'main') { setFpPlace(place); return; } // the detached window gives them back
    if (hello) { last = ''; send(); return; }
    if (!state) return;
    applying = true;
    const s = useUI.getState();
    const patch: Record<string, unknown> = { selectedLayer: state.selectedLayer, sectionMode: state.sectionMode, layerRange: state.layerRange,
      parity: state.parity, coord: state.coord };
    if (side === 'detached') {  // the bar and the cameras follow ④
      patch.fpBar = state.uid;
      const have = s.fpOpen.map((w) => w.cam).join(',');
      if (have !== state.cams.join(',')) patch.fpOpen = state.cams.map((cam, i) => ({ cam, pin: null, z: i + 1 }));
    }
    s.set(patch as never);
    last = JSON.stringify(snapshot());
    applying = false;
  };
  const unsub = useUI.subscribe(send);
  ch.postMessage({ from: side, hello: true });
  return () => { unsub(); ch.close(); };
}

/** From the separate window: ④ takes the windows back (float or dock, its own setting) and this window closes. */
export function backFromDetached(place: 'float' | 'dock' | 'detach'): void {
  if (place === 'detach') return;
  if (typeof BroadcastChannel !== 'undefined') { const ch = new BroadcastChannel('r2r-fp'); ch.postMessage({ from: 'detached', place }); ch.close(); }
  window.close();
}
