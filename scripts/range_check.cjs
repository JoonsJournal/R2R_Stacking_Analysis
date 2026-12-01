// 7단계 차례 0 — 검토 S7-13 §2 · G6 조건 ⑦: the layer range is the group's, one value — a drag in 층 성분 · FP 모두 · FP 차트
// gives the same range to all four Bar windows (3D 보기 draws only those layers); 층 성분's quick menu '전체 보기' (rc8's own
// menu's line — 2-5 물음 ③) lets it go everywhere; a right press outside the range lets it go too (rc8's rule).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/range_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3];
const K = ['bar3d', 'barprof', 'barfpall', 'fpchart'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(1200); await p.locator('[role=treeitem][aria-level="5"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
    for (const k of K) { await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(2500); }
    await p.waitForTimeout(3000);
    const body = (k) => p.locator(`[data-testid=${k}-body]`).first();
    const ranges = async () => { const o = {}; for (const k of K) o[k] = (await body(k).getAttribute('data-range')) ?? ''; return o; };
    const same = (r) => K.every((k) => r[k] && r[k] === r[K[0]]);
    const none = (r) => K.every((k) => !r[k]);
    const drawn = async () => (await body('bar3d').screenshot()).toString('base64'); // (the 3D's picture — the pointer away)
    const drag = async (k, f0, f1, horiz) => {
      const host = k === 'barprof' ? body(k).getByTestId('lp-body') : body(k);
      const bb = await host.boundingBox();
      const x0 = horiz ? bb.x + bb.width * f0 : bb.x + bb.width * 0.3, y0 = horiz ? bb.y + bb.height * 0.5 : bb.y + bb.height * f0;
      const x1 = horiz ? bb.x + bb.width * f1 : x0, y1 = horiz ? y0 : bb.y + bb.height * f1;
      await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps: 12 }); await p.mouse.up(); await p.mouse.move(5, 1060); await p.waitForTimeout(1500);
    };
    const r0 = await ranges(), d0 = await drawn();
    check(`no range at first (${JSON.stringify(r0)})`, none(r0), r0);
    // ── a drag in 층 성분 → the four the same · the 3D draws fewer layers ──
    await drag('barprof', 0.35, 0.6, false);
    const r1 = await ranges(), d1 = await drawn();
    check(`a drag in 층 성분 → one range in all four (${r1.barprof}) · the 3D's picture changed (${d1 !== d0})`, same(r1) && d1 !== d0, { r1 });
    if (OUT) await shot(p, { path: `${OUT}/S7_13_range_d1920_four.png` });
    // ── 층 성분's menu inside the range: 전체 보기 on → pressed: no range anywhere ──
    const lp = await body('barprof').getByTestId('lp-body').boundingBox();
    await p.mouse.click(lp.x + lp.width * 0.3, lp.y + lp.height * 0.47, { button: 'right' }); await p.waitForTimeout(500);
    const full = p.locator('[data-testid=quick-menu] [data-cmd="barprof.full"]');
    const hasFull = await full.count(), offFull = hasFull ? await full.getAttribute('aria-disabled') : 'none';
    if (hasFull && offFull == null) { await full.click(); await p.waitForTimeout(1200); } else await p.keyboard.press('Escape');
    const r2 = await ranges();
    check(`층 성분's menu inside the range: 전체 보기 (${hasFull} · off ${offFull}) → no range in any (${JSON.stringify(r2)})`, hasFull === 1 && offFull == null && none(r2), { r2 });
    // ── the other way: a drag in FP 차트 · then FP 모두 → the four the same ──
    // (FP 차트 · FP 모두 — rc8's way: a drag picks a span, then its button makes it the range)
    const span = async (svg, button) => { const g = await svg.boundingBox();
      await p.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.3); await p.mouse.down(); await p.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.6, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
      await button.click(); await p.mouse.move(5, 1060); await p.waitForTimeout(1500); };
    await span(body('fpchart').locator('[data-testid=fp-chart-x] svg').first(), body('fpchart').locator('[data-testid=fp-sel-range]'));
    const r3 = await ranges();
    check(`a drag in FP 차트 → one range in all four (${r3.fpchart})`, same(r3), r3);
    await p.mouse.click(lp.x + lp.width * 0.3, lp.y + lp.height * 0.98, { button: 'right' }); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(800);
    const r4 = await ranges();
    console.log(`(said: a right press in 층 성분 outside the range (rc8 lets it go): ${JSON.stringify(r4)})`);
    await span(body('barfpall').locator('[data-testid=fp-all-col] svg').first(), body('barfpall').locator('[data-testid=fpall-sel] button').first());
    const r5 = await ranges();
    check(`a drag in FP 모두 → one range in all four (${r5.barfpall})`, same(r5), r5);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
