// 7단계 차례 0 걸음 2-5 (G6 조건 ⑥ — the Bar 분석 windows had no quick menu): a right press in the body of each window opens the
// frame's menu of the bar it draws — its head the bar · the other windows one line per analysis (Bar 분석 ▸ · 롤 분석 ▸ —
// U-153) · 넘기기 ▸ with 롤 분석 — 이 bar 의 롤로 · the frame's window lines, '새 탭으로' among them · no open line listed off.
// A right drag in the 3D (its pan) opens none. The FP 차트 keeps its own (4단계 — a point · a span); the places (a layer · a
// factor · a cell) come with the next part. Headless Chrome against a built app.
// Usage: NODE_PATH=frontend/node_modules node scripts/bar_menu_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');

const [BASE, OUT] = process.argv.slice(2);
const KINDS = ['bar3d', 'barindex', 'barlayer', 'barconcl', 'barcause', 'barprof', 'baroverlap', 'barfpall'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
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
      for (const h of top.filter((x) => /^open\.in\.|^pass$/.test(x.id))) {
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
      if (OUT && shown) { await p.locator(`${Q} [data-cmd="pass"]`).first().hover().catch(() => {}); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/S7_0_barmenu_${kind}_d1920.png` }); }
      await shut();
      const all = [...m.top, ...Object.values(m.sub).flat()], ids = all.map((x) => x.id);
      const offOpen = all.filter((x) => /^open\./.test(x.id) && x.off).map((x) => x.id), pass = (m.sub.pass ?? []).map((x) => x.id);
      check(`${kind}: a right press → the bar's menu ("${m.head.slice(0, 40)}") — ${m.top.length} lines · Bar 분석 ▸ ${(m.sub['open.in.tab.bar'] ?? []).length} · 롤 분석 ▸ ${(m.sub['open.in.tab.roll'] ?? []).length} · 넘기기 — ${pass.join(' · ')} · 새 탭으로 ${ids.includes('win.toTab')} · no open line off (${offOpen.length})`,
        shown === 1 && /Bar\s*\d+/.test(m.head) && (m.sub['open.in.tab.bar'] ?? []).length >= 5 && (m.sub['open.in.tab.roll'] ?? []).length >= 5 && pass.includes('baro.go.roll') && !pass.includes('baro.go.bar')
        && ids.includes('win.toTab') && offOpen.length === 0, { shown, head: m.head, top: m.top.map((x) => x.id), pass, offOpen });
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
    check(`Shift + F10 in the 층 상세 window: the bar's menu ("${kHead.slice(0, 30)}" · 새 탭으로 ${kIds.includes('win.toTab')}) · closed — the focus where it was ("${f0}" → "${f1}")`,
      kShown === 1 && /Bar\s*\d+/.test(kHead) && kIds.includes('win.toTab') && kIds.includes('pass') && f1 === f0, { kShown, kHead, f0, f1 });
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
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
