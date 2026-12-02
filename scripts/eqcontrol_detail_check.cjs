// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 관리도의 세 탭): an equipment of eight rolls or more · 관리도 ① nothing pressed → '선택 항목'
// says how · ② a point pressed (Ctrl + another) → its rows (roll · model · time · value) · the body marks them ③ '결과' →
// the rolls outside the limits (the head line's count) · the change point line · ④ a reload keeps the points pressed (the
// window's view) · page errors 0.
// Usage: node scripts/eqcontrol_detail_check.cjs <base>   (a data set with an equipment of 8 rolls or more — the big one)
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
    // (the first equipment with 8 rolls or more — the tree's count)
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    let at = -1;
    for (let i = 0; i < Math.min(40, await rows.count()); i++) { const n = Number(((await rows.nth(i).innerText()) ?? '').match(/롤\s*(\d+)/)?.[1] ?? 0); if (n >= 8) { at = i; break; } }
    await rows.nth(Math.max(0, at)).click(); await p.waitForTimeout(300);
    await p.locator('.core-ribbon [data-cmd="open.eqcontrol"]').first().click();
    await p.getByTestId('eqcontrol-pt').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(1000);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(600); };
    await tab('picked');
    const n0 = await p.getByTestId('eqcontrol-picked').getAttribute('data-n'), hint = (await p.getByTestId('eqcontrol-picked').innerText()).slice(0, 40);
    check(`① nothing pressed → '선택 항목' says how ("${hint}")`, n0 === '0' && /점을 누르면/.test(hint), { n0, hint });
    const pts = p.getByTestId('eqcontrol-pt');
    await pts.nth(2).dispatchEvent('click'); await p.waitForTimeout(300);
    await pts.nth(5).dispatchEvent('click', { ctrlKey: true }); await p.waitForTimeout(600);
    const n1 = await p.getByTestId('eqcontrol-picked').getAttribute('data-n'), marked = await p.locator('[data-testid=eqcontrol-pt][data-picked="1"]').count();
    check(`② two points pressed → ${n1} rows · the body marks ${marked}`, n1 === '2' && marked === 2, { n1, marked });
    await tab('result');
    const outR = Number(await p.getByTestId('eqcontrol-result').getAttribute('data-out')), outB = Number(await p.getByTestId('eqcontrol-body').getAttribute('data-out'));
    const txt = (await p.getByTestId('eqcontrol-result').innerText()).replace(/\s+/g, ' ');
    check(`③ '결과': the rolls outside ${outR} (= the body's ${outB}) · "${txt.slice(0, 80)}"`, outR === outB && /한계 밖 롤/.test(txt) && /(바뀐|바뀜|없음)/.test(txt), { outR, outB, txt });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.getByTestId('eqcontrol-pt').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(800);
    const marked2 = await p.locator('[data-testid=eqcontrol-pt][data-picked="1"]').count();
    check(`④ a reload keeps the points pressed (${marked2})`, marked2 === 2, { marked2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
