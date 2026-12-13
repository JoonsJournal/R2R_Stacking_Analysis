// U-175 (검토 S7-85c §4 · 시험 6): a cause analysis → map A's row of that equipment gets the verdict chip and its phenomena's
// cells a ring — without a reload, within seconds (the map asks again while shown) · the chip pressed → the cause window on
// those rolls · page errors 0. Needs a data set where the cause analysis finds a family (scratch).
// Usage: [EQ=EQ054] node scripts/eqmap_verdict_check.cjs <base> [outDir] — with EQ, an equipment whose analysis finds a family: a ring is asked too
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || ''; // (EQ: the equipment to analyse — the tree's filter)
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
    const grid = p.locator('section.core-win[data-kind=eqmap] [data-testid=eqgrid]').first();
    await grid.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const v0 = Number((await grid.getAttribute('data-verdicts')) ?? 0);
    // the cause analysis on an equipment's rolls (the tree's first equipment with two rolls or more)
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(600); }
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    const r4 = p.locator('[role=treeitem][aria-level="4"]'); const nr = Math.min(3, await r4.count());
    await r4.nth(0).click(); for (let i = 1; i < nr; i++) await r4.nth(i).click({ modifiers: ['Meta'] }); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-body').first().locator('[data-testid=cause-found]').waitFor({ timeout: 90000 });
    const tDone = Date.now();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(500);
    let v1 = v0, rings = 0;
    for (let i = 0; i < 30 && v1 <= v0; i++) { await p.waitForTimeout(1000); v1 = Number((await grid.getAttribute('data-verdicts')) ?? 0); rings = Number((await grid.getAttribute('data-rings')) ?? 0); }
    const secs = ((Date.now() - tDone) / 1000).toFixed(0);
    check(`① the cause answer → the map's verdict chips ${v0} → ${v1} in ${secs} s (no reload) · rings ${rings}`, v1 > v0 && (!EQ || rings >= 1), { v0, v1, rings });
    if (OUT) await shot(p, { path: `${OUT}/U175_eqmap_verdict_d1920.png` });
    // ② the chip pressed → the cause window on its rolls (the pick: those rolls)
    const box = await grid.boundingBox(); const k = (await grid.getAttribute('data-k')).split('x').map(Number);
    const ids = (await grid.getAttribute('data-first')).split(','); // (the first rows' ids — find the one with a chip by hovering the column)
    let pressed = false;
    for (let i = 0; i < Math.min(40, Number(await grid.getAttribute('data-rows'))); i++) {
      const y = box.y + i * k[1] + k[1] / 2, x = box.x + box.width - 80;
      await p.mouse.move(x, y); await p.waitForTimeout(120);
      const tipText = await p.locator('.core-tip, [role=tooltip]').first().innerText().catch(() => '');
      if (/원인 분석\(가장 최근\)/.test(tipText)) { await p.mouse.click(x, y); pressed = true; break; }
    }
    await p.waitForTimeout(2500);
    const sel = await p.locator('[role=treeitem][aria-selected=true]').count();
    check(`② the chip pressed → the cause window on its rolls (picked ${sel})`, pressed && sel >= 1 && (await p.locator('section.core-win[data-kind=causean]').count()) >= 1, { pressed, sel, ids: ids.length });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
