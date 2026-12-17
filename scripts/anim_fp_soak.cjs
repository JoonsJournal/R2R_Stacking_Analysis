// 검토 S7-163d §3 · 168a §2-2 (하얘짐 A): the FP continuous chart and the animation each in a separate window, the animation
// playing at 240 layers a second (played again when it ends), for DUR seconds — every 10 s: ① the play places sent (the
// animation's window — every message to the other windows) ② canvas width · height sets (every window) ③ the chart's range requests (/fp-run) ④ JS heap ⑤ contexts lost
// ⑥ frames drawn. Before / after a change: the same build, the same copy. The scene copy (EQ=SCX16 — its cause card opens both).
// 검토 S8-8 R-5 라: SHOWN=1 — the installed Chrome shown with its GPU on (headless draws in software) · MODE=pop (the two
// separate windows — as before) · hosted (the animation in its 2판 window, in the page) · old (the old screen's /roll-anim page) ·
// ⑦ the animation's draws (window.__animDraws — the app's own count, 0 on a build before R-5).
// 검토 S8-12 §3: PROBE=<out.json> — outside drawing (lib/gfxProbe) at the start (20 s) · 10 min · the end, each window of the mode;
// MODE=old with PROBE: the main page let go (about:blank) once the rolls are read — the old screen alone, as 0.6's.
// 검토 S8-15f §3: COUNTS=<out.json> — lib/pageCounts (canvases · contexts · backings · style reads · read-backs · saves · React commits ·
// DOM mutations by region · CDP layouts · style recalcs) at 20 s · 10 min · the end, each page of the mode.
// Usage: [SHOWN=1 MODE=pop|hosted|old EQ=SCX16 DUR=1800 SPEED=240 PROBE=out.json COUNTS=out.json] node scripts/anim_fp_soak.cjs <base> [out.json]
const { chromium } = require('playwright');
const fs = require('fs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || 'SCX16', DUR = Number(process.env.DUR || 1800), SPEED = process.env.SPEED || '240';
const errors = [], MODE = process.env.MODE || 'pop', SHOWN = process.env.SHOWN === '1';
(async () => {
  let drawMs = null;
  const b = await chromium.launch({ headless: !SHOWN, channel: 'chrome', ...(SHOWN ? { args: ['--ignore-gpu-blocklist'] } : {}) });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' });
  const probe = require('./lib/gfxProbe.cjs'), probes = [];
  if (process.env.PROBE) await ctx.addInitScript(probe.init);
  const pc = require('./lib/pageCounts.cjs'), counts = [];
  if (process.env.COUNTS) await ctx.addInitScript(pc.init);
  await ctx.addInitScript(() => {
    const g = window; g.__frames = 0; g.__lost = 0;
    const tick = () => { g.__frames += 1; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    for (const ev of ['webglcontextlost', 'contextlost']) document.addEventListener(ev, () => { g.__lost += 1; }, true);
    // (the same counts on any build: messages to the other windows · canvas backings set — hooked here, not the app's own)
    g.__msgs = 0; g.__sets = 0;
    const bc = BroadcastChannel.prototype.postMessage; BroadcastChannel.prototype.postMessage = function (...a) { g.__msgs += 1; return bc.apply(this, a); };
    const si = Storage.prototype.setItem; Storage.prototype.setItem = function (...a) { g.__msgs += 1; return si.apply(this, a); };
    for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k);
      Object.defineProperty(HTMLCanvasElement.prototype, k, { get() { return d.get.call(this); }, set(v) { g.__sets += 1; d.set.call(this, v); }, configurable: true }); }
  });
  let fetches = 0;
  ctx.on('request', (r) => { if (/\/fp-run(\?|$)/.test(r.url())) fetches += 1; });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const rows = [];
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 180000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    await p.getByTestId('cause-card-turn-fp').first().click(); await p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 180000 });
    await W.winOf(p, 'causean'); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1000);
    await p.getByTestId('cause-card-turn-anim').first().click(); await p.getByTestId('anim-body').last().waitFor({ timeout: 120000 }); await p.waitForTimeout(2000);
    const out = async (kind) => { // (its tab let go outside the page → a separate window)
      await W.arrange(p, 'none'); await p.waitForTimeout(600);
      const id = (await W.wins(p)).find((x) => x.kind === kind)?.id, t = p.locator(`[data-tab-win="${id}"]`).first(), bb = await t.boundingBox();
      const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), (async () => { await p.mouse.move(bb.x + 30, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + 60, bb.y + 40, { steps: 4 }); await p.mouse.move(-80, 300, { steps: 6 }); await p.waitForTimeout(200); await p.mouse.up(); })()]);
      pop.on('pageerror', (e) => errors.push(`${kind}: ${String(e).slice(0, 200)}`)); await pop.waitForTimeout(3000); return pop;
    };
    let fpw = p, anw = p;
    if (MODE === 'pop') { fpw = await out('fprun'); anw = await out('rollanim'); await anw.getByTestId('anim-body').first().waitFor({ timeout: 120000 }); }
    if (MODE === 'old') { // (the old screen's animation page — the rolls the card opened)
      const rl = await p.getByTestId('anim-body').last().getAttribute('data-rolls');
      // (its own context: shell=old is remembered in the browser's storage — the main page keeps its frame)
      const octx = await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' }); if (process.env.PROBE) await octx.addInitScript(probe.init); if (process.env.COUNTS) await octx.addInitScript(pc.init); await octx.addInitScript(() => { const g = window; g.__frames = 0; g.__lost = 0; const tick = () => { g.__frames += 1; requestAnimationFrame(tick); }; requestAnimationFrame(tick); for (const ev of ['webglcontextlost', 'contextlost']) document.addEventListener(ev, () => { g.__lost += 1; }, true); });
      anw = await octx.newPage(); anw.on('pageerror', (e) => errors.push(`old: ${String(e).slice(0, 200)}`));
      await anw.goto(`${BASE}/roll-anim?shell=old&eq=${encodeURIComponent(EQ)}&rolls=${encodeURIComponent(rl)}`, { waitUntil: 'networkidle' });
      await anw.getByTestId('anim').first().waitFor({ timeout: 120000 });
      if (process.env.PROBE) await p.goto('about:blank');
    }
    await anw.waitForTimeout(2000);
    const sp = anw.getByTestId('anim-speed').first(); await sp.fill(SPEED); await sp.press('Enter'); await anw.waitForTimeout(500);
    const play = async () => { const b2 = anw.getByTestId('anim-play').first(); if ((await b2.getAttribute('aria-pressed')) !== 'true') await b2.click(); };
    await play();
    const pages = MODE === 'pop' ? { main: p, fp: fpw, anim: anw } : MODE === 'old' ? { main: p, anim: anw } : { main: p };
    if (MODE === 'hosted') pages.anim = p;
    const read = async () => Object.fromEntries(await Promise.all(Object.entries(pages).map(async ([k, pg]) => [k, await pg.evaluate(() => ({
      sent: window.__msgs ?? 0, resized: window.__sets ?? 0, frames: window.__frames ?? 0, lost: window.__lost ?? 0,
      heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), draws: window.__animDraws ?? 0 })).catch(() => null)])));
    // (검토 S8-8 R-5 라: chrome://gpu's log before · after — GPULOG=<path stem>: its text and a picture, kept out of the repository)
    const gpuLog = async (tag) => { if (!process.env.GPULOG || !SHOWN) return; const g = await ctx.newPage();
      try { await g.goto('chrome://gpu'); await g.waitForTimeout(2500); fs.writeFileSync(`${process.env.GPULOG}_${tag}.txt`, await g.evaluate(() => { const deep = (n) => [n.innerText ?? '', ...[...(n.querySelectorAll?.('*') ?? [])].filter((e) => e.shadowRoot).map((e) => deep(e.shadowRoot))].join('\n'); return deep(document.body); })); await g.screenshot({ path: `${process.env.GPULOG}_${tag}.png`, fullPage: true }); }
      catch (e) { fs.writeFileSync(`${process.env.GPULOG}_${tag}.txt`, `chrome://gpu not opened: ${String(e).slice(0, 200)}`); } await g.close().catch(() => {}); };
    await gpuLog('before');
    let prev = await read(), prevF = fetches; const t0 = Date.now(), marks = [20, 600];
    const probed = MODE === 'old' ? { anim: anw } : pages;
    const mark = async (label) => {
      if (process.env.PROBE) probes.push({ t: Math.round((Date.now() - t0) / 1000), ...(await probe.at(label, probed, b)) });
      if (process.env.COUNTS) { const one = { label, t: (Date.now() - t0) / 1000, pages: {} };
        for (const [k, pg] of Object.entries(probed)) one.pages[k] = { counts: await pc.read(pg), perf: await pc.perf(pg) };
        counts.push(one); } };
    if (process.env.COUNTS) for (const pg of Object.values(probed)) await pc.perf(pg);  // (the sessions opened now — their counts from here)
    await probe.at('zero', {}, b);
    while ((Date.now() - t0) / 1000 < DUR) {
      await p.waitForTimeout(10000); await play().catch(() => {});
      if (marks.length && (Date.now() - t0) / 1000 >= marks[0]) await mark(marks.shift() === 20 ? 'start' : '10min');
      const now = await read(), d = (k, f) => (now[k] && prev[k] ? now[k][f] - prev[k][f] : null);
      rows.push({ t: Math.round((Date.now() - t0) / 1000), sentPerS: d('anim', 'sent') / 10, resized: { main: d('main', 'resized'), fp: d('fp', 'resized'), anim: d('anim', 'resized') },
        fetches: fetches - prevF, heapMB: { fp: now.fp?.heap, anim: now.anim?.heap }, lost: (now.fp?.lost ?? 0) + (now.anim?.lost ?? 0) + (now.main?.lost ?? 0),
        fps: { fp: d('fp', 'frames') / 10, anim: d('anim', 'frames') / 10 }, drawsPerS: d('anim', 'draws') / 10 });
      prev = now; prevF = fetches;
    }
    await mark('end');
    // (검토 S8-20a §1-5: one draw's ms — the window keeps the last 4,000 · median · p95 · the canvas kind)
    drawMs = await anw.evaluate(() => { const ms = [...(window.__animDrawMs ?? [])].sort((a, b) => a - b); const q = (f) => (ms.length ? +ms[Math.min(ms.length - 1, Math.floor(f * ms.length))].toFixed(2) : null);
      return { n: ms.length, med: q(0.5), p95: q(0.95), safe: window.__animSafe ?? null }; }).catch(() => null);
    await gpuLog('after');
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  const sum = (f) => rows.reduce((s, r) => s + (f(r) ?? 0), 0), n = rows.length || 1;
  const summary = { rows: rows.length, sentPerS: +(sum((r) => r.sentPerS) / n).toFixed(1), resizedPer10s: +(sum((r) => (r.resized.fp ?? 0) + (r.resized.anim ?? 0) + (r.resized.main ?? 0)) / n).toFixed(1),
    fetchesPer10s: +(sum((r) => r.fetches) / n).toFixed(1), heapEnd: rows.at(-1)?.heapMB, heapStart: rows[0]?.heapMB, lost: rows.at(-1)?.lost ?? null,
    fps: { fp: +(sum((r) => r.fps.fp) / n).toFixed(1), anim: +(sum((r) => r.fps.anim) / n).toFixed(1) }, drawsPerS: +(sum((r) => r.drawsPerS) / n).toFixed(1), drawMs, mode: MODE, shown: SHOWN, errors: errors.length };
  console.log(JSON.stringify(summary));
  if (errors.length) console.log('errors:', errors.slice(0, 3));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ summary, rows }, null, 1));
  if (process.env.PROBE) fs.writeFileSync(process.env.PROBE, JSON.stringify(probes, null, 1));
  if (process.env.COUNTS) fs.writeFileSync(process.env.COUNTS, JSON.stringify(counts, null, 1));
  process.exit(errors.length ? 1 : 0);
})();
