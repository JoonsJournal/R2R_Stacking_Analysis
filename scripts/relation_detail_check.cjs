// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 관계 보기의 세 탭): 관계 보기 over the data set ① nothing pressed → '선택 항목' says how
// ② a row pressed → its three views in words (전체 · 칸 안 · 층 수) — the same parameter · the body marks it ③ '결과' → the
// parameters by the whole view's state, adding up to the rows that are not the margin's own parts · '함께 나온다 ≠ 때문이다'
// ④ a reload keeps the row pressed · page errors 0.
// Usage: node scripts/relation_detail_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
    await p.locator('.core-ribbon [data-cmd="open.relation"]').first().click();
    await p.getByTestId('relation-row').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(600); };
    await tab('picked');
    const h0 = (await p.getByTestId('relation-picked').innerText()).slice(0, 30);
    check(`① nothing pressed → '선택 항목' says how ("${h0}")`, /줄을 누르면/.test(h0), { h0 });
    const row = p.getByTestId('relation-row').nth(1), x = await row.getAttribute('data-x');
    await row.click(); await p.waitForTimeout(1000);
    const got = await p.getByTestId('relation-picked').getAttribute('data-x'), txt = (await p.getByTestId('relation-picked').innerText()).replace(/\s+/g, ' ');
    const marked = await p.locator(`[data-testid=relation-row][data-x="${x}"][data-picked="1"]`).count();
    check(`② row ${x} pressed → "${txt.slice(0, 110)}" · the body marks it (${marked})`, got === x && /ρ|판단/.test(txt) && marked === 1, { got, txt, marked });
    await tab('result');
    const n = Number(await p.getByTestId('relation-result').getAttribute('data-n')), rtxt = (await p.getByTestId('relation-result').innerText()).replace(/\s+/g, ' ');
    const sum = [...rtxt.matchAll(/(상관 있음\(강\)|상관 있음\(약\)|상관 없음|판단 불가) (\d+)/g)].reduce((a, m) => a + Number(m[2]), 0);
    check(`③ '결과': states add up (${sum} = ${n}) · "${rtxt.slice(0, 120)}"`, sum === n && n > 0 && /때문/.test(rtxt), { sum, n, rtxt });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.getByTestId('relation-row').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(800);
    const kept = await p.locator(`[data-testid=relation-row][data-x="${x}"][data-picked="1"]`).count();
    check(`④ a reload keeps the row pressed (${kept})`, kept === 1, { kept });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
