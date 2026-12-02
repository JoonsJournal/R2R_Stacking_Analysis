// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 현상 지도의 세 탭): 현상 지도 over the data set ① nothing pressed → '선택 항목' says how
// ② the first cell pressed, then (Ctrl) the second row → '선택 항목' has the cell's numbers and two rows ③ '결과' → a line
// per phenomenon and the cells by state — its rows the grid's ④ a reload keeps what was pressed · page errors 0.
// Usage: node scripts/eqmap_detail_check.cjs <base>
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
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
    await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
    await p.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 120000 }); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(800);
    const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(600); };
    await tab('picked');
    const h0 = (await p.getByTestId('eqmap-picked').innerText()).slice(0, 30);
    check(`① nothing pressed → '선택 항목' says how ("${h0}")`, /누르면/.test(h0), { h0 });
    const g = p.locator('[data-testid=eqgrid]'), bb = await g.boundingBox(), [kx, ky] = (await g.getAttribute('data-k')).split('x').map(Number);
    const left = await p.locator('[data-testid=eqgrid-rows]').boundingBox();
    await p.mouse.click(bb.x + kx * 0.5, bb.y + ky * 0.5); await p.waitForTimeout(400);
    await p.keyboard.down(MOD); await p.mouse.click(left.x + 20, left.y + ky * 1.5); await p.keyboard.up(MOD); await p.waitForTimeout(800);
    const pk = p.getByTestId('eqmap-picked'), n = await pk.getAttribute('data-n'), cell = await pk.getAttribute('data-cell'), txt = (await pk.innerText()).replace(/\s+/g, ' ');
    check(`② a cell (${cell}) then Ctrl a row → ${n} rows · "${txt.slice(0, 110)}"`, n === '2' && !!cell && /누른 칸/.test(txt), { n, cell, txt });
    await tab('result');
    const rr = p.getByTestId('eqmap-result'), rows = await rr.getAttribute('data-rows'), gRows = await g.getAttribute('data-rows'), rtxt = (await rr.innerText()).replace(/\s+/g, ' ');
    check(`③ '결과': rows ${rows} = the grid's ${gRows} · "${rtxt.slice(0, 120)}"`, rows === gRows && /칸/.test(rtxt), { rows, gRows, rtxt });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 60000 }).catch(async (e) => {
      console.log('  (grid not ready:', JSON.stringify(await p.evaluate(() => ({ grid: [...document.querySelectorAll('[data-testid=eqgrid]')].map((g) => g.getAttribute('data-ready') + ':' + g.getAttribute('data-rows')),
        body: (document.querySelector('section.core-win[data-kind=eqmap] .core-win-body') || {}).innerText?.slice(0, 160), parts: [...document.querySelectorAll('[data-testid^=detail-part]')].map((x) => x.getAttribute('data-testid')) }))), ')'); throw e; });
    await p.waitForTimeout(800);
    // (S7-73 §2 ①: no window in use after a reload — the pane follows the one in sight; nothing clicked)
    await tab('picked');
    const mapWin = await p.locator('section.core-win[data-kind=eqmap]').first().getAttribute('data-win');
    const partWin = await p.locator('[data-testid=detail-part-picked]').first().getAttribute('data-win').catch(() => null);
    const n2 = await p.getByTestId('eqmap-picked').getAttribute('data-n'), c2 = await p.getByTestId('eqmap-picked').getAttribute('data-cell');
    check(`④ a reload keeps what was pressed (${n2} rows · ${c2}) · the pane follows the map unclicked (${partWin} = ${mapWin})`, n2 === '2' && c2 === cell && !!mapWin && partWin === mapWin, { n2, c2, partWin, mapWin });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
