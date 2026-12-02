// rc5 #1 창과 탭 (S9a §6-4 — board_place_check 를 갈음 · 검토 S7-63 §4): ① three analyses → three tabs, one drawn ·
// ② the same analysis again → no new window (U-172 ②) ③ a tab dragged before another → the order ④ ❐ → a floating window
// over the tab (both drawn) · its head dragged → moved · its corner → sized ⑤ ▁ → the minimized row · pressed → back
// ⑥ a tab dragged down into the main area → floating there ⑦ ☐ (a double click on the head) → a tab again ⑧ a reload →
// the same tabs · order · floating place ⑨ (before ⑧) the window in use is always a drawn one · page errors 0.
// Usage: node scripts/place_check.cjs http://127.0.0.1:8071 [outDir]   (scratch — never the user's data set)
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071', OUT = process.argv[3];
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
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    const open = async (k) => W.opened(p, async () => { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); }, 4000);
    const a = await open('rollsum'), bb = await open('rollstats'), c = await open('rolltrend');
    const tabs = async () => (await W.wins(p)).filter((x) => x.at === 'tab').map((x) => x.id);
    check(`① three analyses → three tabs (${(await tabs()).length}) · one drawn (${(await W.drawn(p)).length})`, (await tabs()).length === 3 && (await W.drawn(p)).length === 1, await W.wins(p));
    const again = await open('rollsum');
    const sel = await p.locator('[data-area=tabs] [aria-selected=true]').getAttribute('data-tab-win');
    check(`② 롤 요약 again → no new window (${again ?? 'none'}) · its tab shown (${sel === a})`, !again && sel === a, { again, sel, a });
    // ③ drag c before a
    const tb = async (id) => p.locator(`[data-area=tabs] [data-tab-win="${id}"]`).boundingBox();
    const ca = await tb(c), aa = await tb(a);
    await p.mouse.move(ca.x + 30, ca.y + ca.height / 2); await p.mouse.down(); await p.mouse.move(ca.x - 40, ca.y + ca.height / 2, { steps: 6 }); await p.mouse.move(aa.x + 10, aa.y + aa.height / 2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
    check(`③ a tab dragged before the first → order ${JSON.stringify((await tabs()).map((x) => [a, bb, c].indexOf(x)))}`, JSON.stringify(await tabs()) === JSON.stringify([c, a, bb]), await tabs());
    // ④ ❐ on the shown one (a) — floats; the tab row shows a neighbour, both drawn
    await W.show(p, a); await p.locator(`section.core-win[data-win="${a}"] [data-cmd="win.float"]`).click(); await p.waitForTimeout(600);
    const d4 = await W.drawn(p);
    check(`④ ❐ → a floating window over the tab shown (drawn ${d4.map((x) => x.at).join(' · ')})`, d4.length === 2 && d4.some((x) => x.id === a && x.at === 'float'), d4);
    const fb = p.locator(`[data-float-win="${a}"]`), r0 = await fb.boundingBox();
    const head = await p.locator(`[data-float-win="${a}"] .core-win-name`).boundingBox();
    await p.mouse.move(head.x + 4, head.y + 6); await p.mouse.down(); await p.mouse.move(head.x + 104, head.y + 66, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
    const r1 = await fb.boundingBox();
    await p.mouse.move(r1.x + r1.width - 3, r1.y + r1.height - 3); await p.mouse.down(); await p.mouse.move(r1.x + r1.width - 123, r1.y + r1.height - 83, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
    const r2 = await fb.boundingBox();
    check(`  moved by its head (${Math.round(r1.x - r0.x)}, ${Math.round(r1.y - r0.y)}) · sized by its corner (${Math.round(r2.width - r1.width)}, ${Math.round(r2.height - r1.height)})`,
      Math.abs(r1.x - r0.x - 100) < 3 && Math.abs(r1.y - r0.y - 60) < 3 && Math.abs(r2.width - r1.width + 120) < 3 && Math.abs(r2.height - r1.height + 80) < 3, { r0, r1, r2 });
    // ④b 반쪽 맞춤 (S9a §8-6): the head let go at the main area's right edge — the right half
    const mb = await p.locator('main.core-main').boundingBox(), hh = await p.locator(`[data-float-win="${a}"] .core-win-name`).boundingBox();
    await p.mouse.move(hh.x + 4, hh.y + 6); await p.mouse.down(); await p.mouse.move(mb.x + mb.width - 4, hh.y + 40, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(400);
    const hf = await fb.boundingBox();
    check(`④b 반쪽 맞춤: let go at the right edge → the right half (${Math.round(hf.x - mb.x)} · ${Math.round(hf.width)} of ${Math.round(mb.width)} px)`, Math.abs(hf.x - (mb.x + mb.width / 2)) < 4 && Math.abs(hf.width - mb.width / 2) < 4, { hf, mb });
    // (back to a small box for the rest)
    const hh2 = await p.locator(`[data-float-win="${a}"] .core-win-name`).boundingBox();
    await p.mouse.move(hh2.x + 4, hh2.y + 6); await p.mouse.down(); await p.mouse.move(r2.x + 4, r2.y + 6, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
    if (OUT) await shot(p, { path: `${OUT}/S9a_place_float_d1920.png` });
    // ⑤ ▁ → minimized row · back
    const rb = await fb.boundingBox();
    await p.locator(`section.core-win[data-win="${a}"] [data-cmd="win.min"]`).click(); await p.waitForTimeout(400);
    const m5 = await p.locator(`[data-area=mins] [data-min-win="${a}"]`).count(), d5 = (await W.drawn(p)).length;
    await p.locator(`[data-area=mins] [data-min-win="${a}"] [data-cmd="win.restore"]`).click(); await p.waitForTimeout(500);
    const r5 = await fb.boundingBox();
    check(`⑤ ▁ → the minimized row (${m5}) · drawn ${d5} · pressed → floating again at its place (${Math.round(r5?.x ?? -1)} = ${Math.round(rb.x)})`, m5 === 1 && d5 === 1 && !!r5 && Math.abs(r5.x - rb.x) < 2 && Math.abs(r5.width - rb.width) < 2, { m5, d5, r5, rb });
    // ⑥ the tab shown dragged down into the main area → floats there
    const shownNow = await p.locator('[data-area=tabs] [aria-selected=true]').getAttribute('data-tab-win');
    const st = await tb(shownNow);
    await p.mouse.move(st.x + 30, st.y + st.height / 2); await p.mouse.down(); await p.mouse.move(st.x + 60, st.y + 120, { steps: 6 }); await p.mouse.move(st.x + 300, st.y + 300, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
    const d6 = await W.drawn(p);
    check(`⑥ a tab dragged down into the main area → floating (${d6.filter((x) => x.at === 'float').length} floating · tabs ${(await tabs()).length})`, d6.some((x) => x.id === shownNow && x.at === 'float') && (await tabs()).length === 1, d6);
    // ⑦ a double click on its head → a tab again
    const h7 = await p.locator(`[data-float-win="${shownNow}"] .core-win-name`).boundingBox();
    await p.mouse.dblclick(h7.x + 4, h7.y + 6); await p.waitForTimeout(500);
    check(`⑦ a double click on a floating head → a tab again (tabs ${(await tabs()).length})`, (await tabs()).length === 2 && !(await p.locator(`[data-float-win="${shownNow}"]`).count()), await W.wins(p));
    // ⑨ the window in use is a drawn one
    const focused = await p.evaluate(() => document.querySelector('section.core-win.active')?.getAttribute('data-win') ?? null);
    check(`⑨ the window in use (after ④ ~ ⑦) is a drawn one (${focused ? 'yes' : 'none'})`, !!focused, { focused });
    // ⑧ reload: the same
    const before = { wins: await W.wins(p), rect: await fb.boundingBox() };
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const after = { wins: await W.wins(p), rect: await p.locator(`[data-float-win="${a}"]`).boundingBox() };
    check(`⑧ a reload → the same windows · order · floating place (${JSON.stringify(after.wins.map((x) => x.at))})`, JSON.stringify(before.wins) === JSON.stringify(after.wins) && !!after.rect && Math.abs(after.rect.x - before.rect.x) < 2, { before, after });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 11 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
