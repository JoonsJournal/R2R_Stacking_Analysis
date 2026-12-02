// Stage 4 차례 7 — the structure tests (V070_PLAN2 4-3 · START_S4 7), in the 2판 frame: ① two FP 연속 차트 windows with
// different value kinds · ② one sent to a new browser tab (the tab takes it — the same window, the same group: a point
// chosen in the first tab is the moved window's too) · ③ three bars chosen — the detail pane gives their sum and each.
// (④ the workspace to text and back: core/ws/place.test.ts · model.test (structure tests ② · ④).)
// Usage: NODE_PATH=frontend/node_modules node scripts/struct_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { menuLine } = require('./lib/menuLine.cjs');

const [BASE, OUT] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(`tab 1: ${String(x).slice(0, 200)}`));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (pg, l, n) => pg.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(p, 2, 0).locator('.core-fold').click(); await row(p, 3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(p, 4, 0).click(); await row(p, 4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await W.openN(p, 'fprun', 2); // (rc5 #1: one, then 새 창으로 복제 — the ribbon brings an open one forward)
    const wins = p.locator('.core-win:has([data-testid=fprun-body])');
    for (let i = 0; i < 2; i++) await wins.nth(i).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 });
    await p.waitForTimeout(1500);
    // ① the value kinds apart
    const pick = async (i, v) => { await wins.nth(i).locator('.core-win-tools [data-cmd="opt.fprun.value"]').click(); await p.waitForTimeout(200); await p.locator(`[data-list="opt.fprun.value"] [data-cmd="opt.fprun.value.${v}"]`).click(); await p.waitForTimeout(1500); };
    await pick(0, 'raw'); await pick(1, 'rel');
    const kinds = [await wins.nth(0).locator('.core-win-tools [data-cmd="opt.fprun.value"]').innerText(), await wins.nth(1).locator('.core-win-tools [data-cmd="opt.fprun.value"]').innerText()].map((x) => x.replace(/\s|▾/g, ''));
    check(`① two FP 연속 차트 windows, each its own value kind (${kinds.join(' · ')})`, kinds[0] === '측정값' && kinds[1] === 'Datum상대값', kinds);
    if (OUT) await shot(p, { path: `${OUT}/S4_7_1_two_windows.png` });
    // ② the second to a new tab (its quick menu) — the new tab takes it
    const cv = await wins.nth(1).locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(cv.x + cv.width * 0.5, cv.y + cv.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    const line = await menuLine(p, 'win.toBrowserTab'); // (걸음 2-5 ②: under '창' when the menu is over twelve)
    const [t2] = await Promise.all([ctx.waitForEvent('page'), line.click()]);
    t2.on('pageerror', (x) => errors.push(`tab 2: ${String(x).slice(0, 200)}`));
    await t2.waitForLoadState('networkidle');
    const w2 = t2.locator('.core-win:has([data-testid=fprun-body])');
    await w2.first().locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await t2.waitForTimeout(1500);
    await p.bringToFront(); await p.waitForTimeout(800);
    const here = await wins.count(), there = await w2.count();
    const kind2 = (await w2.first().locator('.core-win-tools [data-cmd="opt.fprun.value"]').innerText()).replace(/\s|▾/g, '');
    check(`② the window to a new tab: there ${there} (its value kind "${kind2}" kept) · here ${here} (the slot let go) · the address' take= gone`, there === 1 && here === 1 && kind2 === 'Datum상대값' && !new URL(t2.url()).searchParams.has('take'), { here, there, kind2, url: t2.url() });
    // the same group across the tabs: a point chosen in tab 1 is the moved window's point
    const said = async (w) => `${await w.innerText()} ${(await w.locator('[data-tip]').evaluateAll((e) => e.map((x) => x.getAttribute('data-tip')).join(' ')))}`;
    const c1 = await wins.first().locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(c1.x + c1.width * 0.4, c1.y + c1.height * 0.5); await p.waitForTimeout(1500);
    const pt1 = (/점: (Bar\d+ · \d+층)/.exec(await said(wins.first())) ?? [])[1];
    let pt2 = '';
    for (let i = 0; i < 20 && pt2 !== pt1; i++) { await t2.waitForTimeout(250); pt2 = (/점: (Bar\d+ · \d+층)/.exec(await said(w2.first())) ?? [])[1] ?? ''; }
    check(`② the same group across the tabs: a point chosen in tab 1 (${pt1}) — the moved window shows it (${pt2})`, !!pt1 && pt1 === pt2, { pt1, pt2 });
    if (OUT) await shot(t2, { path: `${OUT}/S4_7_2_new_tab.png` });
    await t2.close();
    // ③ three bars: the detail pane's target tab — the sum and each (the first tab closed — one frame chooses)
    await p.close();
    const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); // (a fresh workspace — ③ stands alone)
    q.on('pageerror', (x) => errors.push(`③: ${String(x).slice(0, 200)}`));
    await q.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1200);
    if (await q.locator('[data-testid=start]').count()) { await q.click('[data-testid=start] [data-cmd="dialog.close"]'); await q.waitForTimeout(150); }
    for (const l of [2, 3, 4]) { // (a new tab is a new frame — its explorer starts folded)
      const r = row(q, l, 0); await r.waitFor({ timeout: 30000 });
      if ((await r.getAttribute('aria-expanded')) !== 'true') await r.locator('.core-fold').click();
      await q.waitForTimeout(500);
    }
    await q.waitForTimeout(1200);
    // (by name — the explorer draws only the rows in view, their order in the page is not the shown order)
    const bar = (name) => q.locator('[role=treeitem][aria-level="5"]').filter({ has: q.locator('.core-row-label', { hasText: new RegExp(`^${name}$`) }) }).first();
    const names = ['Bar 1', 'Bar 2', 'Bar 3'];
    await bar(names[0]).waitFor({ timeout: 30000 });
    for (const [i, n] of names.entries()) { await bar(n).click(i ? { modifiers: ['Meta'] } : {}); await q.waitForTimeout(250); }
    if (!(await q.locator('[data-testid=detail]').isVisible().catch(() => false))) { await q.keyboard.press(process.platform === 'darwin' ? 'Meta+Period' : 'Control+Period'); }
    await q.locator('[data-testid=detail]').waitFor({ timeout: 10000 }); await q.waitForTimeout(800);
    const det = q.locator('[data-testid=detail]');
    const text = (await det.isVisible().catch(() => false)) ? (await det.innerText()).replace(/\s+/g, ' ') : '';
    check(`③ three bars (${names.join(' · ')}) — the detail pane: their sum and each`, /bar 3|3개/.test(text) && names.every((n) => text.includes(n)), text.slice(0, 300));
    if (OUT) await shot(q, { path: `${OUT}/S4_7_3_three_bars.png` });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
