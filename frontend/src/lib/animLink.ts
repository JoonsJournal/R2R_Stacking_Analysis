// RC6 5-1 · 5-4 (RC6_ANIMATION 0 · 4.2): opening the animation window (/roll-anim — the whole roll from the run chart's tool
// row, a span from its right-click menu or state line), and the run chart's choices it follows while not playing: a layer
// chosen → the animation goes there (paused); a span chosen → it becomes the playback span (stopped).
type FprunCtx = { eq: string; product: string | null; rolls: string[]; sel: string | null; dataset: string | null }; // (the store's fprunCtx)

const CH = 'r2r-anim';
const ch = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CH);
export type AnimSpan = { from: [string, number]; to: [string, number] }; // [bar uid, layer]
type Msg = { t: 'point'; uid: string; layer: number } | { t: 'span'; span: AnimSpan | null };

export function openAnimation(ctx: FprunCtx, span: AnimSpan | null = null): Window | null {
  const q = new URLSearchParams({ eq: ctx.eq, rolls: ctx.rolls.join(',') });
  if (ctx.product) q.set('product', ctx.product);
  if (ctx.dataset) q.set('dataset', ctx.dataset);
  if (span) q.set('span', `${span.from[0]}|${span.from[1]}|${span.to[0]}|${span.to[1]}`);
  const w = window.open(`/roll-anim?${q}`, 'r2r-anim', 'popup,width=1100,height=980');
  if (span) ch?.postMessage({ t: 'span', span } satisfies Msg); // (an animation already open takes the span)
  return w;
}

export function parseSpan(s: string | null): AnimSpan | null {
  const p = s?.split('|');
  return p && p.length === 4 ? { from: [p[0], Number(p[1])], to: [p[2], Number(p[3])] } : null;
}

/** The run chart: a layer chosen / a span chosen (the animation follows them while not playing). */
export const announcePoint = (uid: string, layer: number) => ch?.postMessage({ t: 'point', uid, layer } satisfies Msg);
export const announceSpan = (span: AnimSpan | null) => ch?.postMessage({ t: 'span', span } satisfies Msg);

export function onChartChoice(f: (m: Msg) => void): () => void {
  if (!ch) return () => undefined;
  const on = (e: MessageEvent<Msg>) => f(e.data);
  ch.addEventListener('message', on);
  return () => ch.removeEventListener('message', on);
}
