// RC8 부품 대조 46 · CHECK_rc4 70: rc8's 3D [맞춤] (ViewHead — 'the stack's box again') on the 3D window's tool row: after a drag and a
// wheel, 맞춤 draws the camera again on the box (rc8's fitNonce — the turn is kept, as rc8's). Usage: node scripts/bar3d_fit_check.cjs http://127.0.0.1:8057
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  await p.goto(`${process.argv[2]}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(700);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(4, 0).click(); await rollToBars(p);
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').first().click(); await p.waitForTimeout(6000);
  const body = p.locator('[data-testid=bar3d-body]').first(), cv = body.locator('canvas').first();
  const img = async () => (await cv.screenshot()).toString('base64');
  const face = () => body.getAttribute('data-face');
  const a0 = await img(), f0 = await face();
  const bb = await cv.boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2 + 220, bb.y + bb.height / 2 + 60, { steps: 12 }); await p.mouse.up(); await p.waitForTimeout(800);
  await p.mouse.wheel(0, -600); await p.waitForTimeout(800);
  const a1 = await img(), f1 = await face();
  const btn = p.locator('.core-win-tools [data-cmd="bar3d.fit"]'); console.log('fit buttons', await btn.count());
  await btn.first().click(); await p.waitForTimeout(1500);
  const a2 = await img(), f2 = await face();
  const ok = (await btn.count()) === 1 && a1 !== a0 && a2 !== a1 && f2 === f0;
  console.log(`${ok ? "ok  " : "FAIL"} the tool row 맞춤: a drag + wheel moved the picture (${a1 !== a0}) · 맞춤 drew it again (${a2 !== a1}) · the face kept (${f0} → ${f2})`);
  await b.close(); process.exit(ok ? 0 : 1);
  await b.close();
})();
