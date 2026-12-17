// Slice ③-나 (UI_08 2장 · ARCH_07 6.1 · 6.2): the ribbon's tabs (the order · a unit's mark · 모니터링 not yet), a command
// that goes to the old frame (the side mark · the address carries the data set and what is chosen · the old selection
// written · narrowed and said), the kept-off buttons (U-46 · with their reason), 발표 보기 (folded on screen only · Esc).
// Headless Chrome against a built app (`?shell=v07`). Exit code 0 only when every check holds.
// Usage: NODE_PATH=frontend/node_modules node scripts/ribbon_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const page = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); } // (a fresh board: the start panel — search_check reads it)
    return p;
  };
  const row = (p, level, n) => p.locator(`[role=treeitem][aria-level="${level}"]`).nth(n);
  const tab = (p, id) => p.click(`.core-ribbon-tabs [data-tab="${id}"]`);
  try {
    const a = await page();
    const api = await a.evaluate(async () => {
      const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      return { ds, tree: await (await fetch(`/api/explorer?dataset=${ds}`)).json() };
    });
    const byName = (x, y) => x.localeCompare(y, 'ko', { numeric: true });
    const e0 = [...api.tree.equipments].sort((x, y) => byName(x.equip, y.equip))[0];
    const ps = [...e0.products].sort((x, y) => byName(x.product, y.product));
    const r0 = [...ps[0].rolls].sort((x, y) => byName(x.roll, y.roll));

    // R-1 · R-2 · R-3
    const tabs = await a.locator('.core-ribbon-tabs [role=tab]').evaluateAll((xs) => xs.map((x) => [x.getAttribute('data-tab'), x.textContent, !!x.querySelector('.core-tab-unit')]));
    check('R-1: the tabs in the 1판 order', tabs.map((x) => x[1]).join(',') === '파일,홈,설비 분석,롤 분석,Bar 분석,원인 분석,모니터링,도구,보기,도움말', tabs.map((x) => x[1]));
    check('R-2: the four analysis tabs carry their unit\'s mark', tabs.filter((x) => x[2]).map((x) => x[0]).join(',') === 'tab.eq,tab.roll,tab.bar,tab.cause', tabs);
    await tab(a, 'tab.mon'); await a.waitForTimeout(150);
    check('R-3: 모니터링 — not yet: the panel says why', (await a.locator('[data-testid=ribbon-soon]').textContent())?.includes('다음 판에서'));

    // U-46: kept in place, off, with the reason
    await tab(a, 'tab.file'); await a.waitForTimeout(150);
    // (rc9 G9 §3 (wsFile on): the off 작업 공간 저장 left the ribbon — the core's 작업 공간 저장 · 열기 are on in its place)
    const save = a.locator('.core-ribbon [data-cmd="wsfile.save"]').first(), open = a.locator('.core-ribbon [data-cmd="wsfile.open"]').first();
    check('R-19 · G9 §3: 작업 공간 저장 · 열기 on in 파일 (the old off line gone)', (await save.count()) === 1 && (await open.count()) === 1 && (await save.getAttribute('aria-disabled')) !== 'true' && !(await a.locator('[data-cmd="baro.ws.save"]').count()),
      [await save.count(), await open.count(), await save.getAttribute('aria-disabled').catch(() => null)]);
    const dbs = await a.locator('[data-cmd="baro.data.db"]').count();
    await tab(a, 'tab.home'); await a.waitForTimeout(150);
    check('R-17 · R-18: one command in two places (DB 연결 on 파일 and 홈)', dbs === 1 && (await a.locator('[data-cmd="baro.data.db"]').count()) === 1);

    // a command to the old frame: the side mark, the address and the old selection
    await row(a, 2, 0).locator('.core-fold').click(); await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    await row(a, 4, 0).click(); await row(a, 4, 1).click({ modifiers: ['Meta'] }); await a.waitForTimeout(200);
    await tab(a, 'tab.roll'); await a.waitForTimeout(150);
    // (G6 켬 — 2026-11-29: every 롤 분석 · Bar 분석 kind is a 2판 window now; 7단계 차례 0: 넘기기 › 롤 분석으로 is the 2판's own
    //  too. The example of a line that goes to the old frame, marked: 롤 분석 › 보기 › 나란히 보기 (baro.roll.side))
    await a.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await a.waitForTimeout(150);
    const trend = a.locator('.core-ribbon [data-cmd="baro.roll.side"]');
    check('ARCH_07 6.2 · S4-21: an analysis not moved yet is on; its mark is a small icon (no words) and the tooltip\'s line says it',
      (await trend.getAttribute('aria-disabled')) === null && (await trend.locator('[data-badge] svg').count()) === 1 && (await trend.locator('[data-badge]').textContent()) === ''
      && (await trend.getAttribute('data-tip-note')) === '옛 틀에서 엽니다');
    await a.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await a.waitForTimeout(150);
    // S4-22: the moved one (the model window's FP 연속 차트) on the 롤 분석 tab too — first in 층 흐름, no mark; the tab's groups in the 1판 order
    const groups = await a.locator('.core-ribbon-panel .core-group').evaluateAll((gs) => gs.map((g) => [g.querySelector('.core-group-name')?.textContent, [...g.querySelectorAll('[data-cmd]')].map((x) => [x.getAttribute('data-cmd'), !!x.querySelector('[data-badge]')])]));
    const flow = groups.find((g) => g[0] === '층 흐름');
    // (5단계 차례 5: 롤 경향 joins 층 흐름 as a kind — the moved ones first without a mark, then the old ones with it)
    const marks = flow ? flow[1].map((x) => x[1]) : [];
    check('S4-22: 롤 분석 — 개요 then 층 흐름; FP 연속 차트 first in 층 흐름 · none of them marked (all are 2판 windows — G6 켬)',
      groups[0][0] === '개요' && groups[1][0] === '층 흐름' && flow && flow[1][0][0] === 'open.fprun' && flow[1].length >= 3 && marks.every((m) => !m), groups.map((g) => g[0]).concat(flow ? JSON.stringify(flow[1]) : []));
    await a.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await a.waitForTimeout(150);
    await Promise.all([a.waitForURL(/\/roll\//, { timeout: 15000 }), trend.click()]);
    await a.waitForTimeout(800);
    const u = new URL(a.url());
    const want = r0.slice(0, 2).map((r) => r.roll).join(',');
    check('6.1 새 → 옛: the old roll screen with the data set, the equipment · model · rolls',
      u.pathname === `/roll/${e0.equip}` && u.searchParams.get('product') === ps[0].product && u.searchParams.get('only') === want && u.searchParams.get('dataset') === api.ds,
      { path: u.pathname, q: u.search });
    const sel = await a.evaluate(() => JSON.parse(sessionStorage.getItem('r2r.sel') ?? 'null'));
    check('6.1: the old selection written (r2r.sel — data set · equipment · rolls)', sel && sel.ds === api.ds && sel.eq === e0.equip && (sel.rolls ?? []).join(',') === want, sel);
    check('the old frame came up there (its roll screen — not the 2판 frame)', await a.evaluate(() => !document.querySelector('[data-shell-frame]') && location.pathname.startsWith('/roll/')));

    // narrowed: rolls of two models → the first model's, said before going
    const eqs = [...api.tree.equipments].sort((x, y) => byName(x.equip, y.equip));
    const two = eqs.findIndex((x) => x.products.length > 1);
    check('the data has an equipment with two models (for the narrowing)', two >= 0);
    if (two >= 0) {
      const b2 = await page();
      await b2.click('[data-cmd="explorer.unpick"]').catch(() => {});
      await b2.click('.core-explorer [data-cmd="explorer.collapse"]'); await b2.waitForTimeout(150); // (open nodes are kept — start closed)
      await b2.locator('[role=treeitem][aria-level="2"]', { hasText: eqs[two].equip }).first().locator('.core-fold').click(); await b2.waitForTimeout(200);
      const shut = b2.locator('[role=treeitem][aria-level="3"][aria-expanded="false"]');
      while (await shut.count()) { await shut.first().locator('.core-fold').click(); await b2.waitForTimeout(200); }
      const rolls4 = b2.locator('[role=treeitem][aria-level="4"]');
      await rolls4.first().click(); await rolls4.last().click({ modifiers: ['Meta'] }); await b2.waitForTimeout(200);
      await b2.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await b2.waitForTimeout(150);
      await b2.click('[data-cmd="baro.cause.verdict"]');
      const said = await b2.locator('.core-say-float').textContent({ timeout: 1200 }).catch(() => '');
      await b2.waitForURL(/\/cause/, { timeout: 15000 });
      const cu = new URL(b2.url());
      check('6.1 ③: two models — said ("옛 틀에는 롤 1개만 넘깁니다 …"), then the first model\'s roll only', /옛 틀에는 롤 1개만/.test(said ?? '') && cu.searchParams.get('eq') === eqs[two].equip && (cu.searchParams.get('rolls') ?? '').split(',').length === 1,
        { said, q: cu.search });
      await b2.close();
    }

    // the data set goes too: a data set that is not the default (switched in the explorer — Q8) reaches the old screen
    const d = await page();
    const other = await d.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((x) => x.name === 'synthetic_v0'));
    check('another data set to send (synthetic_v0)', !!other);
    if (other) {
      await d.evaluate(() => { const t = document.querySelector('[role=tree]'); t.scrollTop = t.scrollHeight; }); await d.waitForTimeout(200);
      await d.locator('[role=treeitem][aria-level="1"]', { hasText: 'synthetic_v0' }).first().click(); await d.waitForTimeout(1500);
      await d.evaluate(() => { document.querySelector('[role=tree]').scrollTop = 0; }); await d.waitForTimeout(100);
      await row(d, 2, 0).locator('.core-fold').click(); await row(d, 3, 0).locator('.core-fold').click(); await d.waitForTimeout(400);
      await row(d, 4, 0).click(); await d.waitForTimeout(150);
      await d.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await d.waitForTimeout(100);
      await Promise.all([d.waitForURL(/\/roll\//, { timeout: 15000 }), d.click('.core-ribbon [data-cmd="baro.roll.side"]')]);
      await d.waitForTimeout(1000);
      check('6.1: the data set in use goes with it (not the old app\'s default)', new URL(d.url()).searchParams.get('dataset') === other.id, d.url());
    }
    await d.close();

    // 발표 보기 (rc1 field F8): off in this build with its reason — pressing it folds nothing (the folding · Esc come back
    // with the fix in 8단계)
    const c = await page();
    await c.click('.core-ribbon-tabs [data-tab="tab.view"]'); await c.waitForTimeout(150);
    const pb = c.locator('[data-cmd="cmd.present"]').first();
    const pOff = await pb.getAttribute('aria-disabled'), pWhy = (await pb.getAttribute('data-tip-off')) ?? (await pb.getAttribute('data-tip-note')) ?? '';
    await pb.click({ force: true }); await c.waitForTimeout(200);
    const still = { explorer: await c.locator('.core-explorer').isVisible(), panel: await c.locator('.core-ribbon-panel').isVisible() };
    check(`F8: 발표 보기 off with its reason (${pOff} · "${pWhy}") — pressing it folds nothing`, pOff === 'true' && /준비 중/.test(pWhy) && still.explorer && still.panel, { pOff, pWhy, still });

    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
