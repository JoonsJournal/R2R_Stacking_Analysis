// 검토 S7-145 §1-5: the equipment-mixed roll matrix → a bar cell of another equipment · roll → the bar-level 3D window follows
// ('지금' = the clicked bar → 3D data-uid = it · its head names it). Path: a bar picked → 3D opened → two equipments picked →
// 롤 매트릭스 (two sections) → cells in both sections. A click that does not move '지금' (between bars) is not counted.
// Usage: NODE_PATH=frontend/node_modules node scripts/mixmx_3d_check.cjs <base>
const { chromium } = require('playwright');
const res = [];
const check = (name, ok, got) => { res.push(!!ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(got).slice(0, 300)}`}`); };
const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  for (const l of [2, 3, 4]) { await row(l, 0).locator('.core-fold').click(); await p.waitForTimeout(500); }
  await row(5, 0).click(); await p.waitForTimeout(600);
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
  const b3 = p.getByTestId('bar3d-body'); await b3.first().waitFor({ timeout: 90000 }); await p.waitForTimeout(3000);
  console.log('3D opened on', await b3.first().getAttribute('data-uid'));
  await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(2, 0).click(); await row(2, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(800);
  await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
  await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(3000);
  const mx = p.getByTestId('matrix-body'); await mx.getByTestId('mx-main').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(3000);
  const n = await mx.getByTestId('mx-main').count(); console.log('sections', n, '3D now', await b3.first().getAttribute('data-uid').catch(() => '(gone)'));
  const head = async () => (await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 70);
  let last = '', other = 0;
  check(`two sections (${n})`, n >= 2, n);
  for (let k = 0; k < n; k++) {
    const g = await mx.getByTestId('mx-main').nth(k).boundingBox();
    for (const [fx, fy] of [[0.2, 0.2], [0.6, 0.8], [0.35, 0.5], [0.8, 0.2], [0.1, 0.9]]) {
      await p.mouse.click(g.x + g.width * fx, g.y + g.height * fy); await p.waitForTimeout(3000);
      const st = (await p.locator('[data-area=status]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').match(/지금: (.*?) (되돌리기|✕)/)?.[1] ?? '';
      const ms = await mx.getAttribute('data-sel').catch(() => '');
      const u3 = await b3.first().getAttribute('data-uid').catch(() => ''), full = st.split(' · ')[0];
      if (full.includes('|') && full !== last) { check(`section ${k}: 지금 ${full.split('|').filter((_, i) => i === 0 || i === 3).join(' ')} → 3D ${(u3 ?? '').split('|').filter((_, i) => i === 0 || i === 3).join(' ')}`, u3 === full, { full, u3 }); if (k === 1) other++; }
      last = full;
      console.log(`  section ${k} (${fx},${fy}) | mx ${ms} | 지금 ${st} | 3D ${await b3.first().getAttribute('data-uid').catch(() => '(gone)')} | head ${await head()}`);
    }
  }
  check(`a bar of the other equipment followed (${other})`, other >= 1, other);
  check('no page error', errs.length === 0, errs);
  await b.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})();
