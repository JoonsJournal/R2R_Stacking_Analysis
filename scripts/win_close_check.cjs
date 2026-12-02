// rc5 #1 창과 탭 (S9a §1-2 · §6-4 — board_close_check 를 갈음 · 검토 S7-63 §4): ① two models of two equipments → FP 연속
// 차트 opens two windows side by side, each bound to its own kept set, both in one new sync group ② one closed → its set
// goes, the group stays (the other uses it) ③ the other closed → its set and the group go too (nothing left behind — what
// closing a 작업판 did) · the explorer's group stays ④ ✕ says one line with [되돌리기] → the window back (its set too)
// ⑤ 다른 창 모두 닫기 (a tab's menu) → one left · [되돌리기] → all back ⑥ another browser window of the same workspace sees
// the close · a reload there does not bring the window back · page errors 0.
// Usage: node scripts/win_close_check.cjs http://127.0.0.1:8071   (scratch — EQ001 · EQ002 of two models)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
// the workspace's live keys in this browser (shape 2): sets · groups · windows
const keys = (p) => p.evaluate(() => {
  const out = { sets: [], groups: [], wins: [] };
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i); const m = /^anda\.baro\.ws2\.(.*)$/.exec(k ?? ''); if (!m) continue;
    let r; try { r = JSON.parse(localStorage.getItem(k)); } catch { continue; }
    if (!r || r.gone) continue;
    const key = m[1];
    if (/^set\.[^.]+$/.test(key)) out.sets.push(key.slice(4));
    else if (/^group\.[^.]+\./.test(key)) { const g = key.split('.')[1]; if (!out.groups.includes(g)) out.groups.push(g); } // (a group's any key — its target · view · positions)
    else if (/^win\.[^.]+$/.test(key)) out.wins.push(key.slice(4));
  }
  return out;
});
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n), box = p.locator('.core-explorer input').first();
    await box.fill('EQ001'); await p.waitForTimeout(500); await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click(); await p.waitForTimeout(300);
    await box.fill('EQ002'); await p.waitForTimeout(500); await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click({ modifiers: [MOD] }); await p.waitForTimeout(300);
    await box.fill(''); await p.waitForTimeout(300);
    const k0 = await keys(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await p.waitForTimeout(1500);
    const d1 = await W.drawn(p), k1 = await keys(p);
    const newSets = k1.sets.filter((x) => !k0.sets.includes(x)), newGroups = k1.groups.filter((x) => !k0.groups.includes(x));
    check(`① two models · two equipments → FP 연속 차트 side by side (${d1.length} drawn · ${d1.filter((x) => x.arr).length} arranged) · ${newSets.length} sets · ${newGroups.length} group with keys (a group gets keys when a view value is kept — the unit test covers its sweep)`, d1.length === 2 && d1.every((x) => x.arr) && newSets.length === 2, { d1, k0, k1 });
    // ② one closed
    await p.locator(`section.core-win[data-win="${d1[0].id}"] [data-cmd="win.close"]`).click(); await p.waitForTimeout(500);
    const k2 = await keys(p);
    check(`② one closed → its set goes (${newSets.filter((x) => k2.sets.includes(x)).length} of 2 left) · the group stays (${newGroups.every((g) => k2.groups.includes(g))})`, newSets.filter((x) => k2.sets.includes(x)).length === 1 && newGroups.every((g) => k2.groups.includes(g)), { k2 });
    // ④ [되돌리기] → back
    const say = await p.locator('[data-testid=say-line]').innerText().catch(() => '');
    await p.locator('[data-testid=say-line] button').click(); await p.waitForTimeout(600);
    const k4 = await keys(p), d4 = await W.drawn(p);
    check(`④ ✕ said "${say.split('\n')[0]}" + [되돌리기] → the window back (${d4.length} drawn) · its set back (${newSets.every((x) => k4.sets.includes(x))})`, /닫았/.test(say) && d4.length === 2 && newSets.every((x) => k4.sets.includes(x)), { say, d4, k4 });
    // ③ both closed
    for (const x of d4) { await p.locator(`section.core-win[data-win="${x.id}"] [data-cmd="win.close"]`).click(); await p.waitForTimeout(400); }
    const k3 = await keys(p);
    check(`③ both closed → their sets and the group go (sets ${newSets.filter((x) => k3.sets.includes(x)).length} · group ${newGroups.filter((g) => k3.groups.includes(g)).length}) · the explorer's group stays (${k0.groups.every((g) => k3.groups.includes(g))})`,
      newSets.every((x) => !k3.sets.includes(x)) && newGroups.every((g) => !k3.groups.includes(g)) && k0.groups.every((g) => k3.groups.includes(g)), { k0, k3 });
    // ⑤ 다른 창 모두 닫기 (the pick is two models — each analysis opens split in two by the same groups: six windows in rows)
    for (const k of ['rollsum', 'rollstats', 'rolltrend']) { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(600); }
    const all5 = await W.wins(p);
    { const h = p.locator(`section.core-win[data-win="${all5[1].id}"] .core-win-name`); // (rc5 #2: the same split three times — rows of an arrangement, no tabs: the head's menu)
      if (await h.count()) await h.click({ button: 'right' }); else await p.locator(`[data-area=tabs] [data-tab-win="${all5[1].id}"]`).click({ button: 'right' }); }
    await p.waitForTimeout(300);
    await p.locator('[data-testid=quick-menu] [data-cmd="win.closeOthers"]').first().click(); await p.waitForTimeout(500);
    const left = await W.wins(p);
    await p.locator('[data-testid=say-line] button').click(); await p.waitForTimeout(600);
    const back = await W.wins(p);
    check(`⑤ 다른 창 모두 닫기 → ${left.length} left (${left[0]?.id === all5[1].id}) · [되돌리기] → ${back.length}`, left.length === 1 && left[0].id === all5[1].id && back.length === all5.length, { all5, left, back });
    // ⑥ another browser window
    const q = await ctx.newPage(); q.on('pageerror', (e) => errors.push(`(2nd) ${String(e).slice(0, 160)}`));
    await q.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1200);
    const gone = back[0].id;
    await p.locator(`[data-area=tabs] [data-tab-win="${gone}"] [data-cmd="win.close"], section.core-win[data-win="${gone}"] [data-cmd="win.close"]`).first().click(); await p.waitForTimeout(1500);
    const inP = (await W.wins(p)).some((x) => x.id === gone);
    await q.reload({ waitUntil: 'networkidle' }); await q.waitForTimeout(1500);
    await p.waitForTimeout(800);
    const inP2 = (await W.wins(p)).some((x) => x.id === gone);
    const k6 = await keys(q);
    check(`⑥ closed here · another browser window reloaded → the window stays closed (here ${inP2 ? 'back!' : 'gone'} · kept ${k6.wins.includes(gone) ? 'yes!' : 'no'})`, !inP && !inP2 && !k6.wins.includes(gone), { inP, inP2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 6 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
