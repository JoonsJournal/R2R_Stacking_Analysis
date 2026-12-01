// 5단계 차례 3-나 걸음 7 (S5_차례3나_걸음0_묶음띠.md §6 · review S5-6 §3 "문의 잼"): the roll matrix's bands in three picks —
// two models (≤ 30 rolls: open, full rows) · the models named "CM22" (31 ~ 200 rolls: open, short rows) · a range of models
// in the explorer's order (over 200 rolls: folded) — a photo each (dark 1920) and, on the largest: the time to the first
// band, the page's JS heap, a band opened → drawn, a cell pressed → its mark (20 presses, p95; 3-가: 11 ms).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_bands_measure.cjs <base url> <photo dir>
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const [BASE, OUT] = process.argv.slice(2);
const p95 = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]; };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--enable-precise-memory-info'] });
  const out = [];
  const page = async () => {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('r2r.theme', 'dark'); } catch { /* none */ } });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    return p;
  };
  const open = async (p) => {
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.none"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const t0 = Date.now(); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    await p.getByTestId('mx-band').first().waitFor({ timeout: 60000 });
    return { body: p.getByTestId('matrix-body'), first: Date.now() - t0 };
  };
  { // two models
    const p = await page();
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(2, 1).locator('.core-fold').click(); await p.waitForTimeout(400);
    const ms = p.locator('[role=treeitem][aria-level="3"]'); await ms.nth(0).click(); await ms.nth(1).click({ modifiers: ['Meta'] });
    const { body } = await open(p); await p.waitForTimeout(4000);
    out.push({ pick: 'two models', bands: await body.getAttribute('data-bands'), open: await body.getAttribute('data-open') });
    await shot(p, { path: `${OUT}/S5_3나_띠_12롤.png` }); await p.context().close();
  }
  { // "CM22" — every model of that name (Ctrl)
    const p = await page();
    await p.getByPlaceholder('이름으로 거르기').fill('CM22'); await p.waitForTimeout(1500);
    const ms = p.locator('[role=treeitem][aria-level="3"]'); const nm = await ms.count();
    await ms.nth(0).click(); for (let i = 1; i < nm; i++) await ms.nth(i).click({ modifiers: ['Meta'] });
    const { body } = await open(p); await p.waitForTimeout(5000);
    out.push({ pick: 'CM22 models', bands: await body.getAttribute('data-bands'), open: await body.getAttribute('data-open') });
    await shot(p, { path: `${OUT}/S5_3나_띠_34롤.png` }); await p.context().close();
  }
  { // a range in the explorer's order (Shift) — over 200 rolls: folded
    const p = await page();
    await p.getByPlaceholder('이름으로 거르기').fill('CM22'); await p.waitForTimeout(1500);
    const ms = p.locator('[role=treeitem][aria-level="3"]'); const nm = await ms.count();
    await ms.nth(0).click(); await ms.nth(nm - 1).click({ modifiers: ['Shift'] }); await p.waitForTimeout(800);
    await p.getByPlaceholder('이름으로 거르기').fill(''); await p.waitForTimeout(800);
    const { body, first } = await open(p); await p.waitForTimeout(3000);
    const heap = await p.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6));
    const bands = await body.getAttribute('data-bands');
    const allH = await body.evaluate((e) => e.scrollHeight), headH = await body.getByTestId('mx-band').first().evaluate((e) => Math.round(e.getBoundingClientRect().height)); // (review S5-7 ①: a folded band one line)
    await shot(p, { path: `${OUT}/S5_3나_띠_많음.png` });
    // a band opened → drawn
    const band = body.getByTestId('mx-band').nth(1);
    const t1 = Date.now(); await band.locator('.mx-band-fold').click(); await band.getByTestId('mx-main').waitFor({ timeout: 30000 }); const drawn = Date.now() - t1;
    await p.waitForTimeout(800);
    // a cell pressed → its mark (the band root's data-sel — 20 presses along the first row)
    const g = await band.getByTestId('mx-main').boundingBox(), root = band.getByTestId('matrix-band');
    const ms2 = [];
    for (let k = 0; k < 20; k++) {
      const before = await root.getAttribute('data-sel');
      const t = await p.evaluate(() => performance.now());
      await p.mouse.click(g.x + 6 + (k % 2) * 22, g.y + 11); // (the first row's first two cells, by turns)
      await p.waitForFunction((bf) => { const e = document.querySelectorAll('[data-testid=mx-band]')[1]?.querySelector('[data-testid=matrix-band]'); return e && e.getAttribute('data-sel') && e.getAttribute('data-sel') !== bf; }, before, { timeout: 5000 }).catch(() => {});
      ms2.push(Math.round((await p.evaluate(() => performance.now())) - t));
    }
    out.push({ pick: `range of models (${bands} bands)`, foldedBandPx: headH, allBandsPx: allH, firstBandMs: first, heapMB: heap, openDrawnMs: drawn, pressMarkP95: p95(ms2), pressMarkMax: Math.max(...ms2) });
    await p.context().close();
  }
  { // the same press → mark on one model (3-가's body — the baseline by this method)
    const p = await page();
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.none"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    const body = p.getByTestId('matrix-body'); await body.getByTestId('mx-main').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const g = await body.getByTestId('mx-main').boundingBox(), ms2 = [];
    for (let k = 0; k < 20; k++) {
      const before = await body.getAttribute('data-sel');
      const t = await p.evaluate(() => performance.now());
      await p.mouse.click(g.x + 6 + (k % 2) * 22, g.y + 11);
      await p.waitForFunction((bf) => { const e = document.querySelector('[data-testid=matrix-body]'); return e && e.getAttribute('data-sel') && e.getAttribute('data-sel') !== bf; }, before, { timeout: 5000 }).catch(() => {});
      ms2.push(Math.round((await p.evaluate(() => performance.now())) - t));
    }
    out.push({ pick: 'one model (baseline, same method)', pressMarkP95: p95(ms2), pressMarkMax: Math.max(...ms2) });
    await p.context().close();
  }
  await b.close();
  for (const o of out) console.log(JSON.stringify(o));
})();
