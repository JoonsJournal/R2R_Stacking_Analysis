// U-133 (review S5-12 §3 ①): the 2판 FP chart says a dummy bar's layers in the site's numbers (internal + n — lib/layerName)
// — on the separate dummy test data (seed_mssql --dummy → a data set loaded from log.BarsData_dummy; it must be the default
// data set while this runs): its layer axis' labels — a bar with n 5: 20 · 40 … 120 (round as shown — S7-3 §2; the last the
// site's 120); a bar with n 0: 20 · 40 … 120.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/dummy_layers_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const root = ((await p.locator('[role=treeitem][aria-level="1"]').first().textContent()) ?? '').trim();
    check(`the default data set is the dummy test data ("${root.slice(0, 40)}")`, /더미 시험/.test(root), root);
    const row = (l, text) => p.locator(`[role=treeitem][aria-level="${l}"]`, { hasText: text }).first();
    await row(2, 'DEQ7').locator('.core-fold').click(); await p.waitForTimeout(300);
    await row(3, 'MODEL-Y').locator('.core-fold').click(); await p.waitForTimeout(500);
    for (const [roll, n] of [['D2', 5], ['D1', 0]]) {
      // the roll's first bar — the FP chart window over it
      // (the bar picked straight — a click on a bar inside a picked model only moves the group's current one, the pick
      //  stays the model and the FP chart takes bars: 5단계 3-나)
      const r = row(4, roll); await r.locator('.core-fold').click(); await p.waitForTimeout(800);
      await p.locator(`[role=treeitem][aria-level="5"]`, { hasText: 'Bar 1' }).first().click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.fpchart"]');
      const win = p.locator('.core-win').last(); await win.getByText('X · MD').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
      // the layer axis' labels (SVG text): the site's numbers — every label n + 20 k (internal 20 · 40 … shifted by n) and the
      // last the site's last layer (TOTAL_LAYER 120 — internal 120 − n)
      const ticks = [...new Set(await win.evaluate((w) => [...w.querySelectorAll('svg text')].map((e) => (e.textContent ?? '').trim()).filter((x) => /^\d{1,3}$/.test(x)).map(Number)))].sort((x, y) => x - y);
      const top = ticks[ticks.length - 1], inner = ticks.slice(0, -1);
      check(`FP chart · ${roll} Bar 1 (n ${n}): its layer axis ${ticks.join(' · ')} — the site's numbers, round as shown (each a multiple of 20 · the last 120)`,
        ticks.length >= 4 && top === 120 && inner.every((t) => t % 20 === 0), ticks); // (review S7-3 §2: round as shown — 20 · 40 …, not 25 · 45; a bar read without its dummies would end at 115)
      await win.locator('[data-cmd="win.close"]').click().catch(() => {}); await p.waitForTimeout(300);
      await r.locator('.core-fold').click(); await p.waitForTimeout(300);
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, `${String(e).split('\n')[0]} · ${errors.join(' | ')}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
