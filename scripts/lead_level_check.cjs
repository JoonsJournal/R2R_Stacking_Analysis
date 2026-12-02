// rc5 #2 따르는 창 (S7_설비원인_걸음0 §6 lead_level_check · 검토 S7-67): a roll's bars picked (down from the roll — the 3D on
// them) · FP 연속 차트 · 설비 요약 side by side ① a bar pressed in the FP 연속 차트 → the 3D draws that bar (its head '따름: …') — a Bar window reads the bar
// level of the frame's '지금 묶음' · 설비 요약 follows its equipment (filled upward) · the status line '지금: …' ② the FP 연속
// 차트 itself keeps its target ③ a pick in the explorer → the lead let go (the 3D back to its words for a roll pick) ·
// page errors 0.
// Usage: node scripts/lead_level_check.cjs http://127.0.0.1:8071   (scratch — never the user's data set)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071';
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
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    if ((await row(2, 0).getAttribute('aria-expanded')) !== 'true') { await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
    if ((await row(3, 0).getAttribute('aria-expanded')) !== 'true') { await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
    await W.arrange(p, 'side');
    await row(2, 0).click(); await p.waitForTimeout(300); // (설비 요약 opens on an equipment)
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click(); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(200); await row(4, 0).click(); await p.waitForTimeout(400); // (a roll — then down to its bars: the 3D opens on them, kept)
    await rollToBars(p, { keep: true });
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await p.waitForTimeout(500);
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const head = (k) => p.locator(`section.core-win[data-kind=${k}] .core-win-target`).first().innerText({ timeout: 5000 }).catch(() => '');
    const say3d = async () => ((await p.locator('section.core-win[data-kind=bar3d] .core-say').first().innerText({ timeout: 2000 }).catch(() => '')) ?? '').replace(/\s+/g, ' ');
    const h0 = { fp: await head('fprun'), d3: await head('bar3d'), sum: await head('eqsummary'), say: await say3d() };
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(cv.x + cv.width * 0.3, cv.y + cv.height / 2); await p.waitForTimeout(2500);
    const h1 = { fp: await head('fprun'), d3: await head('bar3d'), sum: await head('eqsummary'), say: await say3d() };
    const st = await p.locator('[data-area=status]').innerText().catch(() => '');
    const drawn3d = await p.getByTestId('bar3d-body').count();
    check(`① a bar pressed in the FP 연속 차트 → the 3D draws it ("${h0.d3}" → "${h1.d3}") · 설비 요약 "${h1.sum}" · status "${(st.match(/지금: [^\n]*/) ?? [''])[0]}" (within the pick: its current one moves — no '따름')`,
      h1.d3 !== h0.d3 && /Bar \d+/.test(h1.d3) && drawn3d === 1 && /EQ001/.test(h1.sum) && /지금: Bar/.test(st), { h0, h1, st });
    check(`② the FP 연속 차트 keeps its target ("${h1.fp}")`, h1.fp === h0.fp, { h0: h0.fp, h1: h1.fp });
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await row(4, 1).click(); await p.waitForTimeout(1500); // (a pick in the explorer — another roll)
    const h2 = { d3: await head('bar3d'), say: await say3d() }, st2 = await p.locator('[data-area=status]').innerText().catch(() => '');
    check(`③ a pick in the explorer → the lead let go (3D "${h2.d3}" · "${h2.say.slice(0, 40)}" · status without '지금': ${!st2.includes('지금:')})`, !/따름/.test(h2.d3) && !st2.includes('지금:'), { h2, st2 });
    // ④ split: two models of two equipments → FP 연속 차트 in two (each its own set) · 설비 요약 follows the frame's pick (two
    //    equipments) — a bar pressed in the right one → 설비 요약 follows that one's equipment ('따름')
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(200);
    const box = p.locator('.core-explorer input').first();
    for (const [eq, mod] of [['EQ001', []], ['EQ002', ['Meta']]]) { await box.fill(eq); await p.waitForTimeout(500); if ((await row(2, 0).getAttribute('aria-expanded')) !== 'true') await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).click({ modifiers: mod }); await p.waitForTimeout(300); }
    await box.fill(''); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click(); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await p.waitForTimeout(1500);
    const fps = p.getByTestId('fprun-body'); await fps.nth(1).locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const s0 = await head('eqsummary');
    const right = await fps.nth(1).locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(right.x + right.width * 0.3, right.y + right.height / 2); await p.waitForTimeout(2500);
    await W.winOf(p, 'eqsummary'); await p.waitForTimeout(800);
    const s1 = await head('eqsummary');
    check(`④ split in two · a bar pressed in the right one (EQ002) → 설비 요약 "${s0}" → "${s1}"`, /따름/.test(s1) && /EQ002/.test(s1), { s0, s1 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
