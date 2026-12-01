// Stage 4 G4 (ARCH_시험 M-1 · M-2 · R-1 · R-2 · R-6 — the ones this PC can do; review S4-32 §3), the 2판 frame on a built
// app, two tabs of one browser (the bus between them):
// M-1 the same key (the group's choice) written by both tabs at nearly the same moment, 100 times — the live tabs agree
//     every time; a tab opened again (every 10th) remembers the agreed one, else "one step old" is counted;
// M-2 a tab that writes and closes at once while the other writes — a tab opened after has one of the two (never broken);
// R-1 six windows (four in tab A · two in tab B — one group): a point chosen in A's first window — the time until all six
//     windows show it (the frames' note), 15 points — p95 ≤ 150 ms;
// R-2 the pointer at ~60 Hz in A (moves made in the page — the tool cannot keep 60 Hz) — in B the share received and the
//     delay (p95 ≤ 50 ms · ≥ 80 %);
// R-6 memory: the JS heap with six windows, and after 20 rounds of opening and closing them (gc between).
// Times across the tabs: performance.timeOrigin + now (one machine — one clock). Headless Chrome.
// Usage: NODE_PATH=frontend/node_modules node scripts/g4_more_check.cjs <base url> [out json]
const { chromium } = require('playwright');
const fs = require('fs');

