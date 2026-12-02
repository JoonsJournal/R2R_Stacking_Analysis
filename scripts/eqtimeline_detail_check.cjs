// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 타임라인의 세 탭): two equipment picked · 설비 타임라인 ① nothing pressed → '선택 항목' says
// how ② a roll pressed, then (Ctrl) another → two lines, each with the tree's bars ('bar n') ③ '결과' → 설비 기록 · 바뀐 점 ·
// 현상 표지 lines ④ a reload keeps the two rolls (the body's count · the pane) — the pane follows the window unclicked · page errors 0.
// Usage: node scripts/eqtimeline_detail_check.cjs <base>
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
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: [MOD] }); await p.waitForTimeout(300);
    await p.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
    await p.getByTestId('tl-roll').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(1200);
    if (!(await p.locator('[role=tab][id=dtab-picked]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(600); }
    await tab('picked');
    const h0 = (await p.getByTestId('eqtimeline-picked').innerText()).slice(0, 30);
    check(`① nothing pressed → '선택 항목' says how ("${h0}")`, /누르면/.test(h0), { h0 });
    const r = p.getByTestId('tl-roll');
    await r.nth(0).dispatchEvent('click'); await p.waitForTimeout(400);
    await r.nth(1).dispatchEvent('click', { ctrlKey: true }); await p.waitForTimeout(1000);
    const pk = p.getByTestId('eqtimeline-picked'), n = await pk.getAttribute('data-n'), txt = (await pk.innerText()).replace(/\s+/g, ' ');
    check(`② a roll then (Ctrl) another → ${n} lines "${txt.slice(0, 120)}"`, n === '2' && (txt.match(/bar \d+/g) ?? []).length === 2, { n, txt });
    await tab('result');
    const rtxt = (await p.getByTestId('eqtimeline-result').innerText()).replace(/\s+/g, ' ');
    check(`③ '결과' — "${rtxt.slice(0, 120)}"`, /설비 기록/.test(rtxt) && /바뀐 점/.test(rtxt) && /현상 표지/.test(rtxt), { rtxt });
    await tab('picked');
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.getByTestId('tl-roll').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(1200);
    const win = await p.locator('section.core-win[data-kind=eqtimeline]').first().getAttribute('data-win');
    const partWin = await p.locator('[data-testid=detail-part-picked]').first().getAttribute('data-win').catch(() => null);
    const n2 = await p.getByTestId('eqtimeline-picked').getAttribute('data-n').catch(() => null), body = await p.getByTestId('eqtimeline-body').getAttribute('data-picked');
    check(`④ a reload keeps the two rolls (pane ${n2} · body ${body}) · the pane follows unclicked (${partWin} = ${win})`, n2 === '2' && body === '2' && partWin === win, { n2, body, partWin, win });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((x) => x.ok) && !errors.length ? 0 : 1);
})();
