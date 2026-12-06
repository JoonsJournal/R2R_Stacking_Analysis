// 별도 창 걸음 0 §3 (switch SEP_WIN): a tab dragged outside the browser window and let go → a separate window takes it (popup ·
// ?take=&from=) · its [본창으로] → back in the main window, the separate one closes itself · closed by its ✕ (pagehide) → back ·
// Esc while dragging → nothing · [되돌리기] → back · window.open blocked (stubbed) → the line '열리지 않음' with [별도 창으로 열기] ·
// page errors 0. Usage: [GROUP=EQ077|CM03] node scripts/sepwin_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], GROUP = process.env.GROUP || 'EQ077|CM03';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, ...(OUT ? { colorScheme: 'dark' } : {}) });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const [eq, model] = GROUP.split('|');
  let shotChip = false;
  const tabs = () => p.locator('[data-tab-win]').evaluateAll((l) => l.map((e) => e.getAttribute('data-tab-win')));
  const dragOut = async (id, esc = false) => { const t = p.locator(`[data-tab-win="${id}"]`).first(), bb = await t.boundingBox();
    await p.mouse.move(bb.x + 30, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + 60, bb.y + 40, { steps: 4 }); await p.mouse.move(-80, 300, { steps: 6 }); await p.waitForTimeout(200);
    const chip = await p.getByTestId('tab-out-chip').count(); if (OUT && !esc && !shotChip) { shotChip = true; await shot(p, { path: `${OUT}/S7_sepwin_chip_d1600.png` }); } if (esc) { await p.keyboard.press('Escape'); await p.waitForTimeout(100); } await p.mouse.up(); return chip; };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(600);
    const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().click(); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollsum"]').first().click(); await p.waitForTimeout(2500);
    const [id] = await tabs();
    // ① out → a separate window takes it
    const [pop, chip] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), dragOut(id)]);
    await pop.waitForLoadState('networkidle'); await pop.waitForTimeout(3000);
    const u = new URL(pop.url()), inPop = await pop.locator(`[data-tab-win="${id}"], .core-win[data-win="${id}"]`).count(), mainHas = (await tabs()).includes(id);
    check(`① tab out (chip ${chip}) → a separate window takes ${id} (take ${u.searchParams.get('take')} · from ${!!u.searchParams.get('from')} · there ${inPop} · main ${mainHas ? 'still has it' : 'not'})`, chip === 1 && !!u.searchParams.get('from') && inPop >= 1 && !mainHas /* (take is let go from the address once taken) */, { url: pop.url(), inPop, mainHas });
    if (OUT) await shot(pop, { path: `${OUT}/S7_sepwin_pop_d1600.png` });
    // (동기화 가: another model picked in the main window's explorer → the separate window's window follows)
    const head = async (pg) => ((await pg.locator(`.core-win[data-win="${id}"] .core-win-target`).first().innerText().catch(() => '')) ?? '').trim();
    const h0 = await head(pop); const other = p.locator('[role=treeitem][aria-level="3"]').filter({ hasNotText: model }).first();
    if (await other.count()) { await other.click(); await p.waitForTimeout(3500); }
    const h1 = await head(pop);
    check(`가 the main window's pick → the separate window follows ('${h0}' → '${h1}')`, !(await other.count()) || (!!h1 && h1 !== h0), { h0, h1 });
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().click(); await p.waitForTimeout(2500);
    // (동기화 라: the main window reloaded — the separate window keeps its window · the main one does not take it back)
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
    check(`라 the main window reloaded → still in the separate window (${await pop.locator(`.core-win[data-win="${id}"]`).count()}) · not in the main (${(await tabs()).includes(id)})`, (await pop.locator(`.core-win[data-win="${id}"]`).count()) === 1 && !(await tabs()).includes(id), {});
    if (OUT) await shot(pop, { path: `${OUT}/S7_sepwin_pop2_d1600.png` });
    // ② [본창으로] → back · the separate window closes itself
    const closed = pop.waitForEvent('close', { timeout: 10000 }).then(() => true).catch(() => false);
    await pop.locator(`[data-cmd="win.home"]`).first().click(); await p.waitForTimeout(2500);
    check(`② [본창으로] → back in the main window (${(await tabs()).includes(id)}) · the separate one closed (${await closed})`, (await tabs()).includes(id) && (await closed), {});
    // ③ out again, then its ✕ (pagehide) → back
    const [pop2] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), dragOut(id)]);
    await pop2.waitForLoadState('networkidle'); await pop2.waitForTimeout(3000);
    await pop2.close({ runBeforeUnload: true }); await p.waitForTimeout(3000);
    check(`③ the separate window's ✕ → back (${(await tabs()).includes(id)})`, (await tabs()).includes(id), {});
    // ④ Esc while dragging → nothing
    let opened = false; const onPage = () => { opened = true; }; ctx.on('page', onPage);
    await dragOut(id, true); await p.waitForTimeout(2500); ctx.off('page', onPage);
    check(`④ Esc while outside → nothing (opened ${opened} · still here ${(await tabs()).includes(id)})`, !opened && (await tabs()).includes(id), {});
    // ⑤ [되돌리기]
    const [pop3] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), dragOut(id)]);
    await pop3.waitForLoadState('networkidle'); await pop3.waitForTimeout(2500);
    const say = p.getByTestId('say-line').first(), sayText = (await say.innerText().catch(() => '')).replace(/\s+/g, ' ');
    if (OUT) await shot(p, { path: `${OUT}/S7_sepwin_undo_d1600.png` });
    await say.locator('button').first().click().catch(() => {}); await p.waitForTimeout(2500);
    check(`⑤ '${sayText.slice(0, 50)}' [되돌리기] → back (${(await tabs()).includes(id)})`, /별도 창으로 뺐음/.test(sayText) && (await tabs()).includes(id), { sayText });
    // ⑦ a separate window's head dropped on the main tab row (the receiving side — a drag between two windows cannot be sent here)
    const [pop4] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), dragOut(id)]);
    await pop4.waitForLoadState('networkidle'); await pop4.waitForTimeout(2500);
    const drag4 = await pop4.locator(`.core-win[data-win="${id}"] [data-area=win-head]`).first().getAttribute('draggable');
    await p.evaluate((w) => { const row = document.querySelector('[data-win-in]'); const dt = new DataTransfer(); dt.setData('application/x-anda-win', w);
      row.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); row.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }, id);
    await p.waitForTimeout(2500);
    check(`⑦ the head (draggable ${drag4}) dropped on the main tab row → back (${(await tabs()).includes(id)})`, drag4 === 'true' && (await tabs()).includes(id), {});
    // (동기화 나 · 오른쪽 클릭: the roll matrix in a separate window · 층 상세 in the main — a cell pressed there → the main's 층 상세 follows)
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click(); await p.getByTestId('mx-head').first().waitFor({ timeout: 180000 });
    const mxId = (await tabs()).find((x) => x !== id);
    const [pop5] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), dragOut(mxId)]);
    await pop5.waitForLoadState('networkidle'); await pop5.getByTestId('mx-head').first().waitFor({ timeout: 180000 }); await pop5.waitForTimeout(1500);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barlayer"]').first().click(); await p.waitForTimeout(4000);
    const uid = () => p.getByTestId('barlayer-body').first().getAttribute('data-uid').catch(() => null), u0 = await uid();
    const m = await pop5.evaluate(() => { const c = [...document.querySelectorAll('[data-testid=matrix-body] canvas')].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 300).sort((a, z) => z.width * z.height - a.width * a.height)[0]; return c ? { x: c.x, y: c.y, w: c.width } : null; });
    await pop5.mouse.click(m.x + m.w * 0.6, m.y + 10); await p.waitForTimeout(3500); const u1 = await uid();
    check(`나 a cell pressed in the separate window → the main's 층 상세 ${u0} → ${u1}`, !!u1 && u1 !== u0, { u0, u1 });
    await pop5.mouse.click(m.x + m.w * 0.4, m.y + 10, { button: 'right' }); await pop5.waitForTimeout(800);
    const qm = await pop5.locator('[data-testid=quick-menu] [data-cmd]').count();
    check(`the right click in the separate window → its quick menu (${qm} lines)`, qm > 0, { qm });
    // (동기화 다: 넘기기 from the separate window's menu → the shared pick — the main explorer picks bars)
    const sel0 = ((await p.getByTestId('explorer-foot').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim(); // (the explorer's foot says the pick — its rows may be out of view)
    await pop5.locator('[data-testid=quick-menu] [role=menuitem]').filter({ hasText: /^넘기기/ }).first().hover(); await pop5.waitForTimeout(500);
    await pop5.locator('[data-cmd$="go.roll"]:visible').first().click().catch(() => {}); /* (a cell is a bar — its 넘기기 goes up to its roll) */ await p.waitForTimeout(3500);
    const sel1 = ((await p.getByTestId('explorer-foot').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim();
    check(`다 넘기기 in the separate window → the main explorer's pick (${sel0} → ${sel1.slice(0, 30)})`, sel1 !== sel0 && /롤|R\d/.test(sel1), { sel0, sel1 });
    await pop5.keyboard.press('Escape'); await pop5.close({ runBeforeUnload: true }); await p.waitForTimeout(2500);
    // ⑥ blocked (window.open stubbed) → said, with [별도 창으로 열기]
    await p.evaluate(() => { window.open = () => null; });
    await dragOut(id); await p.waitForTimeout(3500);
    const s6 = (await p.getByTestId('say-line').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(`⑥ blocked → '${s6.slice(0, 60)}'`, /열리지 않음/.test(s6) && /별도 창으로 열기/.test(s6) && (await tabs()).includes(id), { s6 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').filter((l) => /waiting for|Error/.test(l)).slice(0, 2).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 12 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
