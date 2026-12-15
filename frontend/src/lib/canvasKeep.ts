// 검토 S7-163d · 163e B: when the browser's GPU process dies and comes back (chrome://gpu: 'Context was lost'), every 2D canvas is
// emptied and our drawings did not come back (the FP run chart's axes and names stayed — text — its lines and points were gone
// until the window was opened again). Here: every 2D (and WebGL) canvas gets, on its first getContext, a listener of
// 'contextrestored' (not prevented — the browser gives the context back) — and the page shown or focused again counts too; each
// bumps one number, the canvas epoch. A drawing reads it (useCanvasEpoch) in its draw effect's list, so it draws again.
import { useSyncExternalStore } from 'react';
import { animDbg } from './animSafe';

let epoch = 0, lost = 0, last = 0, installed = false;
const subs = new Set<() => void>();
const bump = () => { epoch += 1; subs.forEach((f) => f()); };
/** Shown · focused again: at most once a second (a lost canvas may not have said so). */
const again = () => { const now = Date.now(); if (now - last < 1000) return; last = now; bump(); };

export const canvasEpoch = () => epoch;
export const canvasLost = () => lost;
/** The page shown or focused again (exported for the test). */
export const shownAgain = again;

/** A canvas's two listeners (lost · given back) — put once per canvas. */
export function keepCanvas(el: EventTarget, gl = false): void {
  el.addEventListener(gl ? 'webglcontextlost' : 'contextlost', () => { lost += 1; });
  el.addEventListener(gl ? 'webglcontextrestored' : 'contextrestored', () => bump());
}

/** Once, at the app's start. */
export function installCanvasKeep(): void {
  if (installed || typeof HTMLCanvasElement === 'undefined') return;
  if (animDbg().has('nokeep')) return; // (검토 S8-8 R-5 다: ?animdbg=nokeep — this page's canvases left as the browser makes them)
  installed = true;
  const orig = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, type: string, ...a: unknown[]) => RenderingContext | null;
  const kept = new WeakSet<HTMLCanvasElement>();
  (HTMLCanvasElement.prototype as unknown as { getContext: typeof orig }).getContext = function (this: HTMLCanvasElement, type: string, ...a: unknown[]) {
    const ctx = orig.call(this, type, ...a);
    if (ctx && !kept.has(this)) {
      kept.add(this);
      keepCanvas(this, type !== '2d');
    }
    return ctx;
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') again(); });
  if (typeof window !== 'undefined') window.addEventListener('focus', again);
}

/** The canvas epoch — put it in a drawing's effect list so the canvas is drawn again after a loss. */
export function useCanvasEpoch(): number {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, canvasEpoch, canvasEpoch);
}
