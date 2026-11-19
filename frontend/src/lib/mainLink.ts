// RC6 7 · 7.1 두 모니터: a separate window (③ FP 연속 차트 · ④ FP 차트 창 on their own) never changes its own screen — every
// "go to another screen" is asked of the main window (openInMain), which goes there and answers; with no answer in 0.5 s
// a new main window opens (the separate window stays). The selection follows both ways: a point / span chosen in the
// separate window → ④ (when the main window shows ④ and "창 따라가기" is on); ④'s bar · layer (range) → the separate window.
// Among several main windows the one the person used last acts (r2r.mainId, set on focus). A BroadcastChannel: this
// browser only.
import { useUI } from '../store';

const CH = 'r2r-main';
const KEY = 'r2r.mainId';
export const isDetachedPath = (p = typeof location === 'undefined' ? '' : location.pathname) => /^\/(roll-fp|roll-chart|fp-window|roll-anim)\b/.test(p); // (roll-anim: RC6 5-1 the animation)
const me = Math.random().toString(36).slice(2);
const ch = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CH);
const claim = () => { try { localStorage.setItem(KEY, me); } catch { /* one main window anyway */ } };
const iAmMain = () => { try { return (localStorage.getItem(KEY) ?? me) === me; } catch { return true; } };

export interface BarSel { uid: string; layer: number | null; range: [number, number] | null }
type Msg = { t: 'open'; href: string; chain?: string[] | null; req: string } | { t: 'ack'; req: string }
  | { t: 'follow'; sel: BarSel } | { t: 'bar_sel'; sel: BarSel };

/** The main window (App, not on a separate window's page): takes "open" and "follow" asks. */
export function startMainLink(go: (href: string, replace?: boolean) => void): () => void {
  if (!ch || isDetachedPath()) return () => undefined;
  claim();
  const focus = () => claim();
  window.addEventListener('focus', focus);
  const on = (e: MessageEvent<Msg>) => {
    const m = e.data;
    if (!m || isDetachedPath() || !iAmMain()) return;
    if (m.t === 'open') {
      useUI.getState().set({ barChain: m.chain ?? null });
      go(m.href);
      ch.postMessage({ t: 'ack', req: m.req } satisfies Msg);
      try { window.focus(); } catch { /* the browser may refuse — the separate window says where it went */ }
    }
    if (m.t === 'follow' && location.pathname.startsWith('/bar/') && useUI.getState().followWindows) {
      const q = new URLSearchParams();
      if (m.sel.layer != null) q.set('layer', String(m.sel.layer));
      if (m.sel.range) q.set('range', `${m.sel.range[0]}-${m.sel.range[1]}`);
      go(`/bar/u/${encodeURIComponent(m.sel.uid)}${q.size ? `?${q}` : ''}`, true); // (④ keeps its own view state: zoom, components …)
    }
  };
  ch.addEventListener('message', on);
  return () => { ch.removeEventListener('message', on); window.removeEventListener('focus', focus); };
}

/** From a separate window: ask the main window to go to `href` (④ …); none answering in 0.5 s → a new main window. */
export function openInMain(href: string, chain: string[] | null = null): Promise<'main' | 'new'> {
  if (!ch) { window.open(href, '_blank'); return Promise.resolve('new'); }
  const req = Math.random().toString(36).slice(2);
  return new Promise((done) => {
    const t = window.setTimeout(() => { ch.removeEventListener('message', on); window.open(href, '_blank'); done('new'); }, 500);
    const on = (e: MessageEvent<Msg>) => { if (e.data?.t === 'ack' && e.data.req === req) { window.clearTimeout(t); ch.removeEventListener('message', on); done('main'); } };
    ch.addEventListener('message', on);
    ch.postMessage({ t: 'open', href, chain, req } satisfies Msg);
  });
}

/** From a separate window: the chosen bar · layer (range) → ④ follows (when shown and following). */
// what this window last asked ④ to show: until ④ shows exactly that (or 3 s), ④'s in-between states of that bar (opening,
// snapping the layer …) are not taken back as a new selection; afterwards ④'s choices come again
let sent: { key: string; uid: string; at: number; arrived: boolean } | null = null;
const keyOf = (s: BarSel) => `${s.uid}§${s.layer ?? ''}§${s.range?.join('-') ?? ''}`;
export function followInMain(sel: BarSel): void { sent = { key: keyOf(sel), uid: sel.uid, at: Date.now(), arrived: false }; ch?.postMessage({ t: 'follow', sel } satisfies Msg); }
const echo = (m: BarSel) => {
  if (!sent) return false;
  if (keyOf(m) === sent.key) { sent.arrived = true; return true; }
  return !sent.arrived && Date.now() - sent.at < 3000; // (also the bar ④ was leaving: it reports on its way)
};

/** From ④ (main window): its bar · layer (range) → the separate windows show it as their selection. */
export function announceBarSel(sel: BarSel): void { if (!isDetachedPath()) ch?.postMessage({ t: 'bar_sel', sel } satisfies Msg); }

/** In a separate window: ④'s bar · layer (range) as they change. */
export function onBarSel(f: (sel: BarSel) => void): () => void {
  if (!ch) return () => undefined;
  const on = (e: MessageEvent<Msg>) => {
    if (e.data?.t !== 'bar_sel' || echo(e.data.sel)) return; // (④ showing — or still opening — what this window chose)
    f(e.data.sel);
  };
  ch.addEventListener('message', on);
  return () => ch.removeEventListener('message', on);
}
