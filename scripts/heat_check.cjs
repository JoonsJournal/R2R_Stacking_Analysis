// 5단계 차례 7 · 층 히트맵 걸음 4 ~ 6 (rc4): the 2판 window — rc8's LayerHeatmaps given the window's options. The roll
// ribbon opens it (a work build: the window — not the old frame's tab) · it draws a panel · the tool row's 값 → the question
// asks that value (roll_layers?param=…) and the body says it · the group's parity (the FP run chart's very option) reaches it.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/heat_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = [];
    p.on('request', (r) => { if (/\/roll_layers\?/.test(r.url())) asked.push(new URL(r.url()).searchParams.get('param')); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await lv(4).nth(0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const open = p.locator('.core-ribbon [data-cmd="open.rollheat"]');
    check(`the roll ribbon offers 층 히트맵 as a window (${await open.count()}) — not the old row (${await p.locator('.core-ribbon [data-cmd="baro.roll.layers"]').count()})`,
      (await open.count()) === 1 && (await p.locator('.core-ribbon [data-cmd="baro.roll.layers"]').count()) === 0, null);
    await open.click();
    const body = p.getByTestId('heat-body').first(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(6000);
    const panels = await body.getByTestId('lh-panel').count();
    check(`it draws (${panels} panel · asked ${asked.join(',')})`, panels >= 1 && asked.includes('tx'), { panels, asked });
    const w = p.locator('.core-win').first();
    await w.locator('.core-win-tools [data-cmd="opt.rollheat.param"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-list="opt.rollheat.param"] [data-cmd="opt.rollheat.param.rot"]').click(); await p.waitForTimeout(5000);
    check(`값 → 회전 변위: asked param=rot (${asked.slice(-1)}) · the body says it (${await body.getAttribute('data-param')})`,
      asked.includes('rot') && (await body.getAttribute('data-param')) === 'rot', asked);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