const [BASE, OUT] = process.argv.slice(2);
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
const sum = (a) => ({ n: a.length, p50: pct(a, 0.5), p95: pct(a, 0.95), max: a.length ? Math.max(...a) : null });
const spy = () => { // (every tab: when each window's point note and each chart's pointer mark change — absolute ms)
  window.__abs = () => performance.timeOrigin + performance.now();
  window.__notes = []; window.__ptr = []; window.__up = [];
  window.addEventListener('pointerup', () => window.__up.push(window.__abs()), true);
  const last = new Map(), lastP = new Map();
  setInterval(() => {
    document.querySelectorAll('.core-win').forEach((w, i) => {
      const n = w.querySelector('[data-note=point]'); const t = n ? (n.getAttribute('data-tip') || n.textContent) : '';
      if (t && t !== last.get(i)) { last.set(i, t); window.__notes.push([i, t, window.__abs()]); }
      const c = w.querySelector('[data-testid=fprun-chart] canvas[data-pointer]'); const p = c ? c.dataset.pointer : '';
      if (p !== lastP.get(i)) { lastP.set(i, p); if (p) window.__ptr.push([i, p, window.__abs()]); }
    });
  }, 2);
};
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const res = [], out = {};
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript(spy);
    const tab = async (name) => {
      const p = await ctx.newPage(); p.on('pageerror', (x) => errors.push(`${name}: ${String(x).slice(0, 160)}`));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      // (the tree draws only the rows in view — UI_07 E-26 — and a tab opened on a kept workspace comes back scrolled to its
      // chosen roll: the top first, or the equipment row is not there)
      await p.locator('[role=tree]').first().evaluate((t) => { let e = t; while (e && e.scrollHeight <= e.clientHeight) e = e.parentElement; if (e) e.scrollTop = 0; }).catch(() => {}); await p.waitForTimeout(300);
      for (const l of [2, 3]) { const r = p.locator(`[role=treeitem][aria-level="${l}"]`).first(); if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click(); await p.waitForTimeout(300); }
      return p;
    };
    const roll = (p, n) => p.locator('[role=treeitem][aria-level="4"]').nth(n);
    const chosen = (p) => p.locator('[role=treeitem].picked .core-row-label').allTextContents().then((x) => x.join(','));
    // ---- M-1
    let A = await tab('A'), B = await tab('B');
    let agree = 0, reopened = 0, sameAfter = 0, oneOld = 0; const disagree = [];
    for (let i = 0; i < 100; i++) {
      await Promise.all([roll(A, i % 5).click(), roll(B, (i + 2) % 5).click()]);
      await A.waitForTimeout(250);
      let a = await chosen(A), bb = await chosen(B);
      for (let k = 0; k < 10 && a !== bb; k++) { await A.waitForTimeout(100); a = await chosen(A); bb = await chosen(B); }
      if (a === bb && a) agree++; else disagree.push([i, a, bb]);
      if (i % 10 === 9) {
        const C = await tab('C'); await C.waitForTimeout(500);
        const c = await chosen(C); reopened++;
        if (c === a) sameAfter++; else oneOld++;
        await C.close();
      }
    }
    out.M1 = { rounds: 100, agree, reopened, sameAfter, oneStepOld: oneOld, disagree: disagree.slice(0, 5) };
    check(`M-1: the live tabs agree ${agree} / 100 · a tab opened again has the agreed one ${sameAfter} / ${reopened} (one step old ${oneOld})`, agree === 100, out.M1);
    // ---- M-2: A writes and closes at once
    const choices = new Set();
    let broken = 0;
    for (let i = 0; i < 10; i++) {
      const Ai = await tab(`A${i}`);
      const x = (await roll(Ai, i % 5).locator('.core-row-label').textContent()).trim(), y = (await roll(B, (i + 3) % 5).locator('.core-row-label').textContent()).trim();
      await Promise.all([roll(Ai, i % 5).click().then(() => Ai.close()), roll(B, (i + 3) % 5).click()]);
      await B.waitForTimeout(400);
      const C = await tab('C2'); await C.waitForTimeout(400);
      const c = await chosen(C); choices.add(c === x ? 'x' : c === y ? 'y' : `other:${c}`);
      if (c !== x && c !== y) broken++;
      await C.close();
    }
    out.M2 = { rounds: 10, kinds: [...choices], broken };
    check(`M-2: a tab that writes and closes at once — after, one of the two every time (${[...choices].join(' · ')}) · broken ${broken}`, broken === 0, out.M2);
    await A.close(); await B.close();
    // ---- R-1 · R-2: six windows — four in A, two in B
    A = await tab('A'); B = await tab('B');
    await roll(A, 0).click(); await roll(A, 1).click({ modifiers: ['Meta'] }); await A.waitForTimeout(300);
    await A.click('.core-ribbon-tabs [data-tab="tab.home"]'); await A.click('[data-cmd="arrange.tile"]');
    for (let i = 0; i < 4; i++) { await A.click('.core-rbtn[data-cmd="open.fprun"]'); await A.waitForTimeout(200); }
    await B.bringToFront(); await B.click('.core-ribbon-tabs [data-tab="tab.home"]'); await B.click('[data-cmd="arrange.side"]');
    for (let i = 0; i < 2; i++) { await B.click('.core-rbtn[data-cmd="open.fprun"]'); await B.waitForTimeout(200); }
    for (const [p, n] of [[A, 4], [B, 2]]) for (let i = 0; i < n; i++) await p.locator('[data-testid=fprun-body]').nth(i).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 });
    await A.bringToFront(); await A.waitForTimeout(2500);
    const cv = await A.locator('[data-testid=fprun-body]').first().locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    const lat = [];
    for (let i = 0; i < 15; i++) {
      await A.evaluate(() => { window.__notes = []; window.__up = []; }); await B.evaluate(() => { window.__notes = []; });
      await A.mouse.click(cv.x + cv.width * (0.15 + 0.045 * i), cv.y + cv.height * 0.5); await A.waitForTimeout(1200);
      const up = (await A.evaluate(() => window.__up))[0];
      const na = await A.evaluate(() => window.__notes), nb = await B.evaluate(() => window.__notes);
      const firsts = new Map(); for (const [w, t, at] of [...na.map((x) => [`A${x[0]}`, x[1], x[2]]), ...nb.map((x) => [`B${x[0]}`, x[1], x[2]])]) if (!firsts.has(w)) firsts.set(w, at);
      if (up && firsts.size >= 6) lat.push(Math.max(...[...firsts.values()]) - up);
    }
    out.R1 = { windows: 6, ...sum(lat) };
    check(`R-1: six windows (A four · B two) — a point chosen → all six show it: p95 ${out.R1.p95?.toFixed(1)} ms of ${lat.length} (≤ 150)`, lat.length >= 12 && out.R1.p95 <= 150, out.R1);
    // R-2: the pointer at ~60 Hz in A's first chart, 2 s
    await A.evaluate(() => { window.__ptr = []; }); await B.evaluate(() => { window.__ptr = []; });
    // (the tool's own mouse — the page's made-up events do not reach the chart; paced at ~16 ms, the real rate measured)
    const t0 = Date.now();
    for (let k = 0; k < 120; k++) { await A.mouse.move(cv.x + 5 + (cv.width - 10) * (k / 120), cv.y + cv.height * 0.5); await A.waitForTimeout(12); }
    out.R2rate = 120 / ((Date.now() - t0) / 1000);
    await A.waitForTimeout(400);
    const pa = await A.evaluate(() => window.__ptr.filter((x) => x[0] === 0)), pb = await B.evaluate(() => window.__ptr);
    const seenA = new Map(pa.map(([, p, at]) => [p, at]));
    const recv = new Map(); for (const [, p, at] of pb) if (!recv.has(p)) recv.set(p, at);
    const delays = [...recv].filter(([p]) => seenA.has(p)).map(([p, at]) => at - seenA.get(p));
    out.R2 = { sentDistinct: seenA.size, receivedDistinct: [...recv.keys()].filter((p) => seenA.has(p)).length, ...sum(delays) };
    const share = seenA.size ? out.R2.receivedDistinct / seenA.size : 0;
    check(`R-2: the pointer at ${out.R2rate?.toFixed(0)} Hz — B received ${(100 * share).toFixed(0)} % of A's ${seenA.size} positions · delay p95 ${out.R2.p95?.toFixed(1)} ms (≥ 80 % · ≤ 50)`, share >= 0.8 && out.R2.p95 <= 50, out.R2);
    // ---- R-6: memory — A's heap with its four + B's two; then 20 rounds of opening and closing six in one tab
    const heap = async (p) => p.evaluate(async () => { if (window.gc) { window.gc(); window.gc(); } await new Promise((r) => setTimeout(r, 300)); return performance.memory.usedJSHeapSize; });
    const withSix = (await heap(A)) + (await heap(B));
    await B.close();
    const M = await tab('M');
    const h0 = await heap(M);
    await roll(M, 0).click(); await M.click('.core-ribbon-tabs [data-tab="tab.home"]'); await M.click('[data-cmd="arrange.tile"]');
    const openSix = async () => { for (let i = 0; i < 6; i++) { await M.click('.core-rbtn[data-cmd="open.fprun"]'); await M.waitForTimeout(150); } await M.locator('[data-testid=fprun-body] [data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await M.waitForTimeout(1500); };
    const closeAll = async () => { for (let k = 0; k < 10; k++) { const x = M.locator('.core-win [aria-label="창 닫기"], .core-win [data-cmd="win.close"]').first(); if (!(await x.count())) break; await x.click(); await M.waitForTimeout(80); } };
    await openSix(); const h1 = await heap(M);
    for (let r = 0; r < 20; r++) { await closeAll(); await openSix(); }
    await closeAll(); const h2 = await heap(M);
    out.R6 = { sixWindowsTwoTabsMB: withSix / 1e6, emptyMB: h0 / 1e6, sixInOneMB: h1 / 1e6, perWindowMB: (h1 - h0) / 6 / 1e6, after20RoundsClosedMB: h2 / 1e6, grownMB: (h2 - h0) / 1e6 };
    check(`R-6: memory — six windows in one tab ${(h1 / 1e6).toFixed(0)} MB (a window ≈ ${out.R6.perWindowMB.toFixed(1)} MB · ≤ 150) · after 20 rounds of opening and closing, closed ${(h2 / 1e6).toFixed(0)} MB (from ${(h0 / 1e6).toFixed(0)})`, out.R6.perWindowMB <= 150, out.R6);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
