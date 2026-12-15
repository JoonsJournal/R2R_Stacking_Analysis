// 검토 S8-8 R-5 라 (바닥): the old screen's animation page (/roll-anim) soaked the same way in any build — 0.6.0 rc8 (no draw count of its
// own) and 0.7 (shell=old) — the installed Chrome shown with its GPU on · played at SPEED layers a second (again when it ends) · every
// 10 s: draws (CanvasRenderingContext2D.save calls — the frame's draw calls it once; the same hook on both builds) · frames · canvas
// backings set · contexts lost · JS heap · messages (BroadcastChannel · storage). GPULOG=<stem>: chrome://gpu before · after (picture).
// 검토 S8-12 §3: PROBE=<out.json> — outside drawing (lib/gfxProbe: compositing layers · the GPU process's CPU · canvases · CSS
// effects) at the start (20 s) · 10 min · the end.
// Usage: [DUR=1800 SPEED=240 EQ=SCX16 ROLLS=R1,R2,R3 SHELL=old PROBE=out.json] node scripts/anim_soak_v06.cjs <base> [out.json]
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.argv[2], OUT = process.argv[3] || null, DUR = Number(process.env.DUR || 1800), SPEED = process.env.SPEED || '240';
const EQ = process.env.EQ || 'SCX16', ROLLS = process.env.ROLLS || 'R1,R2,R3', SHELL = process.env.SHELL_MODE || '';
const errors = [];
(async () => {
  const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' });
  const probe = require('./lib/gfxProbe.cjs'), probes = [];
  if (process.env.PROBE) await ctx.addInitScript(probe.init);
  await ctx.addInitScript(() => {
    const g = window; g.__frames = 0; g.__lost = 0; g.__msgs = 0; g.__sets = 0; g.__saves = 0;
    const tick = () => { g.__frames += 1; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    for (const ev of ['webglcontextlost', 'contextlost']) document.addEventListener(ev, () => { g.__lost += 1; }, true);
    const bc = BroadcastChannel.prototype.postMessage; BroadcastChannel.prototype.postMessage = function (...a) { g.__msgs += 1; return bc.apply(this, a); };
    const si = Storage.prototype.setItem; Storage.prototype.setItem = function (...a) { g.__msgs += 1; return si.apply(this, a); };
    const sv = CanvasRenderingContext2D.prototype.save; CanvasRenderingContext2D.prototype.save = function (...a) { g.__saves += 1; return sv.apply(this, a); };
    for (const k of ['width', 'height']) { const d = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, k);
      Object.defineProperty(HTMLCanvasElement.prototype, k, { get() { return d.get.call(this); }, set(v) { g.__sets += 1; d.set.call(this, v); }, configurable: true }); }
  });
  const gpuLog = async (tag) => { if (!process.env.GPULOG) return; const g = await ctx.newPage();
    try { await g.goto('chrome://gpu'); await g.waitForTimeout(2500); await g.screenshot({ path: `${process.env.GPULOG}_${tag}.png`, fullPage: true }); } catch (e) { errors.push(`gpu ${tag}: ${String(e).slice(0, 80)}`); }
    await g.close().catch(() => {}); };
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const rows = [];
  try {
    await gpuLog('before');
    await p.goto(`${BASE}/roll-anim?${SHELL ? `shell=${SHELL}&` : ''}eq=${encodeURIComponent(EQ)}&rolls=${encodeURIComponent(ROLLS)}`, { waitUntil: 'networkidle' });
    await p.getByTestId('anim').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2000);
    const sp = p.getByTestId('anim-speed').first(); if (await sp.count()) { await sp.fill(SPEED); await sp.press('Enter'); await p.waitForTimeout(500); }
    const play = async () => { const b2 = p.getByTestId('anim-play').first(); if ((await b2.getAttribute('aria-pressed')) !== 'true') await b2.click(); };
    await play();
    const read = () => p.evaluate(() => ({ saves: window.__saves, frames: window.__frames, sets: window.__sets, lost: window.__lost, msgs: window.__msgs, heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) }));
    let prev = await read(); const t0 = Date.now(), marks = [20, 600];
    const mark = async (label) => { if (process.env.PROBE) probes.push({ t: Math.round((Date.now() - t0) / 1000), ...(await probe.at(label, { anim: p }, b)) }); };
    await probe.at('zero', {}, b);
    while ((Date.now() - t0) / 1000 < DUR) {
      await p.waitForTimeout(10000); await play().catch(() => {});
      if (marks.length && (Date.now() - t0) / 1000 >= marks[0]) await mark(marks.shift() === 20 ? 'start' : '10min');
      const now = await read();
      rows.push({ t: Math.round((Date.now() - t0) / 1000), drawsPerS: (now.saves - prev.saves) / 10, fps: (now.frames - prev.frames) / 10, sets: now.sets - prev.sets, lost: now.lost, msgsPerS: (now.msgs - prev.msgs) / 10, heap: now.heap });
      prev = now;
    }
    await mark('end');
    await gpuLog('after');
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  const n = rows.length || 1, avg = (f) => +(rows.reduce((s, r) => s + f(r), 0) / n).toFixed(1);
  const summary = { rows: rows.length, drawsPerS: avg((r) => r.drawsPerS), fps: avg((r) => r.fps), setsPer10s: avg((r) => r.sets), msgsPerS: avg((r) => r.msgsPerS), heapStart: rows[0]?.heap, heapEnd: rows.at(-1)?.heap, lost: rows.at(-1)?.lost ?? null, errors: errors.length };
  console.log(JSON.stringify(summary));
  if (errors.length) console.log('errors:', errors.slice(0, 3));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ summary, rows }, null, 1));
  if (process.env.PROBE) fs.writeFileSync(process.env.PROBE, JSON.stringify(probes, null, 1));
  process.exit(errors.length ? 1 : 0);
})();
