// Stage 4 차례 4 걸음 4 (ARCH_05 6.9 ① ② · UI_05 1장 · 2장): the FP 연속 차트 window of the 2판 frame draws rc8's chart
// with what it is given from outside — two rolls picked in the explorer → a window with the real chart (its canvases
// drawn, its data set's rolls) · two windows of the kind: the value kind (the window's option) changes one, the parity
// (the sync group's) both · the old frame's store is not written by the window (its parity stays) · no page error.
// Photos (dark): the window at 1920 and 1366. Headless Chrome against a built app (`?shell=v07`).
// Usage: NODE_PATH=frontend/node_modules node scripts/fprun_window_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');

const [BASE, SHOTS] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (level, n) => p.locator(`[role=treeitem][aria-level="${level}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    const oldParity = await p.evaluate(() => sessionStorage.getItem('r2r.parity') ?? localStorage.getItem('r2r.parity'));
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const body = p.locator('[data-testid=fprun-body]').first();
    await body.waitFor({ timeout: 15000 });
    // the chart drawn: its value canvases carry ink (not an empty box) — the largest canvas, pixels that are not clear
    const t0 = Date.now();
    let ink = 0;
    while (Date.now() - t0 < 30000 && ink < 500) {
      ink = await body.evaluate((el) => {
        const cs = [...el.querySelectorAll('canvas')].filter((c) => c.width * c.height > 20000);
        let n = 0;
        for (const c of cs) { const d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data; if (!d) continue; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++; }
        return n;
      });
      if (ink < 500) await p.waitForTimeout(300);
    }
    check(`the window draws rc8's chart with its rolls (ink ${ink} px sampled · ${((Date.now() - t0) / 1000).toFixed(1)} s)`, ink >= 500, ink);
    const rows = await body.locator('canvas').count();
    check(`its rows (canvases ${rows})`, rows >= 4, rows);
    if (SHOTS) {
      await p.mouse.move(960, 10); await p.waitForTimeout(300);
      await p.screenshot({ path: `${SHOTS}/S4_4_d1920_fprun.png` });
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(800);
      await p.screenshot({ path: `${SHOTS}/S4_4_d1366_fprun.png` });
      await p.setViewportSize({ width: 1920, height: 1065 }); await p.waitForTimeout(500);
    }
    // a second window of the kind (the same picked rolls)
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    await p.locator('[data-testid=fprun-body]').nth(1).waitFor({ timeout: 15000 });
    await p.waitForTimeout(1500);
    const w = (i) => p.locator('[data-testid=fprun-body]').nth(i);
    const on = async (i, id) => (await w(i).locator(`[data-testid="fprun-${id}"]`).first().getAttribute('aria-pressed')) === 'true';
    await w(0).locator('[data-testid="fprun-value-raw"]').first().click(); await p.waitForTimeout(500);
    const v = [await on(0, 'value-raw'), await on(1, 'value-raw'), await on(1, 'value-actual')];
    check('the value kind is the window\'s: window 1 → 측정값, window 2 stays 보정값', v[0] && !v[1] && v[2], v);
    await w(0).locator('[data-testid="fprun-parity-odd"]').first().click(); await p.waitForTimeout(500);
    const par = [await on(0, 'parity-odd'), await on(1, 'parity-odd')];
    check('the parity is the sync group\'s: both windows → 홀', par[0] && par[1], par);
    const after = await p.evaluate(() => sessionStorage.getItem('r2r.parity') ?? localStorage.getItem('r2r.parity'));
    check('the old frame\'s store is not written by the window (its parity as it was)', after === oldParity, { oldParity, after });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
