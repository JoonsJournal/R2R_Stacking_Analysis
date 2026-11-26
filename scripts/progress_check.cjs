// F4 (S5_진행_걸음0 §6 · 2): a wait in a 2판 window says its seconds and a moving meter — the FP run chart's answer held
// back 4 s (route): the window counts up ("n초"), a moving meter shows, and both go when the answer comes.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/progress_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    await p.route(/\/fp-run\?/, async (r) => { await new Promise((f) => setTimeout(f, 4500)); await r.continue(); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await row(3, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const win = p.locator('.core-win').first();
    const said = [];
    for (let i = 0; i < 8; i++) {
      await p.waitForTimeout(500);
      said.push({ text: ((await win.locator('[data-cell]').first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ').slice(0, 60),
        meter: await win.locator('.core-cell-meter').count(), moving: await win.locator('.core-cell-meter.moving').count() });
    }
    const secs = said.map((x) => Number(/(\d+)초/.exec(x.text)?.[1] ?? NaN)).filter((x) => Number.isFinite(x));
    check(`while it waits: the seconds count up (${secs.join(' → ')}) · a moving meter (${said.map((x) => x.moving).join('')})`,
      secs.length >= 3 && secs[secs.length - 1] > secs[0] && said.some((x) => x.moving > 0), said);
    await p.getByTestId('fprun-body').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(3000);
    check(`the answer came: no meter, no seconds (${await win.locator('.core-cell-meter').count()})`, (await win.locator('.core-cell-meter').count()) === 0, null);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
