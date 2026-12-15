// 7단계 차례 0 걸음 2-5 (G6 조건 ⑥ — the Bar 분석 windows had no quick menu): a right press in the body of each window opens the
// frame's menu of the bar it draws — its head the bar · the other windows one line per analysis (Bar 분석 ▸ · 롤 분석 ▸ —
// U-153) · 넘기기 ▸ with 롤 분석 — 이 bar 의 롤로 · the frame's window lines, '새 탭으로' among them · no open line listed off.
// A right drag in the 3D (its pan) opens none. The FP 차트 keeps its own (4단계 — a point · a span); the places (a layer · a
// factor · a cell) come with the next part. Headless Chrome against a built app.
// Usage: NODE_PATH=frontend/node_modules node scripts/bar_menu_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { rollToBars } = require('./lib/pickBars.cjs');

const [BASE, OUT] = process.argv.slice(2);
const KINDS = ['bar3d', 'barindex', 'barlayer', 'barconcl', 'barcause', 'barprof', 'baroverlap', 'barfpall'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const cx0 = await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' }); await cx0.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.barcause', '0'); } catch { /* */ } }); // (검토 S8-13e §1: 판 14 is on at first — this check keeps rc8's waterfall checked; g14_check checks the plate)
    const p = await cx0.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(500); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p);
    const Q = '[data-testid=quick-menu]';
    const read = async () => {
      const top = await p.locator(`${Q} [data-cmd]`).evaluateAll((l) => l.filter((e) => !e.closest('.core-submenu')).map((e) => ({ id: e.getAttribute('data-cmd'), off: e.getAttribute('aria-disabled') === 'true' })));
      const sub = {};
      for (const h of top.filter((x) => /^open\.in\.|^pass$|^own$|^pick$|^edit$|^win$|^page$/.test(x.id))) {
        await p.locator(`${Q} [data-cmd="${h.id}"]`).first().dispatchEvent('click'); await p.waitForTimeout(300);
        sub[h.id] = await p.locator(`${Q} .core-submenu [data-cmd]`).evaluateAll((l) => l.map((e) => ({ id: e.getAttribute('data-cmd'), off: e.getAttribute('aria-disabled') === 'true', text: (e.textContent ?? '').trim().slice(0, 30) })));
      }
      const head = ((await p.locator('.core-menu-head').textContent().catch(() => '')) ?? '').trim();
      return { top, sub, head };
    };
    const shut = async () => { for (let i = 0; i < 3 && (await p.locator(Q).count()); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
    for (const kind of KINDS) {
      while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().click();
      const body = p.getByTestId(`${kind}-body`).first(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
      const bb = await body.boundingBox();
      await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5, { button: 'right' }); await p.waitForTimeout(500);
      const shown = await p.locator(Q).count();
      const m = shown ? await read() : { top: [], sub: {}, head: '' };
      if (OUT && shown) { await p.locator(`${Q} [data-cmd="pass"]`).first().hover().catch(() => {}); await p.waitForTimeout(300); await shot(p, { path: `${OUT}/S7_0_barmenu_${kind}_d1920.png` }); }
      await shut();
      const all = [...m.top, ...Object.values(m.sub).flat()], ids = all.map((x) => x.id);
      const offOpen = all.filter((x) => /^open\./.test(x.id) && x.off).map((x) => x.id), pass = (m.sub.pass ?? []).map((x) => x.id);
      check(`${kind}: a right press → the bar's menu ("${m.head.slice(0, 40)}") — ${m.top.length} lines (≤ 12) · Bar 분석 ▸ ${(m.sub['open.in.tab.bar'] ?? []).length} · 롤 분석 ▸ ${(m.sub['open.in.tab.roll'] ?? []).length} · 넘기기 — ${pass.join(' · ')} · 새 탭으로 ${ids.includes('win.toBrowserTab')} · no open line off (${offOpen.length})`,
        // (② a window that draws layers under the pointer — the 3D · 층 성분: the press at its middle is on a layer: that place's menu)
        shown === 1 && (/Bar\s*\d+/.test(m.head) ? ids.includes('win.toBrowserTab') : /\d+층/.test(m.head) && ids.includes('baro.layer.pick'))
        && (m.sub['open.in.tab.bar'] ?? []).length >= 5 && (m.sub['open.in.tab.roll'] ?? []).length >= 5 && pass.includes('baro.go.roll') && !pass.includes('baro.go.bar')
        && offOpen.length === 0 && m.top.length <= 12, { shown, head: m.head, top: m.top.map((x) => x.id), pass, offOpen }); // (걸음 2-5 ②: twelve lines at most — U-129)
      if (kind === 'bar3d') { // a right drag — the 3D's pan: no menu; the picture moved or not, the drag is not a press
        await p.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5); await p.mouse.down({ button: 'right' });
        await p.mouse.move(bb.x + bb.width * 0.5 + 60, bb.y + bb.height * 0.5 + 30, { steps: 6 }); await p.mouse.up({ button: 'right' }); await p.waitForTimeout(500);
        const after = await p.locator(Q).count(); await shut();
        check(`bar3d: a right drag (60 px — the pan) opens no menu (${after})`, after === 0, after);
      }
    }
    // ── the keyboard: Shift + F10 in the window in use — the same menu; closed, the focus is back where it was (걸음 2-6) ──
    while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barlayer"]').first().click();
    await p.getByTestId('barlayer-body').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    await p.locator('.core-win:has([data-testid=barlayer-body]) .core-win-head').click(); await p.waitForTimeout(200);
    const where = () => p.evaluate(() => { const e = document.activeElement; return e ? `${e.tagName}.${(e.className || '').toString().split(' ')[0]}#${e.getAttribute('data-cmd') ?? e.getAttribute('data-win') ?? ''}` : ''; });
    const f0 = await where();
    await p.keyboard.press('Shift+F10'); await p.waitForTimeout(500);
    const kShown = await p.locator(Q).count(), kHead = ((await p.locator('.core-menu-head').textContent().catch(() => '')) ?? '').trim();
    const kIds = await p.locator(`${Q} [data-cmd]`).evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
    await shut(); await p.waitForTimeout(200);
    const f1 = await where();
    check(`Shift + F10 in the 층 상세 window: the bar's menu ("${kHead.slice(0, 30)}" · 새 탭으로 ${kIds.includes('win.toBrowserTab')}) · closed — the focus where it was ("${f0}" → "${f1}")`,
      kShown === 1 && /Bar\s*\d+/.test(kHead) && (kIds.includes('win.toBrowserTab') || kIds.includes('win')) && kIds.includes('pass') && f1 === f0, { kShown, kHead, f0, f1 });
    // (the focus that matters: a chart that takes keys — the FP 차트. Its own menu opened by the pointer and closed: the
    //  chart has the focus again, so ← → go on — before, it went to the page's body: review S6-17 §2)
    await p.locator('.core-ribbon [data-cmd="open.fpchart"]').first().click();
    const chart = p.locator('[data-testid=fpchart-body] [data-testid=fp-chart-x] svg').first(); await chart.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const cb = await chart.boundingBox();
    await p.mouse.click(cb.x + cb.width * 0.5, cb.y + cb.height * 0.5); await p.waitForTimeout(300);
    const c0 = await where();
    await p.mouse.click(cb.x + cb.width * 0.5, cb.y + cb.height * 0.5, { button: 'right' }); await p.waitForTimeout(500);
    const cShown = await p.locator(Q).count();
    await shut(); await p.waitForTimeout(200);
    const c1 = await where();
    check(`the FP 차트 (it takes keys): its menu opened and closed — the focus on the chart again ("${c0}" → "${c1}")`, cShown === 1 && c0 !== 'BODY.#' && c1 === c0, { cShown, c0, c1 });
    // ── review S7-10 §1 1: the tree's own lines are not in a window's menu (아래 모두 선택 · 목록에서 숨기기 · 데이터 세트에서 삭제) ──
    while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barprof"]').first().click();
    const pb = p.getByTestId('barprof-body').first(); await pb.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const pc = await pb.locator('canvas').first().boundingBox();
    const ex = pc.x + pc.width * 0.5, ey = pc.y + pc.height * 0.5;
    // (an empty place: the pointer away from the plot first — the menu of the bar)
    await p.mouse.move(pc.x - 40, pc.y - 30); await p.waitForTimeout(300);
    const pbb = await pb.boundingBox(); await p.mouse.click(pbb.x + 8, pbb.y + pbb.height - 8, { button: 'right' }); await p.waitForTimeout(500);
    const all0 = []; for (const h of ['', 'pick', 'edit']) { if (h) { const f = p.locator(`${Q} [data-cmd="${h}"]`); if (await f.count()) { await f.first().dispatchEvent('click'); await p.waitForTimeout(250); } } for (const x of await p.locator(`${Q} [data-cmd]`).evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')))) if (!all0.includes(x)) all0.push(x); }
    await shut();
    const tree = ['pick.below', 'baro.hide', 'baro.delete'].filter((x) => all0.includes(x));
    check(`a Bar window's menu has none of the tree's own lines (${tree.join(' · ') || 'none'})`, all0.length > 3 && tree.length === 0, { tree, all0 });
    // ── ② a layer pressed: the menu of that place — 이 층을 고름 (on) · 층 고름 풀기 (off until one is picked) · pressed: the group's layer ──
    await p.mouse.move(ex, ey); await p.waitForTimeout(300); await p.mouse.move(ex + 2, ey + 1); await p.waitForTimeout(400);
    const hv = await pb.getAttribute('data-hover');
    await p.mouse.click(ex + 2, ey + 1, { button: 'right' }); await p.waitForTimeout(500);
    const lHead = ((await p.locator('.core-menu-head').textContent().catch(() => '')) ?? '').trim();
    const lIds = await p.locator(`${Q} [data-cmd]`).evaluateAll((l) => l.map((e) => `${e.getAttribute('data-cmd')}${e.getAttribute('aria-disabled') === 'true' ? '(off)' : ''}`));
    if (OUT) await shot(p, { path: `${OUT}/S7_0_barmenu_layer_barprof_d1920.png` });
    await p.locator(`${Q} [data-cmd="baro.layer.pick"]`).first().click(); await p.waitForTimeout(700);
    const picked = await pb.getAttribute('data-layer');
    check(`a layer pressed (${hv}): the place's menu "${lHead}" — 이 층을 고름 · 층 고름 풀기 first (${lIds.slice(0, 2).join(' · ')}) · pressed: the group's layer ${picked}`,
      hv != null && new RegExp(`${hv}층`).test(lHead) && lIds[0] === 'baro.layer.pick' && (lIds[1] ?? '').startsWith('baro.layer.clear') && picked === hv, { hv, lHead, lIds, picked }); // (풀기 on or off — a layer may be picked already by the FP 차트 step above)
    // (now one is picked: 층 고름 풀기 on — pressed: none)
    await p.mouse.move(ex, ey); await p.waitForTimeout(200); await p.mouse.move(ex + 2, ey + 1); await p.waitForTimeout(400);
    await p.mouse.click(ex + 2, ey + 1, { button: 'right' }); await p.waitForTimeout(500);
    const clr = p.locator(`${Q} [data-cmd="baro.layer.clear"]`).first(); const clrOff = await clr.getAttribute('aria-disabled');
    await clr.click(); await p.waitForTimeout(600);
    check(`층 고름 풀기 on once a layer is picked (${clrOff}) — pressed: none picked (${await pb.getAttribute('data-layer')})`, clrOff !== 'true' && (await pb.getAttribute('data-layer')) == null, clrOff);
    // ── 넘겨 보기 ▸ 다음 것 in a paged window's menu: the next bar of the group (as PageDown) ──
    while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barconcl"]').first().click();
    const bc = p.getByTestId('barconcl-body').first(); await bc.waitFor({ timeout: 60000 }); await p.waitForTimeout(2000);
    const headOf = async () => ((await p.locator('.core-win:has([data-testid=barconcl-body]) .core-win-head').first().textContent()) ?? '').replace(/\s+/g, ' ');
    const h0 = await headOf(); const bcb = await bc.boundingBox();
    await p.mouse.click(bcb.x + 8, bcb.y + bcb.height - 8, { button: 'right' }); await p.waitForTimeout(500);
    const pg = p.locator(`${Q} [data-cmd="page"]`); const hasPage = await pg.count();
    if (hasPage) { await pg.first().dispatchEvent('click'); await p.waitForTimeout(300); await p.locator(`${Q} [data-cmd="win.pageNext"]`).first().click(); await p.waitForTimeout(1500); } else await shut();
    const h1 = await headOf();
    check(`넘겨 보기 ▸ 다음 것 (${hasPage}): the next bar ("${h0.slice(-8)}" → "${h1.slice(-8)}")`, hasPage === 1 && /1\s*\/\s*\d+/.test(h0) && /2\s*\/\s*\d+/.test(h1), { h0, h1 });
    // ── a thing's values two levels down: 이 창의 표시 ▸ 층 색 ▸ 등급 — reached and pressed (the menu draws a second level) ──
    while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').first().click();
    const b3 = p.getByTestId('bar3d-body').first(); await b3.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const g0 = await b3.getByTestId('legend-grade').count();
    const b3b = await b3.boundingBox(); await p.mouse.move(b3b.x + 6, b3b.y + b3b.height - 6); await p.waitForTimeout(300);
    await p.mouse.click(b3b.x + 6, b3b.y + b3b.height - 6, { button: 'right' }); await p.waitForTimeout(500);
    const ownL = p.locator(`${Q} [data-cmd="own"]`); const hasOwn = await ownL.count();
    if (hasOwn) { await ownL.first().dispatchEvent('click'); await p.waitForTimeout(300); }
    const colorL = p.locator(`${Q} [data-cmd="opt.bar3d.color"]`); const hasColor = await colorL.count();
    if (hasColor) { await colorL.first().hover(); await p.waitForTimeout(300); }
    const grade = p.locator(`${Q} [data-cmd="opt.bar3d.color.grade"]`); const hasGrade = await grade.count();
    if (hasGrade) { await grade.first().click(); await p.waitForTimeout(1200); } else await shut();
    const g1 = await b3.getByTestId('legend-grade').count();
    check(`two levels down: 이 창의 표시 ▸ (${hasOwn}) 층 색 ▸ (${hasColor}) 등급 (${hasGrade}) — pressed: the 3D colours by grade (legend ${g0} → ${g1})`, hasOwn === 1 && hasColor === 1 && hasGrade === 1 && g0 === 0 && g1 > 0, { hasOwn, hasColor, hasGrade, g0, g1 });
    // ── ② the window's own places: a waterfall's factor (이 요인을 다른 창에서도 봄) · the index table's row (값 복사) ──
    const placeMenu = async (kind, sel) => {
      while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().click();
      const el = p.locator(`[data-testid=${kind}-body] ${sel}`).first(); await el.waitFor({ timeout: 60000 }); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
      // (on the thing itself — a group's box may be mostly empty: its first drawn shape · a row's first cell)
      const hit = (await el.locator('rect, td').count()) ? el.locator('rect, td').first() : el;
      const eb = await hit.boundingBox(); await p.mouse.move(eb.x + eb.width / 2, eb.y + eb.height / 2); await p.waitForTimeout(200);
      await p.mouse.click(eb.x + eb.width / 2, eb.y + eb.height / 2, { button: 'right' }); await p.waitForTimeout(500);
      const head = ((await p.locator('.core-menu-head').textContent().catch(() => '')) ?? '').trim();
      const ids = await p.locator(`${Q} [data-cmd]`).evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
      if (OUT) await shot(p, { path: `${OUT}/S7_0_barmenu_${kind}_place_d1920.png` });
      return { head, ids, el };
    };
    const fac = await placeMenu('barcause', '[data-testid=cause-factor], [data-testid=cause-group]'); // (a bar's waterfall shows groups · factors — either is the place)
    const facName = await fac.el.getAttribute('data-name');
    const before = await p.getByTestId('barcause-body').first().getAttribute('data-focus').catch(() => null);
    if (fac.ids.includes('baro.factor.focus')) { await p.locator(`${Q} [data-cmd="baro.factor.focus"]`).first().click(); await p.waitForTimeout(600); } else await shut();
    const focused = await p.locator('[data-testid=cause-factor][data-col]').evaluateAll((l) => l.filter((e) => getComputedStyle(e).opacity !== '0').map((e) => e.getAttribute('data-col'))).catch(() => []);
    check(`a waterfall factor pressed: its menu ("${fac.head}") — 이 요인을 다른 창에서도 봄 first (${fac.ids[0]}) · no '새 탭으로' (the place's, not the window's)`, fac.head === facName && fac.ids[0] === 'baro.factor.focus' && !fac.ids.includes('win.toBrowserTab'), { fac, facName, before, focused: focused.length });
    const cell = await placeMenu('barindex', 'tbody tr[data-key]');
    const rowWords = ((await cell.el.locator('td').first().textContent()) ?? '').trim();
    check(`an index row pressed: its menu ("${cell.head}") — 값 복사 first (${cell.ids[0]})`, cell.head === rowWords && cell.ids[0] === 'baro.cell.copy', cell);
    await shut();
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
