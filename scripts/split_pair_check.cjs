// rc5 #2 따르는 창 (S7_설비원인_걸음0 §6 split_pair_check · §2-2 ② ③ · 검토 S7-67): two models of two equipments picked ① FP 연속
// 차트 → split in two, side by side, each head a band of its group's colour ② 층 히트맵 opened on the same pick → split by the same
// groups: one row more — columns = groups (the same x and colour down a column) · rows = analyses ③ another pick (one
// model) → a new window does not join the rows · page errors 0.
// Usage: node scripts/split_pair_check.cjs http://127.0.0.1:8071 [imgDir]   (scratch — EQ001 · EQ002 of two models)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071', OUT = process.argv[3];
const { shot } = require('./shot_guard.cjs');
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const cells = () => p.evaluate(() => [...document.querySelectorAll('main.core-main > section.core-win')].map((e) => { const r = e.getBoundingClientRect();
    return { kind: e.getAttribute('data-kind'), band: Number(e.getAttribute('data-band') ?? 0), x: Math.round(r.x), y: Math.round(r.y), head: (e.querySelector('.core-win-target')?.textContent ?? '').slice(0, 40) }; }));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n), box = p.locator('.core-explorer input').first();
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    for (const [eq, mod] of [['EQ001', []], ['EQ002', [MOD]]]) { await box.fill(eq); await p.waitForTimeout(500); if ((await tr(2, 0).getAttribute('aria-expanded')) !== 'true') await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click({ modifiers: mod }); await p.waitForTimeout(300); }
    await box.fill(''); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await p.waitForTimeout(1500);
    const c1 = await cells(), arr1 = await p.locator('main.core-main').getAttribute('data-arr');
    check(`① FP 연속 차트 split in two (${arr1}) · bands ${c1.map((c) => c.band).join(' · ')}`, arr1 === 'side' && c1.length === 2 && c1[0].band === 1 && c1[1].band === 2, c1);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollheat"]').first().click(); await p.waitForTimeout(2500);
    const c2 = await cells(), arr2 = await p.locator('main.core-main').getAttribute('data-arr');
    const byX = (x) => c2.filter((c) => Math.abs(c.x - x) < 3);
    const col1 = byX(c2[0]?.x ?? -1), col2 = byX(c2[1]?.x ?? -1);
    check(`② 층 히트맵 on the same pick → rows: ${arr2} · ${c2.map((c) => `${c.kind}:${c.band}`).join(' ')} · a column one group (${col1.map((c) => c.band).join(',')} | ${col2.map((c) => c.band).join(',')})`,
      arr2 === 'tile' && c2.length === 4 && col1.length === 2 && col2.length === 2 && col1.every((c) => c.band === 1) && col2.every((c) => c.band === 2) && new Set(c2.slice(0, 2).map((c) => c.kind)).size === 1, c2);
    if (OUT) { await p.evaluate(() => { for (const x of document.querySelectorAll('[data-testid=say-line]')) x.style.visibility = 'hidden'; }); await p.mouse.move(5, 1000); await p.waitForTimeout(3000); await shot(p, { path: `${OUT}/S9b_split_rows_d1920.png` }); }
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await box.fill('EQ003'); await p.waitForTimeout(500);
    if ((await tr(2, 0).getAttribute('aria-expanded')) !== 'true') await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click(); await box.fill(''); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rolldatum"]').first().click(); await p.waitForTimeout(1500);
    const c3 = await cells();
    check(`③ one model → its window does not join the rows (cells ${c3.length} · ${c3.map((c) => c.kind).join(' ')})`, c3.some((c) => c.kind === 'rolldatum') && c3.filter((c) => c.band).length === 4 && c3.length === 5, c3);
    // ④ (S7-71 §1 ①) at 1366 × 768, four groups: a second row would be under the windows' smallest bodies — the first row goes back to
    //    tabs, said with [되돌리기]
    await p.setViewportSize({ width: 1366, height: 768 }); await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    for (const [eq, mod] of [['EQ001', []], ['EQ002', [MOD]], ['EQ003', [MOD]], ['EQ005', [MOD]]]) { await box.fill(eq); await p.waitForTimeout(500); if ((await tr(2, 0).getAttribute('aria-expanded')) !== 'true') await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click({ modifiers: mod }); await p.waitForTimeout(300); }
    await box.fill(''); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await p.waitForTimeout(1200);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollheat"]').first().click(); await p.waitForTimeout(1500);
    const c4 = await cells(), arr4 = await p.locator('main.core-main').getAttribute('data-arr'), say4 = (await p.locator('[data-testid=say-line]').innerText().catch(() => '')).replace(/\n/g, ' ');
    check(`④ 1366 · four groups × two analyses: the second row would be under the smallest bodies → '${arr4}' of ${c4.map((c) => c.kind).join(' · ')} · said "${say4}"`, arr4 === 'side' && c4.length === 4 && c4.every((c) => c.kind === 'rollheat') && /탭으로/.test(say4) && /되돌리기/.test(say4), { c4, say4 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
