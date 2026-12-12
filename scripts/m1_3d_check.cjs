// 3D [지금 | 가정] (NOTE_1205 §4-2 · S7-188 §4): the 만약 보기 window with M1 (FP3 · 90° and 180°) → the bar panel draws its 3D —
// a canvas, its words (solid = assumed · faint rings = now) — and the window never falls (12/12: it threw '분석 설정을 아직
// 불러오지 않았습니다' — the 3D's colours read the settings before they came; no e2e covered this panel). The big copy, its first
// equipment's first model (as whatif_m1_check). Usage: [W=1366] node scripts/m1_3d_check.cjs <base> [outDir — pictures]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], W = Number(process.env.W || 1920);
const res = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  for (const turn of [90, 180]) {
    const p = await (await b.newContext({ viewport: { width: W, height: 1080 }, colorScheme: 'dark' })).newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
    try {
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(400);
      await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
      await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
      await p.locator('.core-ribbon [data-cmd="open.whatif"]').first().click();
      const body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 });
      await body.getByTestId('wi-m1').check(); await body.getByTestId('wi-m1-cam').selectOption('2'); await body.getByTestId('wi-m1-turn').selectOption(String(turn));
      await body.getByTestId('whatif-go').click();
      const three = body.getByTestId('whatif-m1bar-3d');
      await three.waitFor({ timeout: 600000 });
      await three.scrollIntoViewIfNeeded(); await p.waitForTimeout(2500);
      const words = (await three.innerText()).replace(/\s+/g, ' ').trim(), canvas = await three.locator('canvas').count();
      check(`${turn}°: 3D 그림 ${canvas} · "${words.slice(0, 60)}" · page error ${errs.length}`,
        canvas === 1 && new RegExp(`${turn}°`).test(words) && /테 = 지금/.test(words) && errs.length === 0, { canvas, words, errs });
      if (OUT) await shot(body.getByTestId('whatif-m1bar'), { path: `${OUT}/M1_3d_${turn}_d${W}.png` });
    } catch (e) {
      check(`${turn}°: the window`, false, { stopped: String(e).split('\n')[0], errs });
    }
    await p.context().close();
  }
  await b.close();
  process.exit(res.length === 2 && res.every((r) => r.ok) ? 0 : 1);
})();
