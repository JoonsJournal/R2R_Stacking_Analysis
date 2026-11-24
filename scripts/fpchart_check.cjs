// 차례 5 — the second exemplar (④'s FP 차트 — V070_13c I · ARCH_요약 3장), grown with its steps. Steps 1 ~ 3: the kind is
// registered — its open command on the Bar 분석 tab (group 카메라). Step 4: rc8's FP window in the 2판 window — its bar
// one at a time (i / n), the chart fills the window, the camera from the tool row · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fpchart_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(200);
    const open = p.locator('.core-ribbon [data-cmd="open.fpchart"]').first();
    const st = [await open.count(), (await open.textContent())?.trim()];
    check(`steps 1 ~ 3: 'FP 차트' on the Bar 분석 tab`, st[0] === 1 && st[1]?.includes('FP 차트'), st);
    // step 4: a roll chosen → the window draws rc8's FP window for its bars one at a time (the frame says i / n)
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(150);
    await open.click();
    const body = p.locator('[data-testid=fpchart-body]').first();
    await body.locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
    const win = p.locator('.core-win', { has: body }).first();
    const count = await win.locator('.core-win-count').textContent();
    const titleX = await body.locator('[data-testid=fp-chart-x]').textContent();
    check(`step 4: the window draws the chart of its bar — X · Y (${(titleX ?? '').slice(0, 16)}…) · the frame's count "${count}"`, /^1 \/ \d+$/.test(count ?? '') && (await body.locator('[data-testid=fp-chart-y]').count()) === 1, { count, titleX });
    const sz = await body.locator('[data-testid=fp-chart-x] svg').first().boundingBox();
    const wb = await win.locator('.core-win-body').boundingBox();
    check(`step 4: the chart fills the window (${Math.round(sz.width)} × ${Math.round(sz.height)} in ${Math.round(wb.width)} × ${Math.round(wb.height)})`, sz.width > wb.width * 0.4 && sz.height > wb.height * 0.6, { sz, wb });
    // the camera is the window's option: FP2 from the frame's tool row → the chart is FP2's
    await win.locator('.core-win-tools [data-cmd="opt.fpchart.cam"]').click(); await p.waitForTimeout(200);
    await p.locator('[data-list="opt.fpchart.cam"] [data-cmd="opt.fpchart.cam.FP2"]').click(); await p.waitForTimeout(1200);
    const titleX2 = await body.locator('[data-testid=fp-chart-x]').textContent();
    check(`step 4: the camera from the tool row (the window's option) — the chart follows (${(titleX2 ?? '').slice(0, 16)}…)`, (titleX2 ?? '').includes('FP2_DX'), titleX2);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
