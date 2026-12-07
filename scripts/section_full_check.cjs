// 검토 S7-134a: the 3D's '전체 표시 + 강조' draws every layer even when the group has a range (a zoom in 층 성분) — the range
// only marked (the outside faint) with a chip '층 범위 a ~ b · [범위로 보기] · [범위 풀기]'; '범위' draws the range only; back to
// '전체' — all again, 층 성분's zoom kept; [범위 풀기] — no range in the group (층 성분 too), the chip gone.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/section_full_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');

const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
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
    for (const k of ['barprof', 'bar3d']) { await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(3000); }
    const b3 = p.locator('[data-testid=bar3d-body]').first(), lpb = p.locator('[data-testid=barprof-body]').first();
    const st = async () => ({ section: await b3.getAttribute('data-section'), paint: Number(await b3.getAttribute('data-paint')), n: Number(await b3.getAttribute('data-layers')),
      marked: await b3.getAttribute('data-marked'), range: (await b3.getAttribute('data-range')) ?? '', lp: (await lpb.getAttribute('data-range')) ?? '', chip: await p.getByTestId('range-chip').count() });
    const s0 = await st();
    check(`at first: 전체 · all ${s0.n} layers drawn · no range · no chip (${JSON.stringify(s0)})`, s0.section === 'full' && s0.paint === s0.n && s0.n > 20 && !s0.range && !s0.chip, s0);
    // ① a zoom in 층 성분 → the 3D still draws all, marks the range, shows the chip
    const bb = await lpb.getByTestId('lp-body').boundingBox();
    await p.mouse.move(bb.x + bb.width * 0.3, bb.y + bb.height * 0.35); await p.mouse.down(); await p.mouse.move(bb.x + bb.width * 0.3, bb.y + bb.height * 0.6, { steps: 12 }); await p.mouse.up();
    await p.mouse.move(5, 1060); await p.waitForTimeout(1500);
    const s1 = await st();
    check(`① a zoom in 층 성분 (${s1.lp}) → 3D stays 전체 · draws all ${s1.paint}/${s1.n} · marks ${s1.marked} · the chip`, s1.section === 'full' && s1.paint === s1.n && s1.marked && s1.marked === s1.range && s1.lp && s1.chip === 1, s1);
    if (OUT) await shot(p, { path: `${OUT}/S7_134a_full_marked_d1920.png` });
    const [a, z] = (s1.range || '0-0').split('-').map(Number);
    // ② [범위로 보기] → '범위' · only the range
    await p.getByTestId('range-show').click(); await p.waitForTimeout(1200);
    const s2 = await st();
    check(`② [범위로 보기] → 범위 · draws ${s2.paint} (= ${z - a + 1}) · no chip`, s2.section === 'range' && s2.paint === z - a + 1 && s2.paint < s2.n && !s2.chip, s2);
    if (OUT) await shot(p, { path: `${OUT}/S7_134a_range_d1920.png` });
    // ③ back to '전체 표시 + 강조' (the tool line's 층 보기 ▾) → all again · 층 성분's zoom kept
    await p.locator('.core-win [data-cmd="opt.bar3d.section"]').first().click(); await p.waitForTimeout(400);
    await p.locator('[data-cmd="opt.bar3d.section.full"]').first().click(); await p.waitForTimeout(1200); // (the window's tool line — 층 보기 ▾)
    const s3 = await st();
    check(`③ 전체 again → all ${s3.paint}/${s3.n} · 층 성분's zoom kept (${s3.lp}) · the chip`, s3.section === 'full' && s3.paint === s3.n && s3.lp === s1.lp && s3.chip === 1, s3);
    // ④ [범위 풀기] → no range anywhere · the chip gone
    await p.getByTestId('range-clear').click(); await p.waitForTimeout(1200);
    const s4 = await st();
    check(`④ [범위 풀기] → no range in the 3D (${s4.range || '-'}) nor 층 성분 (${s4.lp || '-'}) · no chip · 전체`, !s4.range && !s4.lp && !s4.chip && s4.section === 'full' && s4.paint === s4.n, s4);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
