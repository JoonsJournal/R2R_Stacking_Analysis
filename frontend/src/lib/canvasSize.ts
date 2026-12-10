// 검토 S7-163d §3-2 · 168a §2-2 (하얘짐 A): a canvas' backing size set only when it changes — setting it (even to the same
// number) throws the backing away and makes a new one, on every draw; and an upper end: scale at most 2 · at most 16 M pixels a
// canvas (a wide row on a 150 % screen). Returns the scale to draw with; the context comes back reset (identity) and cleared.
export const MAX_SCALE = 2;
export const MAX_PIXELS = 16_000_000;
let resized = 0; // (how many times a backing size was set — read by the soak check: window.__canvasResized)

export function canvasScale(W: number, H: number, dpr = window.devicePixelRatio || 1): number {
  let r = Math.min(dpr, MAX_SCALE);
  if (W * r * H * r > MAX_PIXELS && W > 0 && H > 0) r = Math.sqrt(MAX_PIXELS / (W * H));
  return r;
}

/** Size `c` for W × H css pixels (only when that changes) → its 2D context scaled by r and cleared, and r. */
export function fitCanvas(c: HTMLCanvasElement, W: number, H: number): { ctx: CanvasRenderingContext2D; r: number } {
  const r = canvasScale(W, H), w = Math.round(W * r), h = Math.round(H * r);
  if (c.width !== w || c.height !== h) {
    c.width = w; c.height = h; resized += 1;
    (window as unknown as { __canvasResized?: number }).__canvasResized = resized;
  }
  if (c.style.width !== `${W}px`) c.style.width = `${W}px`;
  if (c.style.height !== `${H}px`) c.style.height = `${H}px`;
  const ctx = c.getContext('2d')!;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); ctx.scale(r, r);
  return { ctx, r };
}
