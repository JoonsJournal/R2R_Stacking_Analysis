// RC5 2.6 ③ FP 연속 차트 in three places — the analysis tab (붙이기), a floating window over ③, or its own browser
// window (a second monitor). The separate window and ③ keep the same rolls, chosen bar, parity, zoom (common axis),
// bar width and mouse position (a BroadcastChannel, this browser only); 📌 keeps the separate window on its rolls.
import { useUI } from '../store';
import { store as keep } from './browserStore';

export type FprunPlace = 'dock' | 'float' | 'detach';
const CHANNEL = 'r2r-fprun';
export const FPRUN_WINDOW = 'r2r-fprun-window';

export function setFprunPlace(p: FprunPlace): void {
  keep('ui.fprunPlace', p === 'dock' ? null : p);
  useUI.getState().set({ fprunPlace: p });
  if (p === 'detach') openFprunDetached();
}

export function openFprunDetached(): Window | null {
  const c = useUI.getState().fprunCtx;
  if (!c) return null;
  const q = new URLSearchParams({ eq: c.eq, rolls: c.rolls.join(',') });
  if (c.product) q.set('product', c.product);
  if (c.dataset) q.set('dataset', c.dataset);
  if (c.sel) q.set('sel', c.sel);
  return window.open(`/roll-fp?${q}`, FPRUN_WINDOW, 'popup,width=1500,height=900');
}

interface Shared { parity: string; rollZoom: [number, number] | null; rollAxisMode: string; rollHover: string | null; ctx?: unknown }
function snap(side: 'main' | 'detached'): Shared {
  const s = useUI.getState();
  return { parity: s.parity, rollZoom: s.rollZoom, rollAxisMode: s.rollAxisMode, rollHover: s.rollHover, ...(side === 'main' ? { ctx: s.fprunCtx } : {}) };
}

/** Both sides: send this side's state when it changes, apply the other's. `pinned` (separate window): its rolls stay. */
export function startFprunSync(side: 'main' | 'detached', pinned: () => boolean = () => false): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  const ch = new BroadcastChannel(CHANNEL);
  let applying = false, last = '';
  const send = () => {
    if (applying) return;
    const m = snap(side), k = JSON.stringify(m);
    if (k === last) return;
    last = k;
    ch.postMessage({ from: side, state: m });
  };
  ch.onmessage = (e: MessageEvent) => {
    const { from, state, hello, place, pick } = (e.data ?? {}) as { from: string; state?: Shared; hello?: boolean; place?: FprunPlace; pick?: string };
    if (from === side) return;
    if (side === 'main' && place) { setFprunPlace(place); return; } // the separate window gives the chart back
    if (side === 'main' && pick) { useUI.getState().set({ fprunPick: { uid: pick, nonce: Date.now() } }); return; }
    if (hello) { last = ''; send(); return; }
    if (!state) return;
    applying = true;
    const patch: Record<string, unknown> = { parity: state.parity, rollZoom: state.rollZoom, rollAxisMode: state.rollAxisMode, rollHover: state.rollHover };
    if (side === 'detached' && state.ctx && !pinned()) patch.fprunCtx = state.ctx;
    useUI.getState().set(patch as never);
    last = JSON.stringify(snap(side));
    applying = false;
  };
  const unsub = useUI.subscribe(send);
  ch.postMessage({ from: side, hello: true });
  return () => { unsub(); ch.close(); };
}

/** The separate window: a bar chosen there goes to ③ (its matrix outline · ④ follow). */
export function pickFromDetached(uid: string): void {
  if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(CHANNEL); ch.postMessage({ from: 'detached', pick: uid }); ch.close();
}

/** The separate window gives the chart back (float or dock) and closes. */
export function backFromFprunDetached(p: FprunPlace): void {
  if (p === 'detach') return;
  if (typeof BroadcastChannel !== 'undefined') { const ch = new BroadcastChannel(CHANNEL); ch.postMessage({ from: 'detached', place: p }); ch.close(); }
  window.close();
}
