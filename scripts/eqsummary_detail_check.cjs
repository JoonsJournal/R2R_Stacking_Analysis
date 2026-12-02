// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 설비 요약의 세 탭): two equipment picked · 설비 요약 ① '선택 항목' says there is nothing to
// press ② '결과' → rc8's conclusion for the equipment in view (the body's) ③ the next page (넘겨 보기) → '결과' follows it
// ④ a reload — the pane follows the window unclicked · page errors 0.
// Usage: node scripts/eqsummary_detail_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(800); };
  const res1 = async () => { await p.getByTestId('eqsummary-result').waitFor({ timeout: 60000 }); return { eq: await p.getByTestId('eqsummary-result').getAttribute('data-eq'), body: await p.getByTestId('eqsummary-body').getAttribute('data-eq'), txt: (await p.getByTestId('eqsummary-result').innerText()).replace(/\s+/g, ' ') }; };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: [MOD] }); await p.waitForTimeout(300);
    await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
    await p.getByTestId('eqsummary-body').waitFor({ timeout: 60000 }); await p.waitForTimeout(1200);
    if (!(await p.locator('[role=tab][id=dtab-picked]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(600); }
    await tab('picked');
    const h0 = await p.getByTestId('eqsummary-picked').innerText();
    check(`① '선택 항목' says there is nothing to press ("${h0}")`, /누를 것이 없음/.test(h0), { h0 });
    await tab('result');
    const a = await res1();
    check(`② '결과' for ${a.eq} (= the body's ${a.body}) · "${a.txt.slice(0, 100)}"`, a.eq === a.body && /결론/.test(a.txt), a);
    await p.locator('section.core-win[data-kind=eqsummary] .core-win-head').first().click(); await p.keyboard.press('PageDown'); await p.waitForTimeout(1500);
    const b2 = await res1();
    check(`③ the next page → '결과' follows (${a.eq} → ${b2.eq} = body ${b2.body})`, b2.eq === b2.body && b2.eq !== a.eq, b2);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.getByTestId('eqsummary-body').waitFor({ timeout: 60000 }); await p.waitForTimeout(1200);
    const win = await p.locator('section.core-win[data-kind=eqsummary]').first().getAttribute('data-win');
    const partWin = await p.locator('[data-testid^=detail-part-]').first().getAttribute('data-win').catch(() => null);
    check(`④ a reload — the pane follows the window unclicked (${partWin} = ${win})`, !!win && partWin === win, { partWin, win });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
