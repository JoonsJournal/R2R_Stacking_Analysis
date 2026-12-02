// 검토 S7-72 · S7-74 §2-2 — 관리도(모델마다 색 · 모델이 바뀐 자리) 사진 한 장 · 상세 창 '결과' 와 함께. Big data (rc5 build → the
// rc4 backend); the first equipment with 8 rolls or more and two models or more. Through shot_guard (no forbidden names).
// Usage: node scripts/s9d_control_shot.cjs http://127.0.0.1:8072 <outDir>
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  const errors = []; p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    let picked = null;
    for (let i = 0; i < Math.min(60, await rows.count()); i++) {
      const n = Number(((await rows.nth(i).innerText()) ?? '').match(/롤\s*(\d+)/)?.[1] ?? 0);
      if (n < 8) continue;
      await rows.nth(i).click(); await p.waitForTimeout(300);
      if (!(await p.locator('section.core-win[data-kind=eqcontrol]').count())) await p.locator('.core-ribbon [data-cmd="open.eqcontrol"]').first().click();
      await p.getByTestId('eqcontrol-pt').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(800);
      const models = await p.locator('[data-testid=eqcontrol-model-change]').count() + 1; // (a model change line: two models or more)
      if (models >= 2) { picked = { i, n, models }; break; }
    }
    console.log('equipment', JSON.stringify(picked));
    if (!picked) throw new Error('no equipment with 8 rolls and two models in the first 60');
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    // (LIMITS=모델마다 — S7-81 §4: with the rc5 backend on 8067 · otherwise '자동')
    if (process.env.LIMITS) { await p.locator('section.core-win[data-kind=eqcontrol] [data-cmd="opt.eqcontrol.limits"]').first().click(); await p.waitForTimeout(400);
      await p.locator('[role=menuitem], [role=menuitemradio], [role=option]').filter({ hasText: process.env.LIMITS }).first().click(); await p.waitForTimeout(2500); }
    console.log('model limit groups', await p.getByTestId('eqcontrol-model-limits').count());
    await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(1500);
    await p.evaluate(() => { for (const x of document.querySelectorAll('[data-testid=say-line]')) x.style.visibility = 'hidden'; }); await p.mouse.move(5, 1000); await p.waitForTimeout(400);
    await shot(p, { path: `${OUT}/${process.env.LIMITS ? 'S9d_eqcontrol_each_d1920.png' : 'S9d_eqcontrol_models_d1920.png'}` });
  } catch (e) { errors.push(String(e).split('\n')[0]); }
  await b.close(); console.log('page errors', errors.length); errors.forEach((e) => console.log('  ' + e));
  process.exit(errors.length ? 1 : 0);
})();
