// rc5 #4 ① (S9d 걸음 0 §4 · 검토 S7-81): 프로파일 비교 with groups — ① a roll of each of two equipment's models picked →
// opened (no refusal) · two groups · two colours · a line each ② 가로축 [같은 길이(%)] on the tool row → the axis in % ③ a
// line pressed → that roll is the window's (marked) · the frame's '지금' ④ seven models picked → the ribbon's 프로파일 비교
// off with its why (the level table) ⑤ 롤 비교 two models of two equipment — a block each, one scale ⑥ [같은 눈금] off · page errors 0.  Usage: node scripts/group_cmp_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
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
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    const eqs = p.locator('[role=treeitem][aria-level="2"]');
    const open = async (row) => { if ((await row.getAttribute('aria-expanded')) !== 'true') { await row.locator('.core-fold').click(); await p.waitForTimeout(400); } };
    const firstRoll = async (i) => { const e = eqs.nth(i); await open(e); const m = e.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]'); await open(m);
      return m.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'); };
    const r1 = await firstRoll(0); await r1.click(); await p.waitForTimeout(200);
    const r2 = await firstRoll(1); await r2.click({ modifiers: [MOD] }); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(300);
    await p.locator('.core-ribbon [data-cmd="open.rollcmp"]').first().click();
    await p.getByTestId('rollcmp-body').waitFor({ timeout: 30000 });
    await p.waitForSelector('[data-testid=rollcmp-line]', { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(800);
    const body = p.getByTestId('rollcmp-body'), groups = await body.getAttribute('data-groups'), lines = await p.getByTestId('rollcmp-line').count();
    const colors = await p.getByTestId('rollcmp-group').evaluateAll((l) => l.map((e) => e.getAttribute('data-color')));
    const refused = await p.locator('section.core-win[data-kind=rollcmp] [data-testid=refusal], section.core-win[data-kind=rollcmp] .core-say-refuse').count();
    check(`① two equipment's rolls → groups ${groups} · colours ${colors.join(' · ')} · lines ${lines} · refused ${refused}`, groups === '2' && new Set(colors).size === 2 && lines === 2 && refused === 0, { groups, colors, lines });
    await p.locator('section.core-win[data-kind=rollcmp] [data-cmd="opt.rollcmp.xby"]').first().click(); await p.waitForTimeout(400);
    await p.locator('[role=menuitem], [role=menuitemradio], [role=option]').filter({ hasText: '같은 길이' }).first().click().catch(async () => {}); await p.waitForTimeout(800);
    const xby = await body.getAttribute('data-xby'), pctTick = await p.locator('[data-testid=rollcmp-svg] text').filter({ hasText: '%' }).count();
    check(`② 가로축 → 같은 길이(%) (${xby} · ticks in % ${pctTick})`, xby === 'xpct' && pctTick > 0, { xby, pctTick });
    const line = p.getByTestId('rollcmp-line').first(), bb = await p.getByTestId('rollcmp-svg').boundingBox();
    const pt = await line.evaluate((e) => { const a = e.getAttribute('points').split(' ')[2].split(',').map(Number); return a; });
    await p.mouse.click(bb.x + pt[0], bb.y + pt[1]); await p.waitForTimeout(800);
    const marked = await p.locator('[data-testid=rollcmp-line][data-picked="1"]').count(), st = await p.locator('[data-area=status]').innerText().catch(() => '');
    check(`③ a line pressed → marked (${marked}) · status "${(st.match(/지금: [^\n]*/) ?? [''])[0]}"`, marked === 1 && /지금: /.test(st), { marked, st });
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(700);
    const prl = await p.getByTestId('rollcmp-picked').getAttribute('data-roll'), mk = await p.locator('[data-testid=rollcmp-line][data-picked="1"]').getAttribute('data-roll');
    await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(700);
    const rg = await p.getByTestId('rollcmp-result').getAttribute('data-groups'), rtx = await p.locator('[data-testid=rollcmp-r-row] > title').evaluateAll((l) => l.map((e) => e.textContent).join(' | ')); // (rc10 #25: the words in each group's balloon)
    check(`⑦ '선택 항목' — the roll pressed (${prl} = ${mk}) · '결과' groups ${rg} · "${rtx.slice(0, 90)}"`, !!prl && prl === mk && rg === '2' && /평균의 폭/.test(rtx), { prl, mk, rg, rtx });
    { // 능선 걸음 4 · 자리 6: [겹친 선 | 능선] — a row per curve · one scale ('↕') · a row pressed is the roll picked · back to 겹친 선
      const n0 = await p.getByTestId('rollcmp-line').count();
      await p.locator('section.core-win[data-kind=rollcmp] .core-win-tools [data-cmd="opt.rollcmp.stack"]').first().click(); await p.locator('[data-list="opt.rollcmp.stack"] [data-cmd="opt.rollcmp.stack.ridge"]').first().click();
      await p.waitForSelector('[data-testid=rollcmp-ridge]', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400);
      const rg2 = await p.evaluate(() => { const r = document.querySelector('[data-testid=rollcmp-ridge]'); return r ? { rows: r.querySelectorAll('[data-testid=ridge-row]').length, of: Number(r.getAttribute('data-of')), scale: !!r.querySelector('[data-testid=ridge-scale]') } : null; });
      await p.locator('[data-testid=ridge-row]').nth(1).locator('polyline').click({ force: true }); await p.waitForTimeout(400);
      const pk = await p.locator('[data-testid=ridge-row][data-picked="1"]').getAttribute('data-key').catch(() => null);
      await p.locator('section.core-win[data-kind=rollcmp] .core-win-tools [data-cmd="opt.rollcmp.stack"]').first().click(); await p.locator('[data-list="opt.rollcmp.stack"] [data-cmd="opt.rollcmp.stack.overlaid"]').first().click(); await p.waitForTimeout(500);
      const back = await p.getByTestId('rollcmp-line').count();
      check(`능선: ${rg2 ? `${rg2.rows} 줄 = 선 ${n0} · 자 ${rg2.scale}` : '없음'} · 줄 누름 → 고름 ${pk} · 겹친 선으로 돌아옴 ${back}`, !!rg2 && rg2.rows === Math.min(40, n0) && rg2.of === n0 && rg2.scale && !!pk && back === n0, { rg2, n0, pk, back }); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    // ⑤ 롤 비교 — two models of two equipment: one window, a block each, their colours, one scale · [같은 눈금] off → each its own
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    const m1 = eqs.nth(0).locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]'), m2 = eqs.nth(1).locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]');
    await m1.click(); await m2.click({ modifiers: [MOD] }); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollstats"]').first().click();
    await p.waitForSelector('[data-testid=rollstats-block] [data-testid=roll-stats]', { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1500);
    const stb = p.getByTestId('cards-body-stats'), blocks = await p.getByTestId('rollstats-block').evaluateAll((l) => l.map((e) => e.getAttribute('data-color')));
    const same1 = await stb.getAttribute('data-same');
    check(`⑤ 롤 비교 — two models of two equipment: one window · blocks ${blocks.length} (${blocks.join(' · ')}) · one scale (${same1})`, blocks.length === 2 && new Set(blocks).size === 2 && same1 === '1', { blocks, same1 });
    await p.locator('section.core-win[data-kind=rollstats] [data-cmd="opt.rollstats.samescale"]').first().click(); await p.waitForTimeout(800);
    const same2 = await stb.getAttribute('data-same');
    check(`⑥ [같은 눈금] off → each block its own scale (${same2})`, same2 === '0', { same2 });
    // ④ seven models → off with why
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    await p.locator('[role=treeitem][aria-level="1"]').first().locator('.core-fold').click().catch(() => {}); await p.waitForTimeout(300); // (folded back to the root)
    await p.locator('[role=treeitem][aria-level="1"]').first().locator('.core-fold').click().catch(() => {}); await p.waitForTimeout(500); // (open again — equipment only)
    for (let i = 0; i < 7; i++) { await eqs.nth(i).click(i ? { modifiers: [MOD] } : {}); await p.waitForTimeout(150); } // (seven equipment — seven models or more)
    await p.waitForTimeout(500);
    const btn = p.locator('.core-ribbon [data-cmd="open.rollcmp"]').first(), off = await btn.getAttribute('aria-disabled'), why = (await btn.getAttribute('data-tip-off')) ?? '';
    check(`④ seven equipment picked → the ribbon's 프로파일 비교 off (${off}) · why "${why.slice(0, 60)}"`, off === 'true' && /이 창은 6개까지/.test(why), { off, why });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 8 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
