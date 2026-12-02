// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 손실 Pareto의 세 탭): 손실 Pareto over the data set ① nothing pressed → '선택 항목' says how
// ② a row pressed → its grounds (판정 · 설비 효과 · 기준 아래 bar · 자료 …) — the same equipment · the body marks it ③ '결과'
// → a line per class whose counts add up to the rows · the conditions ④ a reload keeps the row pressed · page errors 0.
// Usage: node scripts/eqpareto_detail_check.cjs <base>   (a data set where equipment are judged — the big one)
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
    await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400); // (the data set whole)
    await p.locator('.core-ribbon [data-cmd="open.eqpareto"]').first().click();
    await p.getByTestId('eqpareto-bar').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(600); };
    await tab('picked');
    const h0 = (await p.getByTestId('eqpareto-picked').innerText()).slice(0, 30);
    check(`① nothing pressed → '선택 항목' says how ("${h0}")`, /막대를 누르면/.test(h0), { h0 });
    const row = p.getByTestId('eqpareto-bar').nth(1);
    const eq = await row.getAttribute('data-factor');
    await row.dispatchEvent('click'); await p.waitForTimeout(800);
    const got = await p.getByTestId('eqpareto-picked').getAttribute('data-factor'), txt = (await p.getByTestId('eqpareto-picked').innerText()).replace(/\s+/g, ' ');
    const marked = await p.locator(`[data-testid=eqpareto-bar][data-factor="${eq}"][data-picked="1"]`).count();
    check(`② row ${eq} pressed → its grounds ("${txt.slice(0, 90)}") · the body marks it (${marked})`, got === eq && /요인/.test(txt) && /80 % 안/.test(txt) && marked >= 1, { got, txt, marked });
    await tab('result');
    const few = await p.getByTestId('eqpareto-result').getAttribute('data-few'), bf = await p.getByTestId('eqpareto-body').getAttribute('data-few'), rtxt = (await p.getByTestId('eqpareto-result').innerText()).replace(/\s+/g, ' ');
    check(`③ '결과': the vital few ${few} = the body's ${bf} · "${rtxt.slice(0, 100)}"`, few === bf && /80 % 까지/.test(rtxt), { few, bf, rtxt });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.getByTestId('eqpareto-bar').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(800);
    const kept = await p.locator(`[data-testid=eqpareto-bar][data-factor="${eq}"][data-picked="1"]`).count();
    check(`④ a reload keeps the row pressed (${kept})`, kept >= 1, { kept });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
