// 검토 S8-15f §3: what a page does besides drawing, counted the same way on any build (rc7.1 · rc8 · the old screen) — hooked before
// the page's own scripts: canvas elements made · contexts by kind · canvas backings set · getComputedStyle · read-backs (toDataURL ·
// getImageData · drawImage of a canvas) · ctx.save · React commits (a devtools hook stub) · DOM mutations by frame region
// (ribbon · explorer · detail · status · the animation's body · the rest); plus CDP Performance (layouts · style recalcs) at a mark.
// Usage: ctx.addInitScript(pc.init) · const s = await pc.read(page) · await pc.perf(page) — the caller subtracts two readings.

exports.init = () => {
  const g = window;
  if (g.__pc) return;
  const c = { canvasMade: 0, ctx2d: 0, webgl: 0, other: 0, backing: 0, styleReads: 0, toDataURL: 0, getImageData: 0, drawCanvas: 0, saves: 0, commits: 0,
    mut: { ribbon: 0, explorer: 0, detail: 0, status: 0, anim: 0, rest: 0 } };
  g.__pc = c;
  const ce = Document.prototype.createElement;
  Document.prototype.createElement = function (tag, ...a) { if (String(tag).toLowerCase() === 'canvas') c.canvasMade += 1; return ce.call(this, tag, ...a); };
  const gc = HTMLCanvasElement.prototype.getContext, seen = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    const x = gc.call(this, kind, ...a);
    if (x && !seen.has(x)) { seen.add(x); if (kind === '2d') c.ctx2d += 1; else if (/webgl/.test(kind)) c.webgl += 1; else c.other += 1; }
    return x;
  };
  for (const k of ['width', 'height']) {
    const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k);
    Object.defineProperty(HTMLCanvasElement.prototype, k, { get() { return d.get.call(this); }, set(v) { c.backing += 1; d.set.call(this, v); }, configurable: true });
  }
  const gcs = window.getComputedStyle; window.getComputedStyle = function (...a) { c.styleReads += 1; return gcs.apply(this, a); };
  const tdu = HTMLCanvasElement.prototype.toDataURL; HTMLCanvasElement.prototype.toDataURL = function (...a) { c.toDataURL += 1; return tdu.apply(this, a); };
  const C2 = CanvasRenderingContext2D.prototype;
  const gid = C2.getImageData; C2.getImageData = function (...a) { c.getImageData += 1; return gid.apply(this, a); };
  const di = C2.drawImage; C2.drawImage = function (src, ...a) { if (src instanceof HTMLCanvasElement || (typeof OffscreenCanvas !== 'undefined' && src instanceof OffscreenCanvas)) c.drawCanvas += 1; return di.call(this, src, ...a); };
  const sv = C2.save; C2.save = function (...a) { c.saves += 1; return sv.apply(this, a); };
  // (React reports each commit to a devtools hook when there is one — a stub that only counts)
  if (!g.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
    g.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { isDisabled: false, supportsFiber: true, renderers: new Map(), inject() { return 1; }, onCommitFiberRoot() { c.commits += 1; },
      onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {} };
  }
  const region = (n) => {
    const e = n && n.nodeType === 1 ? n : n?.parentElement;
    if (!e || !e.closest) return 'rest';
    if (e.closest('.core-ribbon')) return 'ribbon';
    if (e.closest('.core-explorer')) return 'explorer';
    if (e.closest('.core-detail')) return 'detail';
    if (e.closest('.core-status')) return 'status';
    if (e.closest('[data-testid=anim-body], [data-testid=anim]')) return 'anim';
    return 'rest';
  };
  const start = () => new MutationObserver((ms) => { for (const m of ms) c.mut[region(m.target)] += 1; })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
};

/** The page's counts now (a copy). */
exports.read = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__pc ?? null))).catch(() => null);

/** CDP Performance — layouts · style recalcs · their seconds (cumulative). */
const sessions = new WeakMap();
exports.perf = async (page) => {
  let s = sessions.get(page);
  try {
    if (!s) { s = await page.context().newCDPSession(page); await s.send('Performance.enable'); sessions.set(page, s); }  // (one session a page — the counts run from its enable)
    const { metrics } = await s.send('Performance.getMetrics');
    const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
    return { layouts: m.LayoutCount, recalcs: m.RecalcStyleCount, layoutS: m.LayoutDuration, recalcS: m.RecalcStyleDuration, scriptS: m.ScriptDuration, nodes: m.Nodes };
  } catch { return null; }
};
