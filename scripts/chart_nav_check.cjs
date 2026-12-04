// U-185 (검토 S7-95a §1 · §3): a 2D line · point chart has the FP continuous chart's controls — one check, the chart by name
// (CHART=partcmp — 성분 비교 first; a chart joins by a row of CHARTS: how to open it · its panel's selector · its X / Y read from
// data-x / data-y). ① zoom key + wheel over the plot → the X window (every panel the same) ② zoom key + wheel over the value axis'
// zone → that panel's value window only ③ Shift + wheel → that panel's values (the FP chart's RC6 1) · middle drag → the X window moves ④ a plain wheel does nothing to the
// chart ⑤ Home → both back ⑥ [같은 눈금] → every panel one value range ⑦ the Y grid off → no grid line · page errors 0.
// Usage: [CHART=partcmp] node scripts/chart_nav_check.cjs <base> [outDir]   (scratch — equipment with rolls)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], NAME = process.env.CHART || 'partcmp';
const CHARTS = {
  partcmp: { tab: 'tab.eq', cmd: 'open.partcmp', pick: 3, nav: '[data-testid=partcmp-nav]', ready: '[data-testid=partcmp-panel]', grid: 'line[stroke-opacity="0.5"]' },
};
const C = CHARTS[NAME];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.click(`.core-ribbon-tabs [data-tab="${C.tab}"]`); await p.waitForTimeout(300);
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    for (let i = 0; i < C.pick; i++) await rows.nth(i).click(i ? { modifiers: [MOD] } : {});
    await p.waitForTimeout(300); await p.locator(`.core-ribbon [data-cmd="${C.cmd}"]`).first().click();
    await p.waitForSelector(C.ready, { timeout: 120000 }); await p.waitForTimeout(2500);
    const navs = p.locator(C.nav);
    const st = async () => navs.evaluateAll((es) => es.map((e) => ({ s: e.getAttribute('data-signal'), x: e.getAttribute('data-x') ?? '', y: e.getAttribute('data-y') ?? '' })));
    const n0 = await navs.nth(0).boundingBox(), n1 = await navs.nth(1).boundingBox();
    const s0 = await st();
    // ① zoom key + wheel over the plot
    await p.mouse.move(n0.x + n0.width * 0.6, n0.y + n0.height / 2); await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(600);
    const s1 = await st();
    check(`① ${MOD} + wheel → the X window ${s1[0].x} · every panel the same`, !!s1[0].x && s1.every((q) => q.x === s1[0].x), { s1: s1.map((q) => q.x) });
    // ② zoom key + wheel over the value axis' zone (the left 40 px) — that panel only
    await p.mouse.move(n1.x + 15, n1.y + n1.height / 2); await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(600);
    const s2 = await st();
    check(`② over the value axis: panel 2's Y ${s1[1].y} → ${s2[1].y} · panel 1's kept`, s2[1].y !== s1[1].y && s2[0].y === s1[0].y, { a: s1[1].y, b: s2[1].y, p1: [s1[0].y, s2[0].y] });
    // ③ the FP continuous chart's rule (RC6 1): Shift + wheel = the value axis of the panel under the mouse · the middle button
    //   (or Space) + drag = pan the X window, same width
    await p.mouse.move(n0.x + n0.width * 0.6, n0.y + n0.height / 2); await p.keyboard.down('Shift'); await p.mouse.wheel(0, -200); await p.keyboard.up('Shift'); await p.waitForTimeout(600);
    const s3a = await st();
    await p.mouse.down({ button: 'middle' }); await p.mouse.move(n0.x + n0.width * 0.4, n0.y + n0.height / 2, { steps: 6 }); await p.mouse.up({ button: 'middle' }); await p.waitForTimeout(600);
    const s3 = await st();
    const wd = (x) => { const [a, c] = x.split('~').map(Number); return c - a; };
    check(`③ Shift + wheel: panel 1's Y ${s2[0].y} → ${s3a[0].y} (X kept) · middle drag: X ${s3a[0].x} → ${s3[0].x}`,
      s3a[0].y !== s2[0].y && s3a[0].x === s2[0].x && s3[0].x !== s3a[0].x && Math.abs(wd(s3[0].x) - wd(s3a[0].x)) < 0.05 * wd(s3a[0].x) + 0.02, { s2: s2[0], s3a: s3a[0], s3: s3[0] });
    // ④ a plain wheel: nothing on the chart
    await p.mouse.wheel(0, 200); await p.waitForTimeout(500);
    const s4 = await st();
    check(`④ a plain wheel: the X window kept (${s4[0].x})`, s4[0].x === s3[0].x, { a: s3[0].x, b: s4[0].x });
    if (OUT) await shot(p.getByTestId('partcmp-body').first(), { path: `${OUT}/U185_${NAME}_zoomed_d1920.png` });
    // ⑤ Home — both back
    await p.mouse.move(n0.x + n0.width * 0.6, n0.y + n0.height / 2); await p.keyboard.press('Home'); await p.waitForTimeout(600);
    const s5 = await st();
    check(`⑤ Home: X '${s5[0].x}' · Y as at first ${s5.every((q, i) => q.y === s0[i].y)}`, s5.every((q) => q.x === '') && s5.every((q, i) => q.y === s0[i].y), { s5, s0 });
    // ⑧ a real click on a line still picks it (the drag takes the pointer — the click is the chart's: its onPoint picks the line pressed)
    const ln = navs.nth(0).locator('[data-testid=partcmp-line]').first(), lb = await ln.boundingBox();
    const at = await ln.evaluate((e) => { const L = e.getTotalLength(), q = e.getPointAtLength(L / 2), m = e.getScreenCTM(); return { x: q.x * m.a + m.e, y: q.y * m.d + m.f }; });
    await p.mouse.click(at.x, at.y); await p.waitForTimeout(500);
    const wid = await ln.getAttribute('stroke-width');
    check(`⑧ a real click on a line: picked (stroke ${wid})`, !!lb && wid === '3', { wid });
    // ⑥ [같은 눈금] · ⑦ the grid — the detail pane's options
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(400);
    await p.locator('.core-win .core-win-head').first().click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(400);
    await p.locator('[data-testid=detail-options] input[data-opt="common"]').first().click(); await p.waitForTimeout(700);
    const s6 = await st();
    check(`⑥ [같은 눈금]: Y ${[...new Set(s6.map((q) => q.y))].join(' | ')}`, new Set(s6.map((q) => q.y)).size === 1, { y: s6.map((q) => q.y) });
    const g0 = await navs.nth(0).locator(C.grid).count();
    await p.locator('[data-testid=detail-options] input[data-opt="grid"]').first().click(); await p.waitForTimeout(700);
    const g1 = await navs.nth(0).locator(C.grid).count();
    check(`⑦ the Y grid off: lines ${g0} → ${g1}`, g0 > 0 && g1 === 0, { g0, g1 });
    await p.locator('[data-testid=detail-options] input[data-opt="grid"]').first().click(); await p.locator('[data-testid=detail-options] input[data-opt="common"]').first().click(); await p.waitForTimeout(300); // (as they were)
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 8 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
