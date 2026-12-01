// 검토 S7-56b §1-1 (FEEDBACK_1201 B10 · B11 · B12 — rc8 에 있던 것을 되살림): the 3D window — ① the tool row's ⟳ · ⟲ turn the view
// 90° (the front corners change · ⟲ back) as the keys E · Q · ② '성분: … ▾' (rc8's CompPicker): one component → the drawn bar's
// largest deviation changes · 추세 (the trend segments asked — the wait note goes) changes it again · [전체] → as measured ·
// ③ 층 보기 [단면 | 범위] (the tool row's button · its list): 범위 shows its two ends · a new low end → the group's layer range · no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/bar3d_restore_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click();
    await p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 }); await p.waitForTimeout(1500);
    const body = p.getByTestId('bar3d-body').first(), win = p.locator('section.core-win:has([data-testid=bar3d-body])').first();
    const at = (k) => body.getAttribute(`data-${k}`);
    // ① ⟳ · ⟲
    const f0 = await at('front'); await win.locator('[data-cmd="bar3d.rotr"]').first().click(); await p.waitForTimeout(1500);
    const f1 = await at('front'); await win.locator('[data-cmd="bar3d.rotl"]').first().click(); await p.waitForTimeout(1500); const f2 = await at('front');
    check(`① tool row ⟳ · ⟲: front ${f0} → ⟳ ${f1} → ⟲ ${f2}`, !!f0 && f1 !== f0 && f2 === f0, { f0, f1, f2 });
    // ② the component view
    const d0 = await at('dev');
    await body.locator('[data-testid=comp3d] summary').click(); await p.waitForTimeout(400);
    if (process.env.DBG) { console.log('open', JSON.stringify(await body.locator('[data-testid=comp3d]').evaluate((e) => [e.open, getComputedStyle(e.querySelector('.menu-pop')).display, getComputedStyle(e.querySelector('.menu-pop')).position, e.querySelector('[data-testid=comp3d-translation]').getBoundingClientRect().toJSON(), document.elementFromPoint(e.getBoundingClientRect().x + 5, e.getBoundingClientRect().y + 5)?.className]))); await p.screenshot({ path: '/private/tmp/claude-501/-Users-dongjoonlee-Developer-R2R-Stacking-Analysis/ce02a7fb-5841-41df-a3d1-1ff95c38c2a2/scratchpad/dbg_comp.png' }); }
    await body.locator('[data-testid=comp3d-translation]').check(); await p.waitForTimeout(800);
    const d1 = await at('dev'), c1 = await at('comp');
    await body.locator('[data-testid=comp3d-part-trend]').click();
    await p.waitForFunction(() => !document.querySelector('[data-testid=comp3d-wait]'), null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(800);
    const d2 = await at('dev'), waitGone = !(await body.locator('[data-testid=comp3d-wait]').count());
    if (OUT) await shot(p, { path: `${OUT}/S7_56b_3d_comp_d1920.png` });
    await body.locator('[data-testid=comp3d-all]').click(); await p.waitForTimeout(800); const d3 = await at('dev');
    check(`② 성분: dev ${d0} → 이동 ${d1} (comp ${c1}) → 추세 ${d2} (segments in ${waitGone}) → [전체] ${d3}`, d1 !== d0 && c1 === 'translation' && d2 !== d1 && waitGone && d3 === d0, { d0, d1, d2, d3, c1 });
    // ③ 층 보기 — the tool row's one button and its list (as a person does)
    const pick = async (word) => { await win.locator('button', { hasText: /전체 표시 \+ 강조|단면|범위/ }).first().click(); await p.waitForTimeout(300);
      await p.locator('[role=menuitem], [role=menuitemradio], [role=option]', { hasText: word }).first().click(); await p.waitForTimeout(600); };
    await pick('단면'); const s1 = await at('section');
    await pick('범위');
    const s2 = await at('section'), ends = await body.locator('[data-testid=section-range] input').count();
    const lo = body.locator('[data-testid=section-lo]'); await lo.fill('100'); await lo.press('Tab'); await p.waitForTimeout(800);
    const r = await at('range');
    if (OUT) await shot(p, { path: `${OUT}/S7_56b_3d_range_d1920.png` });
    check(`③ 층 보기: 단면 → ${s1} · 범위 → ${s2} (ends ${ends}) · low end 100 → the group's range ${r}`, s1 === 'section' && s2 === 'range' && ends === 2 && !!r && Number(r.split('-')[0]) > 0, { s1, s2, ends, r });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
