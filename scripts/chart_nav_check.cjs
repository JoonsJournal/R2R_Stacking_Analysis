// U-185 (검토 S7-95a §1 · §3): a 2D line · point chart has the FP continuous chart's controls — one check, the chart by name
// (CHART=partcmp · rollcmp · rolloverlay · eqcontrol — a chart joins by a row of CHARTS: how to pick and open it · its panel's
// selector · its X / Y read from data-x / data-y). ① zoom key + wheel over the plot → the X window (every panel the same)
// ② zoom key + wheel over the value axis' zone → that panel's value window only (two panels or more: the other kept) ③ Shift +
// wheel → that panel's values (the FP chart's RC6 1) · middle drag → the X window moves (same width) ④ a plain wheel does
// nothing to the chart ⑤ Home → both back ⑥ [같은 눈금] → every panel one value range (where the chart has it) ⑦ the Y grid off →
// fewer grid lines (where it has one) ⑧ a real click on a line still picks it (where it has lines to pick) · page errors 0.
// Usage: [CHART=partcmp] node scripts/chart_nav_check.cjs <base> [outDir]   (scratch — equipment with rolls)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], NAME = process.env.CHART || 'partcmp';
const CHARTS = {
  partcmp: { tab: 'tab.eq', cmd: 'open.partcmp', pick: 'eq3', nav: '[data-testid=partcmp-nav]', ready: '[data-testid=partcmp-panel]', body: 'partcmp-body',
    grid: 'line[stroke-opacity="0.5"]', common: true, line: '[data-testid=partcmp-line]', picked: (e) => e.getAttribute('stroke-width') === '3', ridge: 'partcmp-ridge', ridgeVia: 'detail' },
  rollcmp: { tab: 'tab.roll', cmd: 'open.rollcmp', pick: 'rolls2:EQ077' /* (the big copy — a value metric) */, nav: '[data-testid=rollcmp-nav]', ready: '[data-testid=rollcmp-line]', body: 'rollcmp-body',
    grid: 'line', line: '[data-testid=rollcmp-line]', picked: (e) => e.getAttribute('data-picked') === '1' },
  rolloverlay: { tab: 'tab.roll', cmd: 'open.rolloverlay', pick: 'model', nav: '[data-testid=overlay-row]', ready: '[data-testid=overlay-canvas]', body: 'rolloverlay-body', ridge: 'overlay-ridge' },
  eqcontrol: { tab: 'tab.eq', cmd: 'open.eqcontrol', pick: 'eq:EQ077' /* (the big copy — 8 rolls or more) */, nav: '[data-testid=eqcontrol-nav]', ready: '[data-testid=eqcontrol-pt]', body: 'eqcontrol-body', grid: '[data-testid=eqcontrol-ytick] line' },
};
const C = CHARTS[NAME];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  let want = 0;
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.click(`.core-ribbon-tabs [data-tab="${C.tab}"]`); await p.waitForTimeout(300);
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    if (C.pick.startsWith('eq:')) { await p.getByPlaceholder('이름으로 거르기').fill(C.pick.slice(3)); await p.waitForTimeout(800); await rows.first().click(); }
    else if (C.pick.startsWith('rolls2')) { // (an equipment's (by name, or the first) first model's first two rolls)
      if (C.pick.includes(':')) { await p.getByPlaceholder('이름으로 거르기').fill(C.pick.split(':')[1]); await p.waitForTimeout(800); }
      const e2 = rows.first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
      const m3 = p.locator('[role=treeitem][aria-level="3"]').first(); if ((await m3.getAttribute('aria-expanded')) === 'false') { await m3.locator('.core-fold').click(); await p.waitForTimeout(500); }
      const r4 = p.locator('[role=treeitem][aria-level="4"]'); await r4.nth(0).click(); await r4.nth(1).click({ modifiers: [MOD] });
    } else if (C.pick === 'model') { // (the first equipment's first model — its rolls)
      const e2 = rows.first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
      await p.locator('[role=treeitem][aria-level="3"]').first().click();
    } else { const n = Number(C.pick.slice(2)); for (let i = 0; i < n; i++) await rows.nth(i).click(i ? { modifiers: [MOD] } : {}); }
    await p.waitForTimeout(300); await p.click(`.core-ribbon-tabs [data-tab="${C.tab}"]`); await p.locator(`.core-ribbon [data-cmd="${C.cmd}"]`).first().click();
    await p.waitForSelector(C.ready, { timeout: 120000 }); await p.waitForTimeout(2500);
    const navs = p.locator(C.nav), many = (await navs.count()) > 1;
    const st = async () => navs.evaluateAll((es) => es.map((e) => ({ x: e.getAttribute('data-x') ?? '', y: e.getAttribute('data-y') ?? '' })));
    const n0 = await navs.nth(0).boundingBox(), n1 = await navs.nth(many ? 1 : 0).boundingBox();
    const plot = { x: n0.x + n0.width * 0.6, y: n0.y + n0.height / 2 };
    const s0 = await st();
    want = 5 + (C.common ? 1 : 0) + (C.grid ? 1 : 0) + (C.line ? 1 : 0) + (C.ridge ? 1 : 0);
    // ① zoom key + wheel over the plot
    await p.mouse.move(plot.x, plot.y); await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(600);
    const s1 = await st();
    check(`① ${MOD} + wheel → the X window ${s1[0].x}${many ? ' · every panel the same' : ''}`, !!s1[0].x && s1.every((q) => q.x === s1[0].x), { s1: s1.map((q) => q.x) });
    // ② zoom key + wheel over the value axis' zone (the left edge)
    await p.mouse.move(n1.x + 12, n1.y + n1.height / 2); await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(600);
    const s2 = await st(), j = many ? 1 : 0;
    check(`② over the value axis: Y ${s1[j].y} → ${s2[j].y}${many ? ' · the other panel kept' : ''}`, s2[j].y !== s1[j].y && (!many || s2[0].y === s1[0].y), { a: s1[j].y, b: s2[j].y });
    // ③ the FP continuous chart's rule (RC6 1): Shift + wheel = the values of the panel under the mouse · middle drag = pan the X window
    await p.mouse.move(plot.x, plot.y); await p.keyboard.down('Shift'); await p.mouse.wheel(0, -200); await p.keyboard.up('Shift'); await p.waitForTimeout(600);
    const s3a = await st();
    await p.mouse.down({ button: 'middle' }); await p.mouse.move(plot.x - n0.width * 0.2, plot.y, { steps: 6 }); await p.mouse.up({ button: 'middle' }); await p.waitForTimeout(600);
    const s3 = await st();
    const wd = (x) => { const [a, c] = x.split('~').map(Number); return c - a; };
    check(`③ Shift + wheel: Y ${s2[0].y} → ${s3a[0].y} (X kept) · middle drag: X ${s3a[0].x} → ${s3[0].x}`,
      s3a[0].y !== s2[0].y && s3a[0].x === s2[0].x && s3[0].x !== s3a[0].x && Math.abs(wd(s3[0].x) - wd(s3a[0].x)) < 0.05 * Math.abs(wd(s3a[0].x)) + 1e-6, { s2: s2[0], s3a: s3a[0], s3: s3[0] });
    // ④ a plain wheel: nothing on the chart
    await p.mouse.wheel(0, 200); await p.waitForTimeout(500);
    const s4 = await st();
    check(`④ a plain wheel: the X window kept (${s4[0].x})`, s4[0].x === s3[0].x, { a: s3[0].x, b: s4[0].x });
    if (OUT) await shot(p.getByTestId(C.body).first(), { path: `${OUT}/U185_${NAME}_zoomed_d1920.png` });
    // ⑤ Home — both back
    await p.mouse.move(plot.x, plot.y); await p.keyboard.press('Home'); await p.waitForTimeout(600);
    const s5 = await st();
    check(`⑤ Home: X '${s5[0].x}' · Y as at first ${s5.every((q, i) => q.y === s0[i].y)}`, s5.every((q) => q.x === '') && s5.every((q, i) => q.y === s0[i].y), { s5, s0 });
    // ⑧ a real click on a line still picks it (the drag takes the pointer — the click is the chart's)
    if (C.line) {
      const ln = navs.nth(0).locator(C.line).first();
      const at = await ln.evaluate((e) => { const m = e.getScreenCTM(); // (a polyline: its middle vertex — a chart that picks by the nearest data point; a path: its middle)
        const q = e.points && e.points.numberOfItems ? e.points.getItem(Math.floor(e.points.numberOfItems / 2)) : e.getPointAtLength(e.getTotalLength() / 2); return { x: q.x * m.a + m.e, y: q.y * m.d + m.f }; });
      await p.mouse.click(at.x, at.y); await p.waitForTimeout(600);
      const ok = await ln.evaluate(C.picked);
      check(`⑧ a real click on a line: picked (${ok})`, ok === true, { ok });
    }
    // ⑥ [같은 눈금] · ⑦ the grid — the detail pane's options
    if (C.common || C.grid) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(400);
      await p.locator('.core-win .core-win-head').first().click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(400);
    }
    if (C.common) {
      await p.locator('[data-testid=detail-options] input[data-opt="common"]').first().click(); await p.waitForTimeout(700);
      const s6 = await st();
      check(`⑥ [같은 눈금]: Y ${[...new Set(s6.map((q) => q.y))].join(' | ')}`, new Set(s6.map((q) => q.y)).size === 1, { y: s6.map((q) => q.y) });
      await p.locator('[data-testid=detail-options] input[data-opt="common"]').first().click(); await p.waitForTimeout(300);
    }
    if (C.grid) {
      const g0 = await navs.nth(0).locator(C.grid).count();
      await p.locator('[data-testid=detail-options] input[data-opt="grid"]').first().click(); await p.waitForTimeout(700);
      const g1 = await navs.nth(0).locator(C.grid).count();
      check(`⑦ the Y grid off: lines ${g0} → ${g1}`, g0 > 0 && g1 < g0, { g0, g1 });
      await p.locator('[data-testid=detail-options] input[data-opt="grid"]').first().click(); await p.waitForTimeout(300); // (as it was)
    }
    if (C.ridge) { // (능선 걸음 4 · 자리 6: [겹친 선 | 능선] — a ridge a row · a line a roll · back)
      const kind = C.cmd.replace('open.', '');
      const setStack = async (v) => { if (C.ridgeVia === 'detail') { await p.locator(`[data-testid=detail-options] [data-opt="stack.${v}"]`).first().click(); return; }
        await p.locator(`section.core-win[data-kind=${kind}] .core-win-tools [data-cmd="opt.${kind}.stack"]`).first().click(); await p.locator(`[data-list="opt.${kind}.stack"] [data-cmd="opt.${kind}.stack.${v}"]`).first().click(); };
      await setStack('ridge');
      await p.waitForSelector(`[data-testid=${C.ridge}]`, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(500);
      const rg = await p.locator(`[data-testid=${C.ridge}]`).evaluateAll((l) => l.map((e) => ({ rows: e.querySelectorAll('[data-testid=ridge-row]').length, scale: !!e.querySelector('[data-testid=ridge-scale]') })));
      await setStack('overlaid'); await p.waitForTimeout(800);
      const back = await p.locator(C.nav).count();
      check(`능선: ${rg.length} 판 · 줄 ${rg.map((x) => x.rows).join(',')} · 자 ${rg.every((x) => x.scale)} · 겹친 선으로 돌아옴 ${back}`, rg.length > 0 && rg.every((x) => x.rows > 0 && x.scale) && back > 0, { rg, back });
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(want && res.length === want && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
