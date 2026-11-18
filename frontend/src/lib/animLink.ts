// RC6 5-1 · 5-4 (RC6_ANIMATION 0 · 4.2): opening the animation window (/roll-anim — the whole roll from the run chart's tool
// row, a span from its right-click menu or state line), and the run chart's choices it follows while not playing: a layer
// chosen → the animation goes there (paused); a span chosen → it becomes the playback span (stopped).
import { countUse } from './interaction';
import { linkFlags, setPlayhead } from './link';
import { useUI } from '../store';

type FprunCtx = { eq: string; product: string | null; rolls: string[]; sel: string | null; dataset: string | null }; // (the store's fprunCtx)

const CH = 'r2r-anim';
const ch = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CH);
export type AnimSpan = { from: [string, number]; to: [string, number] }; // [bar uid, layer]
type Msg = { t: 'point'; uid: string; layer: number } | { t: 'span'; span: AnimSpan | null } | { t: 'value'; v: 'raw' | 'actual' | 'rel' } | { t: 'hello' };

export function openAnimation(ctx: FprunCtx, span: AnimSpan | null = null): Window | null {
  const q = new URLSearchParams({ eq: ctx.eq, rolls: ctx.rolls.join(',') });
  if (ctx.product) q.set('product', ctx.product);
  if (ctx.dataset) q.set('dataset', ctx.dataset);
  if (span) q.set('span', JSON.stringify(span)); // (JSON: a bar uid holds '|' itself)
  countUse('anim.open'); // (RC6 8-1: counts only, in the stats file)
  const w = window.open(`/roll-anim?${q}`, 'r2r-anim', 'popup,width=1100,height=980');
  if (w) {  // (10.1 #21 also when it could not say goodbye — closed hard: the play line goes, the axes are given back)
    const t = setInterval(() => { if (w.closed) { clearInterval(t); setPlayhead(null); useUI.getState().set({ animState: 'stopped' }); } }, 1000);
  }
  if (span) ch?.postMessage({ t: 'span', span } satisfies Msg); // (an animation already open takes the span)
  return w;
}

export function parseSpan(s: string | null): AnimSpan | null {
  try {
    const v = s ? JSON.parse(s) : null;
    return v && Array.isArray(v.from) && Array.isArray(v.to) ? { from: [String(v.from[0]), Number(v.from[1])], to: [String(v.to[0]), Number(v.to[1])] } : null;
  } catch { return null; }
}

/** The run chart: a layer chosen / a span chosen (the animation follows them while not playing). */
// (🔗 off = this window gives and takes nothing here either — MULTIWINDOW 2.4, prerelease RF12)
const post = (m: Msg) => { if (linkFlags().linked) ch?.postMessage(m); };
export const announcePoint = (uid: string, layer: number) => post({ t: 'point', uid, layer });
export const announceSpan = (span: AnimSpan | null) => post({ t: 'span', span });
/** RC6 R5-1 ② (user, 11/17): the value kind follows between the run chart and the animation window, both ways. */
export const announceValue = (v: 'raw' | 'actual' | 'rel') => post({ t: 'value', v });
/** A window just opened (or reloaded) asks the others for their value kind (prerelease RB7: it started at its own). */
export const announceHello = () => post({ t: 'hello' });

export function onChartChoice(f: (m: Msg) => void): () => void {
  if (!ch) return () => undefined;
  const on = (e: MessageEvent<Msg>) => { if (linkFlags().linked) f(e.data); };
  ch.addEventListener('message', on);
  return () => ch.removeEventListener('message', on);
}
