// RC5 2.6 ③ FP 연속 차트 in three places — the analysis tab (붙이기), a floating window over ③, or its own browser
// window (a second monitor). The separate window takes ③'s rolls (맥락, the main window decides — 📌 keeps its own);
// the pointer, parity, zoom and axis mode go through lib/link (RC6 MULTIWINDOW 2) like every other window.
import { currentDataset } from '../api';
import { useUI } from '../store';
import { store as keep } from './browserStore';
import { type ChartKind, setChartPlace } from './chartWindow';
import { linkFlags, subscribeFlags } from './link';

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
  const w = window.open(`/roll-fp?${q}`, FPRUN_WINDOW, 'popup,width=1500,height=900');
  if (w) { const t = setInterval(() => { if (!w.closed) return; clearInterval(t); if (useUI.getState().fprunPlace === 'detach') setFprunPlace('dock'); }, 1000); } // (closed: the chart comes back — RB5)
  return w;
}

/** RC7 5-3: from ④ — the FP run chart of that bar's roll in its own window, that camera only, the bar chosen (📌: it
 *  stays on this roll while ③ shows others). A window of its own name: ③'s separate window is not replaced. */
export function openFprunForBar(b: { eq: string; product: string | null; roll: string; uid: string }, cam: string): Window | null {
  const q = new URLSearchParams({ eq: b.eq, rolls: b.roll, sel: b.uid, cam, from: 'bar' });
  if (b.product) q.set('product', b.product);
  const ds = currentDataset();
  if (ds) q.set('dataset', ds);
  return window.open(`/roll-fp?${q}`, 'r2r-fprun-bar', 'popup,width=1500,height=900');
}

interface Shared { ctx?: unknown }
function snap(side: 'main' | 'detached'): Shared {
  return side === 'main' ? { ctx: useUI.getState().fprunCtx } : {};
}

/** Both sides: send this side's state when it changes, apply the other's. `pinned` (separate window): its rolls stay.
 *  `kind` (a separate chart window): which chart it holds — the main window docks it again when that window is gone
 *  (prerelease RB5: closed, the main window kept "별도 창에서 보는 중" with no chart). */
export function startFprunSync(side: 'main' | 'detached', pinned: () => boolean = () => false, kind?: ChartKind): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  const ch = new BroadcastChannel(CHANNEL);
  let applying = false, last = '';
  const me = kind ?? 'fprun';
  const post = (m: Record<string, unknown>) => ch.postMessage(side === 'detached' ? { ...m, kind: me } : m);
  const send = () => {
    if (applying) return;
    const m = snap(side), k = JSON.stringify(m);
    if (k === last) return;
    last = k;
    post({ from: side, state: m });
  };
  const seen = new Map<string, number>(); // (main) the separate windows that spoke, by what they hold
  const dockIfGone = (key: string, since: number) => {
    if ((seen.get(key) ?? 0) > since) return;
    if (key === 'fprun') { if (useUI.getState().fprunPlace === 'detach') setFprunPlace('dock'); }
    else if (useUI.getState().chartPlace[key as ChartKind] === 'detach') setChartPlace(key as ChartKind, 'dock');
  };
  ch.onmessage = (e: MessageEvent) => {
    const { from, state, hello, place, pick, kind: k, bye, ping } = (e.data ?? {}) as { from: string; state?: Shared; hello?: boolean; place?: FprunPlace; pick?: string; kind?: string; bye?: boolean; ping?: boolean };
    if (from === side) return;
    if (side === 'detached' && ping) { post({ from: side, alive: true }); return; } // (answered by the message, never a timer: a hidden window answers too)
    if (side === 'main' && from === 'detached') {
      const key = k ?? 'fprun';
      if (bye) { const t = Date.now(); setTimeout(() => dockIfGone(key, t), 1500); return; } // (a reload says hello again within that)
      seen.set(key, Date.now());
    }
    if (side === 'main' && place) { if (k && k !== 'fprun') setChartPlace(k as ChartKind, place); else setFprunPlace(place); return; } // a separate window gives its chart back
    if (side === 'main' && pick) { useUI.getState().set({ fprunPick: { uid: pick, nonce: Date.now() } }); return; }
    if (hello) { last = ''; send(); return; }
    if (!state) return;
    applying = true;
    if (side === 'detached' && state.ctx && !pinned() && linkFlags().linked) { // (🔗 off: this window takes nothing — RC7 묶음 7 B15)
      const c = state.ctx as { eq: string; product: string | null; rolls: string[]; dataset: string | null };
      if (c.dataset && c.dataset !== currentDataset()) { // another dataset in ③: this window opens it (its requests named the old one — RB3)
        reopenOn(c.dataset, c.eq, c.rolls, c.product);
        applying = false;
        return;
      }
      useUI.getState().set({ fprunCtx: state.ctx as never });
    }
    last = JSON.stringify(snap(side));
    applying = false;
  };
  const unsub = useUI.subscribe(send);
  post({ from: side, hello: true });
  let wasLinked = linkFlags().linked; // (🔗 on again: ask for ③'s rolls now — as the other layers do, RB7)
  const offFlags = side === 'detached' ? subscribeFlags(() => { const on = linkFlags().linked; if (on && !wasLinked) post({ from: side, hello: true }); wasLinked = on; }) : () => undefined;
  // (main) every 3 s: the separate windows answer; one that has not for 7 s is gone (closed, or never there after a reload)
  const check = side === 'main' ? setInterval(() => {
    const t = Date.now() - 7000;
    dockIfGone('fprun', t);
    for (const k of Object.keys(useUI.getState().chartPlace)) dockIfGone(k, t);
    post({ from: side, ping: true });
  }, 3000) : null;
  if (side === 'main') { const t = Date.now(); seen.set('fprun', t); for (const k of Object.keys(useUI.getState().chartPlace)) seen.set(k, t); }
  const bye = () => post({ from: side, bye: true });
  if (side === 'detached') window.addEventListener('pagehide', bye);
  return () => { unsub(); offFlags(); if (check) clearInterval(check); if (side === 'detached') window.removeEventListener('pagehide', bye); ch.close(); };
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

/** The separate window opened again on another dataset · equipment · rolls (its requests name the dataset — RB3; RC8
 *  rc6 #18 [다시 맞추기]). The one place a separate window changes its own address. */
export function reopenOn(dataset: string, eq: string | null, rolls: string[] | null, product?: string | null): void {
  const u = new URL(window.location.href);
  u.searchParams.set('dataset', dataset);
  if (eq) u.searchParams.set('eq', eq);
  if (rolls?.length) u.searchParams.set('rolls', rolls.join(','));
  if (product) u.searchParams.set('product', product); else if (product === null) u.searchParams.delete('product');
  window.location.replace(u.toString());
}
