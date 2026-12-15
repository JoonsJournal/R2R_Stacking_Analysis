// 검토 S8-12 §3: what 0.6 and 0.7 do outside drawing — measured the same way on any build (the page's own code not read):
// ① compositing layers (CDP LayerTree: the count · those that draw · Σ width × height) ② the GPU process's CPU time a second
// (CDP SystemInfo.getProcessInfo — its memory is not given there: left out) ③ canvases (2D · WebGL contexts made · whether the page
// replaced getContext — 0.7's canvasKeep) and the elements with CSS effects (backdrop-filter · filter · a shadow blurred ≥ 8 px ·
// will-change). Usage: ctx.addInitScript(probe.init) before the pages open · await probe.at(label, page, browser) at the moments.

/** Runs in every page before its own scripts: counts the contexts made (by kind) and marks this hook, so a later replacement
 *  of getContext by the page is seen. */
exports.init = () => {
  const g = window;
  if (g.__gfx) return;
  const made = { '2d': 0, webgl: 0, webgl2: 0, other: 0 }, seen = new WeakSet();
  const orig = HTMLCanvasElement.prototype.getContext;
  const mine = function (kind, ...a) {
    const c = orig.call(this, kind, ...a);
    if (c && !seen.has(c)) { seen.add(c); made[kind in made ? kind : 'other'] += 1; }
    return c;
  };
  HTMLCanvasElement.prototype.getContext = mine;
  g.__gfx = { made, mine };
};

/** The page's counts now (canvases · contexts made · getContext replaced · CSS effects). */
const pageCounts = () => {
  const all = document.querySelectorAll('*');
  let blur = 0, filter = 0, shadow = 0, will = 0;
  for (const e of all) {
    const cs = getComputedStyle(e);
    if (cs.backdropFilter && cs.backdropFilter !== 'none') blur += 1;
    if (cs.filter && cs.filter !== 'none') filter += 1;
    if (cs.willChange && cs.willChange !== 'auto') will += 1;
    if (cs.boxShadow && cs.boxShadow !== 'none' && [...cs.boxShadow.matchAll(/(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/g)].some((m) => Number(m[3]) >= 8)) shadow += 1;
  }
  const cv = [...document.querySelectorAll('canvas')];
  return { elements: all.length, canvases: cv.length, canvasPx: cv.reduce((s, c) => s + c.width * c.height, 0), made: window.__gfx?.made ?? null,
    replaced: !!window.__gfx && HTMLCanvasElement.prototype.getContext !== window.__gfx.mine, blur, filter, shadow, will };
};

/** The compositing layers of a page (waits up to 4 s for the tree). */
async function layers(page) {
  const s = await page.context().newCDPSession(page);
  try {
    const got = new Promise((res) => { s.on('LayerTree.layerTreeDidChange', (e) => { if (e.layers) res(e.layers); }); });
    await s.send('LayerTree.enable');
    const ls = await Promise.race([got, new Promise((res) => setTimeout(() => res(null), 4000))]);
    await s.send('LayerTree.disable').catch(() => {});
    if (!ls) return { layers: null, drawing: null, areaMpx: null };
    const draw = ls.filter((l) => l.drawsContent);
    return { layers: ls.length, drawing: draw.length, areaMpx: +(draw.reduce((a, l) => a + l.width * l.height, 0) / 1e6).toFixed(2) };
  } catch (e) { return { layers: null, drawing: null, areaMpx: null, err: String(e).slice(0, 120) }; } finally { await s.detach().catch(() => {}); }
}

/** The GPU process's CPU seconds so far (null when not told). */
async function gpuCpu(browser) {
  try {
    const s = await browser.newBrowserCDPSession();
    const { processInfo } = await s.send('SystemInfo.getProcessInfo');
    await s.detach().catch(() => {});
    const gp = processInfo.filter((p) => /gpu/i.test(p.type));
    return gp.length ? gp.reduce((a, p) => a + p.cpuTime, 0) : null;
  } catch { return null; }
}

const last = new Map();
/** One moment: the layers and counts of each page, the GPU process's CPU a second since the last moment. */
exports.at = async (label, pages, browser) => {
  const now = Date.now(), cpu = await gpuCpu(browser), prev = last.get(browser);
  last.set(browser, { t: now, cpu });
  const gpuCpuPerS = prev && cpu != null && prev.cpu != null ? +((cpu - prev.cpu) / ((now - prev.t) / 1000)).toFixed(3) : null;
  const out = { label, gpuCpuS: cpu, gpuCpuPerS, pages: {} };
  for (const [k, pg] of Object.entries(pages)) {
    if (!pg) continue;
    out.pages[k] = { ...(await layers(pg)), ...(await pg.evaluate(pageCounts).catch((e) => ({ err: String(e).slice(0, 120) }))) };
  }
  return out;
};
