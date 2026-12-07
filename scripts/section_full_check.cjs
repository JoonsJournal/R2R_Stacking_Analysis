// 검토 S7-134a: the 3D's '전체 표시 + 강조' draws every layer even when the group has a range (a zoom in 층 성분) — the range
// only marked (the outside faint) with a chip '층 범위 a ~ b · [범위로 보기] · [범위 풀기]'; '범위' draws the range only; back to
// '전체' — all again, 층 성분's zoom kept; [범위 풀기] — no range in the group (층 성분 too), the chip gone; ⑤ a trend segment
// picked → marked, let go → as at first; 가 another bar · 라 a reload — the button and the drawing still agree (U-189).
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
    const zoom = async () => { const bb = await lpb.getByTestId('lp-body').boundingBox();
      await p.mouse.move(bb.x + bb.width * 0.3, bb.y + bb.height * 0.35); await p.mouse.down(); await p.mouse.move(bb.x + bb.width * 0.3, bb.y + bb.height * 0.6, { steps: 12 }); await p.mouse.up();
      await p.mouse.move(5, 1060); await p.waitForTimeout(1500); };
    await zoom();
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
    // ⑤ a trend segment picked on 층 성분's rail → the 3D stays 전체 · marks it · let go (Esc) → as at first
    const ks = await lpb.locator('[data-testid=rail-seg]').evaluateAll((es) => es.map((e) => Number(e.getAttribute('data-k1')) - Number(e.getAttribute('data-k0')) + 1));
    const part = ks.findIndex((w) => w < s0.n); console.log(`(rail segments: ${ks.length} · the first part-of-the-bar one: #${part})`); // (most span the whole bar — nothing to mark)
    const seg = lpb.locator('[data-testid=rail-seg]').nth(Math.max(0, part));
    if (part >= 0) {
      await seg.click({ force: true }); await p.waitForTimeout(1200); const s5 = await st();
      const ch = async () => lpb.locator('[data-testid=rail-seg][data-chosen="1"]').count();
      let presses = 0; while ((await ch()) && presses < 3) { await p.keyboard.press('Escape'); await p.waitForTimeout(1000); presses++; }
      const s5b = await st();
      console.log(`(said: Esc presses to let go of a part-of-the-bar segment: ${presses} — 2 in rc5 too; a whole-bar one takes 1 — NOW 12/7)`);
      check(`⑤ a segment picked (${s5.range}) → 전체 · all ${s5.paint}/${s5.n} · marked · chip; let go → no range · no chip`, s5.section === 'full' && s5.paint === s5.n && s5.marked && s5.chip === 1 && !s5b.range && !s5b.chip && s5b.paint === s5b.n, { s5, s5b });
    } else console.log('(⑤ said: this bar has no part-of-the-bar segment on the rail)');
    // 가 another bar (the next row) with a zoom → the 3D keeps 전체 and draws every layer of the new bar
    await zoom(); const g0 = await st();
    await p.locator('[role=treeitem][aria-level="5"]').nth(1).click(); await p.waitForTimeout(3500); const g1 = await st();
    check(`가 another bar (zoom ${g0.range} → ${g1.range || 'none'}) → 전체 · all ${g1.paint}/${g1.n} · chip only with a range`, g1.section === 'full' && g1.paint === g1.n && (g1.range ? g1.chip === 1 : !g1.chip), { g0, g1 });
    // 라 reload with a zoom → the button and the drawing still agree
    if (!g1.range) await zoom(); const l0 = await st();
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(6000); const l1 = await st();
    check(`라 after a reload: 전체 · all ${l1.paint}/${l1.n} · range ${l0.range} → ${l1.range || 'none'} · chip only with a range`, l1.section === 'full' && l1.paint === l1.n && (l1.range ? l1.marked === l1.range && l1.chip === 1 : !l1.chip), { l0, l1 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
