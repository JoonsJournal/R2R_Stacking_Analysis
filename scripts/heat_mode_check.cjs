// 검토 S7-57b §1-2 (FEEDBACK_1201_롤 L9 · L10): 층 히트맵 — ① '모드'(Ty) picked in the detail pane while 색 is '지금' → 색 becomes '모드'
// and the picture changes (the panel's pixels) · ② no 재생 속도 among the options · no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/heat_mode_check.cjs <base> [img dir]
const crypto = require('crypto');
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await lv(4).nth(0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollheat"]').click();
    const body = p.getByTestId('heat-body').first(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(6000);
    const panel = body.getByTestId('lh-panel').first(), pix = async () => crypto.createHash('md5').update(await panel.screenshot()).digest('hex').slice(0, 8);
    const c0 = await body.getAttribute('data-colour'), h0 = await pix();
    await p.keyboard.press('Control+.'); await p.waitForTimeout(400); if (!(await p.getByTestId('detail').count())) { await p.keyboard.press('Control+.'); await p.waitForTimeout(400); }
    await p.locator('[role=tab][id=dtab-option]').first().click(); await p.waitForTimeout(400);
    const speed = await p.locator('[data-testid=detail-options] [data-opt^="speed."]').count();
    await p.locator('[data-testid=detail-options] [data-opt="sub.Ty"]').first().click(); await p.waitForTimeout(6000);
    const c1 = await body.getAttribute('data-colour'), s1 = await body.getAttribute('data-sub'), h1 = await pix();
    if (OUT) await shot(p, { path: `${OUT}/S7_57b_heat_mode_d1920.png` });
    check(`① 모드 → Ty: 색 ${c0} → ${c1} · sub ${s1} · the picture ${h0} → ${h1}`, c0 === 'now' && c1 === 'mode' && s1 === 'Ty' && h1 !== h0, { c0, c1, s1, h0, h1 });
    check(`② no 재생 속도 in the options (${speed})`, speed === 0, { speed });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
