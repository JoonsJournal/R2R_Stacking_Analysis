// Stage 4 차례 4 걸음 6 (ARCH_05 6.9 ④ · ARCH_02 6.7 · review S4-37): the FP 연속 차트 window's channels in the 2판 frame.
//   two tabs of one browser — an old-frame tab (its roll screen) and a 2판 tab: what is chosen or pointed at in the 2판
//   window reaches nothing of the old frame (no message on the old link's channel · its pointer and selection as they
//   were), and a choice in the old tab does not move the 2판 window;
//   a choice in the window → the frame's current one (one click rule) · the group's other window shows the point;
//   a right click on the chart → the frame's quick menu for that bar (not the old menu);
//   the animation's buttons are off with their reason (U-46 — no button that does nothing);
//   [Bar 보기에서 열기] → the old frame's bar screen (the bridge — the data set with it).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_channels_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const DS = '5888e29e79', EQ = 'EQ097', P = 'CM27', ROLLS = 'R09701000@20261109T0747,R09701001@20261110T1224';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    // ── the old-frame tab (its roll screen with the FP 연속 차트) ──
    const old = await ctx.newPage();
    old.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    await old.addInitScript(() => { try { sessionStorage.setItem('r2r.vs.roll.side.stack', JSON.stringify(['fprun'])); } catch { /* */ } });
    await old.goto(`${BASE}/roll/${EQ}?product=${P}&dataset=${DS}&rolls=${encodeURIComponent(ROLLS)}&shell=old`, { waitUntil: 'networkidle' });
    await old.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 });
    await old.waitForTimeout(1500);
    const oldState = () => old.evaluate(() => {
      const p = document.querySelector('[data-testid=pointer-probe]');
      return { ptr: p ? `${p.dataset.uid}|${p.dataset.layer}` : null, sel: sessionStorage.getItem('r2r.sel'), heard: window.__heard ?? 0 };
    });
    await old.evaluate(() => { window.__heard = 0; const ch = new BroadcastChannel('r2r-link'); ch.onmessage = () => { window.__heard++; }; });
    const before = await oldState();
    // ── the 2판 tab: two windows of the kind on two rolls ──
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(`v07: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    await p.locator('[data-testid=fprun-body] [data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
    await p.locator('section.core-win .core-win-name').first().click({ button: 'right' }); await p.waitForTimeout(150); await p.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click(); await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(300); // (rc5 #1: a second window of the kind = 새 창으로 복제, beside it)
    await p.locator('[data-testid=fprun-body]').nth(1).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
    await p.waitForTimeout(2000);
    const w = (i) => p.locator('[data-testid=fprun-body]').nth(i);
    const wf = (i) => p.locator('.core-win', { has: p.locator('[data-testid=fprun-body]') }).nth(i); // (step 11: the window's frame — its tool row · notes)
    const plot = await w(0).locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    // point at · choose in the 2판 window
    for (let i = 0; i < 12; i++) { await p.mouse.move(plot.x + plot.width * (0.2 + 0.03 * i), plot.y + plot.height * 0.5); await p.waitForTimeout(30); }
    await p.mouse.click(plot.x + plot.width * 0.35, plot.y + plot.height * 0.5); await p.waitForTimeout(800);
    const chip0 = await wf(0).locator('[data-note=point]').textContent().catch(() => null);
    const chip1 = await wf(1).locator('[data-note=point]').textContent().catch(() => null);
    check('a choice in the window: the group\'s other window shows the same point', chip0 && chip0 === chip1, { chip0, chip1 });
    const curRow = await p.evaluate(() => document.querySelector('.core-row.cur')?.getAttribute('data-key') ?? null);
    check('the chosen bar is the frame\'s current one (the one click rule — the explorer follows)', curRow && curRow.includes('/bar:'), curRow);
    await old.waitForTimeout(500);
    const after = await oldState();
    check('the old-frame tab heard nothing of it (its link channel · pointer · selection as they were)', after.heard === 0 && after.ptr === before.ptr && after.sel === before.sel, { before, after });
    // a choice in the old tab does not move the 2판 window
    await old.bringToFront();
    await old.locator('[data-testid=fprun-chart]').first().scrollIntoViewIfNeeded(); await old.waitForTimeout(300);
    const ob = await old.locator('[data-testid=fprun-chart]').first().boundingBox();
    await old.mouse.click(ob.x + ob.width * 0.6, ob.y + ob.height * 0.5); await old.waitForTimeout(800);
    await p.bringToFront(); await p.waitForTimeout(300);
    const chip0b = await wf(0).locator('[data-note=point]').textContent().catch(() => null);
    const oldChip = await old.locator('[data-testid=fprun-point]').first().textContent().catch(() => null);
    check('a choice in the old tab (its own point) does not move the 2판 window', oldChip && oldChip !== chip0 && chip0b === chip0, { oldChip, chip0, chip0b });
    // a right click on the chart: the frame's quick menu for that bar
    await p.mouse.click(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    const qm = await p.locator('[data-testid=quick-menu]').count(), oldMenu = await p.locator('[data-testid=ctx-menu]').count();
    const head = await p.locator('[data-testid=quick-menu] .core-menu-head').textContent().catch(() => '');
    check(`a right click on the chart: the frame's quick menu ("${head}"), not the old one`, qm === 1 && oldMenu === 0 && /Bar\s?\d/.test(head), { qm, oldMenu, head });
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    // the animation: off with its reason — an open command on the kind's ribbon tab now (step 11 · UI_05 3장 · U-46)
    await wf(0).locator('.core-win-head').click({ position: { x: 30, y: 8 } }); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="win.fprun"]'); await p.waitForTimeout(200);
    const anim = p.locator('[data-cmd="fprun.anim"]').first();
    check('the animation\'s button is off with its reason (U-46 — the kind\'s ribbon tab)', (await anim.getAttribute('aria-disabled')) === 'true' && ((await anim.getAttribute('data-tip-off')) ?? '').includes('옛 틀의 롤 화면'), await anim.getAttribute('data-tip-off'));
    // [Bar 보기에서 열기] (the quick menu on the bar) → the old frame's bar screen
    await p.mouse.click(plot.x + plot.width * 0.35, plot.y + plot.height * 0.5, { button: 'right' }); await p.waitForTimeout(500);
    await Promise.all([p.waitForURL(/\/bar\/u\//, { timeout: 15000 }), p.locator('[data-testid=quick-menu] [role=menuitem]', { hasText: 'Bar 보기에서 열기' }).first().click()]);
    const u = new URL(p.url());
    check('[Bar 보기에서 열기] → the old frame\'s bar screen with the data set (the bridge)', u.pathname.startsWith('/bar/u/') && u.searchParams.get('dataset') === DS, u.pathname + u.search);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
