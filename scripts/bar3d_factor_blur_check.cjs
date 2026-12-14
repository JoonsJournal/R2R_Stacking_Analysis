// 12/14 S8-4a (현장 rc7 · 급함): 3D 보기의 편차 배율(factor)이 칸을 떠나면 들어가야 함 — 층 높이 배율(z)과 같게. The detail pane's
// option tab (the focused 3D window): a number typed, then the field left by a press — on the 3D canvas · on an empty spot of the
// window · on the explorer — and the badge ('편차 확대 ×n · Z ×m') read: the number drawn. Both fields · 자동 off (and factor with
// 자동 on: typing a number turns 자동 off, as rc8's Bar screen did). page errors 0.
// Usage: node scripts/bar3d_factor_blur_check.cjs <base>
const { chromium } = require('playwright');
const { rollToBars, openDetail } = require('./lib/pickBars.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
    const body = p.getByTestId('bar3d-body').first(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const W = '.core-win:has([data-testid=bar3d-body])';
    await openDetail(p); await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(400);
    const opt = (k) => p.locator(`[data-testid=detail-options] input[data-opt="${k}"]`).first();
    const badge = async () => (await body.locator('.badge', { hasText: /편차 확대/ }).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const leaveBy = {
      canvas: async () => { const c = body.locator('canvas').first(); const bb = await c.boundingBox(); await p.mouse.click(bb.x + bb.width * 0.8, bb.y + bb.height * 0.2); },
      empty: async () => { const bb = await p.locator(`${W}`).first().boundingBox(); await p.mouse.click(bb.x + bb.width - 40, bb.y + bb.height - 60); },
      explorer: async () => { await p.getByTestId('explorer-filter').click(); },
    };
    let n = 0;
    for (const auto of [false, true]) for (const [k, base] of [['factor', 37], ['z', 1.3]]) {
      if (k === 'z' && auto) continue; // (z has no 자동)
      for (const [how, leave] of Object.entries(leaveBy)) {
        const a = opt('auto'); if ((await a.isChecked()) !== auto) { await a.click(); await p.waitForTimeout(400); }
        const v = k === 'factor' ? base + n : Math.round((base + n * 0.1) * 10) / 10; n++;
        const f = opt(k); await f.click(); await f.fill(String(v)); await p.waitForTimeout(150);
        await leave(); await p.waitForTimeout(900);
        const bd = await badge(), want = k === 'factor' ? `×${v}` : `Z ×${v}`, autoNow = await opt('auto').isChecked();
        check(`${k} ${v} · 자동 ${auto ? '켬' : '끔'} · 떠남 = ${how} → badge "${bd}"${k === 'factor' ? ` · 자동 ${autoNow ? '켬' : '끔'}` : ''}`, bd.includes(want) && (k !== 'factor' || !autoNow), { bd, want, autoNow });
        await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(200); await p.locator('[role=tab][data-tab=option]').click().catch(() => {}); await p.waitForTimeout(250);
      }
    }
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 9 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
