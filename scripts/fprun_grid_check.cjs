// U-141 ② (review S6-12a): the FP run chart's value-axis grid — a 2판 window: on · 자동 at first (every row 4 ~ 6 lines) ·
// 같은 눈금 → every row the same step · 간격 5 → 5 µm · a zoom changes the 자동 step · kept after a reload · the old frame: no grid
// at first. Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/fprun_grid_check.cjs <base url>
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const W = '.core-win:has([data-testid=fprun-body])';
    const grids = () => fp.locator('[data-testid=fprun-chart] canvas[data-grid-n]').evaluateAll((l) => l.slice(0, 4).map((c) => ({ n: Number(c.dataset.gridN), step: Number(c.dataset.gridStep) })));
    const opts = async () => { await row(4, 0).dblclick(); await p.waitForTimeout(500); await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(200); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(300); };
    const g0 = await grids();
    check(`a 2판 window: the grid on · 자동 (${g0.map((g) => `${g.n}×${g.step}`).join(' · ')})`, g0.length >= 2 && g0.every((g) => g.n >= 3 && g.n <= 7 && g.step > 0), g0);
    await opts(); const c = p.locator('[data-testid=detail-options] input[data-opt="common"]').first(); if (!(await c.isChecked())) await c.click(); await p.waitForTimeout(1200);
    const g1 = await grids();
    check(`같은 눈금 → every row the same step (${g1.map((g) => g.step).join(' · ')})`, g1.every((g) => g.step === g1[0].step), g1);
    const bb = await fp.locator('[data-testid=fprun-chart]').nth(0).boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.4); await p.keyboard.down('Shift'); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(150); } await p.keyboard.up('Shift'); await p.waitForTimeout(1000);
    const g2 = await grids();
    check(`a zoom → the 자동 step follows (${g1[0].step} → ${g2[0].step}) · still the same in every row`, g2[0].step < g1[0].step && g2.every((g) => g.step === g2[0].step), { g1, g2 });
    await opts(); const st = p.locator('[data-testid=detail-options] input[data-opt="gridStep"]').first(); await st.fill('5'); await st.press('Enter'); await p.waitForTimeout(1000);
    const g3 = await grids();
    check(`간격 5 → every row 5 µm (${g3.map((g) => g.step).join(' · ')})`, g3.every((g) => g.step === 5), g3);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await fp.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(2500);
    const g4 = await grids();
    check(`kept by the frame — after a reload: ${g4.map((g) => g.step).join(' · ')} µm`, g4.length > 0 && g4.every((g) => g.step === 5), g4);
    if (process.env.SHOT) { await p.mouse.move(5, 5); await shot(p, { path: process.env.SHOT }); }
    { const st2 = async () => { await opts(); const s2 = p.locator('[data-testid=detail-options] input[data-opt="gridStep"]').first(); await s2.fill('0'); await s2.press('Enter'); const c2 = p.locator('[data-testid=detail-options] input[data-opt="common"]').first(); if (await c2.isChecked()) await c2.click(); await p.waitForTimeout(500); }; await st2().catch(() => {}); }
    { // review S6-14 §2 ①: the grid's lines stronger on the dark paper (0.8) than on the light (0.5)
      const al = async (scheme) => { const d = await (await b.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: scheme })).newPage(); await d.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await d.waitForTimeout(800);
        if (await d.locator('[data-testid=start]').count()) await d.click('[data-testid=start] [data-cmd="dialog.close"]');
        if ((await d.evaluate(() => document.documentElement.dataset.theme)) !== scheme) await d.click('[data-cmd="theme"]');
        const rr = (l, n) => d.locator(`[role=treeitem][aria-level="${l}"]`).nth(n); await rr(2, 0).locator('.core-fold').click(); await d.waitForTimeout(500); await rr(3, 0).locator('.core-fold').click(); await d.waitForTimeout(500); await rr(4, 0).click(); await d.waitForTimeout(300);
        await d.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await d.click('.core-ribbon [data-cmd="open.fprun"]');
        await d.getByTestId('fprun-body').first().locator('[data-testid=fprun-chart] canvas[data-grid-alpha]').first().waitFor({ timeout: 60000 }).catch(() => {});
        const v = await d.locator('[data-testid=fprun-chart] canvas[data-grid-alpha]').first().getAttribute('data-grid-alpha').catch(() => null); await d.close(); return v; };
      const dk = await al('dark'), lt = await al('light');
      check(`the grid's lines: dark ${dk} · light ${lt}`, dk === '0.8' && lt === '0.5', { dk, lt });
    }
    // the old frame: no grid at first
    const q = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
    await q.goto(`${BASE}/roll/EQ001?product=CM03&shell=new`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1500);
    const tab = q.locator('[data-testid=tab-fprun], [data-tab=fprun], button:has-text("FP 연속")').first(); if (await tab.count()) { await tab.click(); await q.waitForTimeout(3000); }
    await q.locator('[data-testid=fprun-chart] canvas[data-drawn]').first().waitFor({ timeout: 60000 }).catch(() => {});
    const old = await q.locator('[data-testid=fprun-chart] canvas[data-grid-n]').evaluateAll((l) => l.slice(0, 4).map((c) => Number(c.dataset.gridN))); // (the rows' value canvases)
    check(`the old frame: no grid at first (${old.join(' · ')} lines)`, old.length > 0 && old.every((n) => n === 0), old);
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
