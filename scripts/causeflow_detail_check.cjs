// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 원인 흐름의 세 탭): the data set whole · 원인 분석 › 원인 흐름 ① '선택 항목' says there is
// nothing to press ② '결과' — rolls read · the third column in the body's own words ③ the largest flows (arrows) or the short
// words ④ a reload — the pane follows the window unclicked · page errors 0.
// Usage: node scripts/causeflow_detail_check.cjs <base>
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
  const res1 = async () => { await p.getByTestId('causeflow-result').waitFor({ timeout: 60000 }); return { links: await p.getByTestId('causeflow-result').getAttribute('data-links'), txt: (await p.getByTestId('causeflow-result').innerText()).replace(/\s+/g, ' ') }; };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(300); // (the data set whole)
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]');
    await p.locator('.core-ribbon [data-cmd="open.causeflow"]').first().click();
    await p.waitForSelector('[data-testid=causeflow-body][data-total]', { timeout: 120000 }); await p.waitForTimeout(1200);
    if (!(await p.locator('[role=tab][id=dtab-picked]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(600); }
    await tab('picked');
    const h0 = await p.getByTestId('causeflow-picked').innerText();
    check(`① '선택 항목' says there is nothing to press ("${h0}")`, /누를 것이 없음/.test(h0), { h0 });
    await tab('result');
    const a = await res1();
    const third = (await p.getByTestId('causeflow-third').innerText()).trim();
    console.log('  (body done', await p.getByTestId('causeflow-body').getAttribute('data-done'), '/', await p.getByTestId('causeflow-body').getAttribute('data-total'), ')');
    check(`② '결과' — the third column as the body says ("${third.slice(0, 40)}") · "${a.txt.slice(0, 120)}"`, /읽은 롤/.test(a.txt) && a.txt.includes(third.slice(0, 20)), { a, third });
    check(`③ the largest flows (${a.links} links) — '큰 흐름' with arrows, or the short words`, /큰 흐름/.test(a.txt) && (a.links === '0' || /→/.test(a.txt)), a);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.waitForSelector('[data-testid=causeflow-body][data-total]', { timeout: 120000 }); await p.waitForTimeout(1200);
    const win = await p.locator('section.core-win[data-kind=causeflow]').first().getAttribute('data-win');
    const partWin = await p.locator('[data-testid^=detail-part-]').first().getAttribute('data-win').catch(() => null);
    check(`④ a reload — the pane follows the window unclicked (${partWin} = ${win})`, !!win && partWin === win, { partWin, win });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
