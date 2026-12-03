// rc5 #6 ② (S9f 2): 롤 매트릭스's colour legend · cell legend in the detail pane's '결과' — ① a model → the two legends ② two models
// (bands) → still there (one scale) · page errors 0.  Usage: node scripts/matrix_legend_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const eqs = p.locator('[role=treeitem][aria-level="2"]');
  const open = async (row) => { if ((await row.getAttribute('aria-expanded')) !== 'true') { await row.locator('.core-fold').click(); await p.waitForTimeout(400); } };
  const modelOf = async (i) => { const e = eqs.nth(i); await open(e); return e.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]'); };
  const legend = async () => { await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(1000);
    const part = p.getByTestId('matrix-legend-part'); return { n: await part.count(), txt: (await part.innerText().catch(() => '')).replace(/\s+/g, ' ') }; };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    await (await modelOf(0)).click(); await p.waitForTimeout(300);
    await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click(); await p.waitForTimeout(4000);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    const a = await legend();
    check(`① a model → '결과' has the legends (${a.n}) · "${a.txt.slice(0, 90)}"`, a.n === 1 && a.txt.length > 20, a);
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(200);
    await (await modelOf(0)).click(); await (await modelOf(1)).click({ modifiers: [MOD] }); await p.waitForTimeout(4000);
    await p.locator('section.core-win[data-kind=rollmatrix] .core-win-head').first().click(); await p.waitForTimeout(400);
    const c = await legend();
    check(`② two models (bands) → still there (${c.n})`, c.n === 1 && c.txt.length > 20, c);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
