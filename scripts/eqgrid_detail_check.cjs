// rc5 #3 걸음 2 (S7_설비원인_걸음0 §1 — 현상 지도 B · 설비 × 모델 비교의 세 탭): for each of the two grid windows over the data set
// ① nothing pressed → '선택 항목' says how ② the first row, then (Ctrl) the first column → two lines with their highest cells
// ③ '결과' → rows × columns the grid's · the cells by state ④ a reload keeps them and the pane follows the window unclicked
// (S7-73 §2 ①) · page errors 0.
// Usage: node scripts/eqgrid_detail_check.cjs <base> [kinds=eqcompare,eqmapb]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], KINDS = (process.argv[3] || 'eqcompare,eqmapb').split(',');
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const ready = () => p.waitForSelector('main [data-testid=eqgrid][data-ready="1"]', { timeout: 120000 });
  const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(600); };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    for (const k of KINDS) {
      await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
      await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
      await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
      await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
      await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click();
      await ready(); await p.waitForTimeout(800);
      if (!(await p.locator('[role=tab][id=dtab-picked]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(600); }
      await tab('picked');
      const h0 = (await p.getByTestId('eqgrid-picked').innerText()).slice(0, 30);
      const g = p.locator('main [data-testid=eqgrid]').first(), [kx, ky] = (await g.getAttribute('data-k')).split('x').map(Number);
      const left = await p.locator('main [data-testid=eqgrid-rows]').first().boundingBox(), top = await p.locator('main [data-testid=eqgrid-cols]').first().boundingBox();
      await p.mouse.click(left.x + 20, left.y + ky * 0.5); await p.waitForTimeout(300);
      await p.keyboard.down(MOD); await p.mouse.click(top.x + kx * 0.5, top.y + top.height - 6); await p.keyboard.up(MOD); await p.waitForTimeout(800);
      const pk = p.getByTestId('eqgrid-picked'), n = await pk.getAttribute('data-n'), txt = (await pk.innerText()).replace(/\s+/g, ' ');
      check(`${k} ① says how ("${h0}") · ② a row then (Ctrl) a column → ${n} lines "${txt.slice(0, 90)}"`, /누르면/.test(h0) && n === '2', { h0, n, txt });
      await tab('result');
      const rr = p.getByTestId('eqgrid-result'), rows = await rr.getAttribute('data-rows'), cols = await rr.getAttribute('data-cols'), rtxt = (await rr.innerText()).replace(/\s+/g, ' ');
      const gr = await g.getAttribute('data-rows'), gc = await g.getAttribute('data-cols');
      check(`${k} ③ '결과': ${rows} × ${cols} = the grid's ${gr} × ${gc} · "${rtxt.slice(0, 100)}"`, rows === gr && cols === gc && /칸/.test(rtxt), { rows, cols, gr, gc, rtxt });
      await tab('picked');
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      await ready(); await p.waitForTimeout(800);
      const win = await p.locator(`section.core-win[data-kind=${k}]`).first().getAttribute('data-win');
      const partWin = await p.locator('[data-testid=detail-part-picked]').first().getAttribute('data-win').catch(() => null);
      const n2 = await p.getByTestId('eqgrid-picked').getAttribute('data-n').catch(() => null);
      check(`${k} ④ a reload keeps them (${n2}) · the pane follows it unclicked (${partWin} = ${win})`, n2 === '2' && partWin === win, { n2, partWin, win });
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 3 * KINDS.length && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
