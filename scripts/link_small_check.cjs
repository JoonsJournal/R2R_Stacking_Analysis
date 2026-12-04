// 잇기 대조표 '작은 빠짐' (U-181 §2-2 · 검토 S7-93b §2-3 ②): ① 설비 × 모델 비교의 칸을 누르면 지금 묶음 = 그 설비의 그 모델
// (탐색기의 lead 표식이 모델 줄) ② 설비 순위에서 [B 이하]로 바꾼 뒤 설비 요약을 열면 그 값이 따라감(carry 'cut') · 페이지 오류 0.
// Usage: node scripts/link_small_check.cjs <base>   (scratch — the big copy)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(300);
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: [MOD] }); await p.waitForTimeout(300);
    // ① 설비 × 모델 비교 — a cell pressed → the lead is that equipment's model
    await p.locator('.core-ribbon [data-cmd="open.eqcompare"]').first().click();
    const grid = p.getByTestId('eqgrid-body').first(); await grid.waitFor({ timeout: 120000 }); await p.waitForTimeout(4000);
    const cv = grid.locator('canvas').last(), bb = await cv.boundingBox();
    let led = [];
    for (const [fx, fy] of [[0.35, 0.3], [0.5, 0.3], [0.35, 0.5], [0.6, 0.4]]) { // (a cell with a value — the grid may have empty cells)
      await p.mouse.click(bb.x + bb.width * fx, bb.y + bb.height * fy); await p.waitForTimeout(800);
      { const e2 = p.locator('[role=tree] [role=treeitem][aria-level="2"][data-lead]').first(); // (unfold the led equipment — its model rows drawn)
        if ((await e2.count()) && (await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(600); } }
      led = await p.locator('[role=tree] [role=treeitem][data-lead]').evaluateAll((l) => l.map((e) => `${e.getAttribute('aria-level')}:${(e.textContent ?? '').trim().slice(0, 18)}`));
      if (led.some((x) => x.startsWith('3:'))) break;
    }
    check(`① a cell → '지금 묶음' ${JSON.stringify(led)} — a model row (level 3)`, led.some((x) => x.startsWith('3:')), { led });
    // ② 설비 순위 [B 이하] → 설비 요약 opened from it takes 'cut' = B
    await W.closeAll(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqrank"]').first().click(); await p.waitForTimeout(3000);
    await p.locator('[data-cmd="opt.eqrank.cut"]').first().click(); await p.waitForTimeout(250); await p.locator('[data-cmd="opt.eqrank.cut.B"]').last().click(); await p.waitForTimeout(600);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click(); await p.waitForTimeout(3000);
    await p.locator('.core-win').last().locator('.core-win-head').click(); await p.waitForTimeout(300);
    const cut = await p.locator('.core-win').last().locator('[data-cmd="opt.eqsummary.cut"]').first().innerText().catch(() => '');
    check(`② 설비 요약 opened from 설비 순위 [B]: its cut "${cut.trim()}"`, /B/.test(cut), { cut });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
