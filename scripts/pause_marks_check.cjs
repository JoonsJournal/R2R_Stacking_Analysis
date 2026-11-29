// U-130 (5단계 차례 7 걸음 2): the FP run chart's layer axis shows the pauses — a ▼ along each row's top at the paused
// layer (the server's stacktime answer; the synthetic data has no pause, so the first bar is given one here — the count
// itself has its gate: backend/tests/test_stacktime.py) · the option '멈춤 표시' (the kind's, first on) turns them off.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/pause_marks_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    let asked = 0;
    await p.route(/\/api\/equipments\/[^/]+\/stacktime\?/, async (route) => {
      asked++;
      const r = await route.fetch(); const j = await r.json();
      if (j.bars?.length) j.bars[0].late_at = [[10, 240, 40, true], [20, 21, 3.5, false]];
      await route.fulfill({ response: r, json: j });
    });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await lv(4).nth(0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const body = p.getByTestId('fprun-body').first(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(6000);
    const marks = () => body.locator('[data-testid=fprun-chart] canvas[data-pauses]').evaluateAll((l) => l.map((c) => Number(c.getAttribute('data-pauses') || 0)));
    const on = await marks();
    check(`the pause ▼ on every row (${on.join(' · ')}) · asked ${asked}`, asked > 0 && on.length > 1 && on.every((x) => x === 1), on);
    const cv = body.locator('[data-testid=fprun-chart] canvas').first(); const bx = await cv.boundingBox();
    await p.mouse.click(bx.x + bx.width * 0.5, bx.y + bx.height * 0.5, { button: 'right' }); await p.waitForTimeout(300);
    const row = await menuLine(p, 'opt.fprun.pauses'); // (걸음 2-5 ②: under '이 창의 표시' when the menu is over twelve)
    const hasRow = await row.count();
    if (hasRow) await row.first().click(); else await p.keyboard.press('Escape');
    await p.waitForTimeout(2500);
    const off = await marks();
    check(`'멈춤 표시' in the quick menu (${hasRow}) → off: no ▼ (${off.join(' · ')})`, hasRow > 0 && off.every((x) => x === 0), off);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
