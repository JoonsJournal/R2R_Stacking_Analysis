// rc5 #1 창과 탭 (S9a §6-4 — board_width_check 를 갈음 · 검토 S7-63 §4): 홈 › 창 배열 ① four tabs → 좌우: four drawn
// side by side (one row) · 바둑판: 2 × 2 · 상하: one column ② the cut between two cells dragged → the left one wider · a
// double click → even again ③ the detail pane opened → the cells fit the main area again (none past its edge) ④ a new
// analysis opened while arranged takes a cell ⑤ 모두 탭으로 → tabs, one drawn · [되돌리기] → arranged again ⑥ at 1366 ×
// 768 the cells are not under the kinds' smallest bodies — the rest stay tabs, said ⑦ a reload keeps the arrangement and the
// cut · page errors 0.
// Usage: node scripts/arrange_check.cjs http://127.0.0.1:8071 [outDir]   (scratch — never the user's data set)
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071', OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const boxes = () => p.evaluate(() => { const m = document.querySelector('main.core-main').getBoundingClientRect();
    return { main: { x: m.x, y: m.y, w: m.width, h: m.height }, arr: document.querySelector('main.core-main').getAttribute('data-arr'),
      cells: [...document.querySelectorAll('main.core-main > section.core-win')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.getAttribute('data-win'), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }) }; });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    if ((await row(2, 0).getAttribute('aria-expanded')) !== 'true') { await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
    if ((await row(3, 0).getAttribute('aria-expanded')) !== 'true') { await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    const open = async (k) => { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(700); };
    // (rollcmp's smallest body is 420 wide since 12/3 (68a1afda) — 좌우 four of 1660 is ≈ 407: roomFor holds three, as it should;
    //  the four here are kinds with no wide smallest body, so the counts below are the arrangement's own)
    for (const k of ['rollsum', 'rollstats', 'rolltrend', 'rollchain']) await open(k);
    await W.arrange(p, 'side'); await p.waitForTimeout(800);
    const s1 = await boxes();
    const oneRow = new Set(s1.cells.map((c) => c.y)).size === 1;
    await W.arrange(p, 'tile'); await p.waitForTimeout(800);
    const t1 = await boxes();
    const grid = new Set(t1.cells.map((c) => c.y)).size === 2 && new Set(t1.cells.map((c) => c.x)).size === 2;
    await W.arrange(p, 'stack'); await p.waitForTimeout(800);
    const k1 = await boxes();
    const oneCol = new Set(k1.cells.map((c) => c.x)).size === 1;
    check(`① 좌우 ${s1.cells.length} in one row (${oneRow}) · 바둑판 2 × 2 (${grid}) · 상하 one column of three — S7-71 §2 b (${k1.cells.length} · ${oneCol})`, s1.arr === 'side' && s1.cells.length === 4 && oneRow && t1.arr === 'tile' && grid && k1.arr === 'stack' && k1.cells.length === 3 && oneCol, { s1, t1, k1 });
    if (OUT) { await W.arrange(p, 'tile'); await p.waitForTimeout(3000); await shot(p, { path: `${OUT}/S9a_arrange_tile_d1920.png` }); }
    // ② the cut
    await W.arrange(p, 'side'); await p.waitForTimeout(600);
    const cut = p.getByTestId('arr-cut-x').first(), cb = await cut.boundingBox(), c0 = (await boxes()).cells;
    await p.mouse.move(cb.x + cb.width / 2, cb.y + 200); await p.mouse.down(); await p.mouse.move(cb.x + 120, cb.y + 200, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(500);
    const c1 = (await boxes()).cells;
    await p.getByTestId('arr-cut-x').first().dblclick(); await p.waitForTimeout(500);
    const c2 = (await boxes()).cells;
    check(`② the cut dragged → the first cell ${c0[0].w} → ${c1[0].w} px · a double click → even (${c2[0].w} ≈ ${c2[1].w})`, c1[0].w > c0[0].w + 80 && Math.abs(c2[0].w - c2[1].w) < 4, { c0, c1, c2 });
    // ③ the detail pane
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(800);
    const d3 = await boxes();
    const inside = d3.cells.every((c) => c.x + c.w <= d3.main.x + d3.main.w + 1);
    check(`③ the detail pane opened → the cells fit the main area again (${d3.cells.map((c) => c.w).join(' · ')} px · main ${Math.round(d3.main.w)})`, inside && d3.cells.length === 4, d3);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(400);
    // ④ a new one takes a cell
    await open('rolldatum');
    const d4 = await boxes();
    check(`④ a new analysis while arranged takes a cell (${d4.cells.length})`, d4.cells.length === 5 && d4.arr === 'side', d4);
    // ⑤ 모두 탭으로 · [되돌리기]
    await W.arrange(p, 'none'); await p.waitForTimeout(500);
    const t5 = (await W.wins(p)).filter((x) => x.at === 'tab').length, d5 = (await W.drawn(p)).length;
    await p.locator('[data-testid=say-line] button').click(); await p.waitForTimeout(600);
    const u5 = await boxes();
    check(`⑤ 모두 탭으로 → tabs ${t5} · drawn ${d5} · [되돌리기] → arranged again (${u5.cells.length} · ${u5.arr})`, t5 === 5 && d5 === 1 && u5.cells.length === 5 && u5.arr === 'side', { t5, d5, u5 });
    // ⑦ reload keeps it (before ⑥ — the small screen is its own page)
    await W.arrange(p, 'none'); await p.waitForTimeout(300); await W.arrange(p, 'side'); await p.waitForTimeout(500);
    const cb7 = await p.getByTestId('arr-cut-x').first().boundingBox();
    await p.mouse.move(cb7.x + cb7.width / 2, cb7.y + 200); await p.mouse.down(); await p.mouse.move(cb7.x + 90, cb7.y + 200, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(500);
    const before = await boxes();
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const after = await boxes();
    check(`⑦ a reload keeps the arrangement (${after.arr} · ${after.cells.length}) and the cut (${before.cells[0].w} → ${after.cells[0].w} px)`, after.arr === before.arr && after.cells.length === before.cells.length && Math.abs(after.cells[0].w - before.cells[0].w) < 3, { before: before.cells, after: after.cells });
    // ⑥ 1366 × 768: room for fewer
    await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(500);
    await W.arrange(p, 'none'); await p.waitForTimeout(300);
    await W.arrange(p, 'tile'); await p.waitForTimeout(700);
    const s6 = await boxes(), say6 = (await p.locator('[data-testid=say-line]').innerText().catch(() => '')).split('\n')[0];
    const tabs6 = (await W.wins(p)).filter((x) => x.at === 'tab').length;
    check(`⑥ 1366 × 768 바둑판: ${s6.cells.length} arranged · ${tabs6} left as tabs · said "${say6}"`, s6.cells.length >= 1 && s6.cells.length + tabs6 === 5 && (tabs6 === 0 || /탭에/.test(say6)), { s6, tabs6, say6 });
    { // ⑧ (검토 S7-152c ③): 좌우 leaves some as tabs → the line offers [바둑판으로] (its tooltip) · pressed → tile takes as many or more
      await W.arrange(p, 'none'); await p.waitForTimeout(300); await W.arrange(p, 'side'); await p.waitForTimeout(700);
      const s8 = await boxes(), btn = p.locator('[data-testid=say-line] [data-cmd="say.act"]'), offered = await btn.count() ? (await btn.innerText()).trim() : '', tip = offered ? await btn.getAttribute('title') : '';
      if (offered) { await btn.click(); await p.waitForTimeout(800); }
      const t8 = await boxes(), again = await p.locator('[data-testid=say-line] [data-cmd="say.act"]').count();
      check(`⑧ 좌우 ${s8.cells.length} 칸 + 탭 → [${offered}] ("${tip}") → 바둑판 ${t8.cells.length} 칸 · 남으면 단추 없음 (${again})`, s8.arr === 'side' && offered === '바둑판으로' && /접으면 더 들어갑니다/.test(tip ?? '') && t8.arr === 'tile' && t8.cells.length >= s8.cells.length && again === 0, { s8, t8, offered, tip, again });
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 8 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
