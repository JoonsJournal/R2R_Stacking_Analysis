// rc5 #3 (S7_설비원인_걸음0 §6 eqdetail_check — 첫 걸음: '대상'): two equipments picked · each equipment window opened in turn ·
// the detail pane's '대상' tab shows the one equipment part — several: the table (a row per equipment) · paged (설비 요약 ·
// 관리도): that one's name label (models · rolls · bars · period · records) · a table row pressed → the frame's '지금 묶음'
// (the status line) · page errors 0. (선택 항목 · 결과 come with the next steps.)
// Usage: node scripts/eqdetail_check.cjs http://127.0.0.1:8071 [imgDir]   (scratch — never the user's data set)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071', OUT = process.argv[3];
const { shot } = require('./shot_guard.cjs');
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const KINDS = ['eqmap', 'eqmapb', 'eqcompare', 'eqtimeline', 'eqsummary', 'eqcontrol', 'eqrank', 'eqcand', 'relation', 'causeflow', 'eqlevels', 'eqpareto', 'eqfactors'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: [MOD] }); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    const got = [];
    for (const k of KINDS) {
      await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
      let btn = p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first();
      if (!(await btn.count())) { await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); btn = p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first(); } // (원인 흐름 is on 원인 분석)
      if (!(await btn.count()) || (await btn.getAttribute('aria-disabled')) === 'true') { got.push({ k, off: true }); continue; }
      await btn.click(); await p.waitForTimeout(1500);
      await p.locator('[role=tab][id=dtab-target]').first().click().catch(() => {}); await p.waitForTimeout(500);
      const part = p.locator('[data-testid=eq-target-part]').first();
      const n = await part.count() ? Number(await part.getAttribute('data-n')) : 0;
      const table = await p.locator('[data-testid=eq-target-table] tbody tr').count(), label = await part.getAttribute('data-eq').catch(() => null);
      got.push({ k, n, table, label });
    }
    const missing = got.filter((g) => !g.off && !(g.n > 0));
    check(`① '대상' in every equipment window: ${got.map((g) => (g.off ? `${g.k}(꺼짐)` : `${g.k}:${g.label ?? `표 ${g.table}`}`)).join(' · ')}`, !missing.length && got.filter((g) => !g.off).length >= 10, { missing, got });
    const sum = got.find((g) => g.k === 'eqsummary'), map = got.find((g) => g.k === 'eqmap');
    check(`② paged (설비 요약) → one name label ("${sum?.label}") · several (현상 지도) → the table (${map?.table} rows)`, !!sum?.label && (map?.table ?? 0) === 2, { sum, map });
    if (OUT) { await W.winOf(p, 'eqsummary'); await p.locator('[role=tab][id=dtab-target]').first().click().catch(() => {}); await p.waitForTimeout(2500);
      await p.evaluate(() => { for (const x of document.querySelectorAll('[data-testid=say-line]')) x.style.visibility = 'hidden'; }); await shot(p, { path: `${OUT}/S9c_eq_target_d1920.png` }); }
    await W.winOf(p, 'eqmap'); await p.waitForTimeout(600);
    await p.locator('[role=tab][id=dtab-target]').first().click().catch(() => {}); await p.waitForTimeout(400);
    const second = p.locator('[data-testid=eq-target-table] tbody tr').nth(1), eq2 = await second.getAttribute('data-eq');
    await second.click(); await p.waitForTimeout(800);
    const st = await p.locator('[data-area=status]').innerText().catch(() => '');
    check(`③ a table row pressed (${eq2}) → the status line "${(st.match(/지금: [^\n]*/) ?? [''])[0]}"`, st.includes(`지금: ${eq2}`), { st });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
