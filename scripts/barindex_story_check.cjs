// 검토 S8-9a Q-1 (field 12/15b — '누르면 이 지수의 결론' showed nothing: the story is drawn in the detail pane's '결과' only):
// the 형상 지수 window on one bar · the detail pane closed · a card pressed → the pane open · its tab 결과 · the story of that
// index (data-story) · the card pressed (aria-pressed) · the tip says where ('상세 창') ① · pressed again → let go (the pane
// stays) ② · the table of several bars: a column head → the same ③ · 1366 ④. Then the sweep: every '누르면 …' tip in the Bar
// windows — what a press shows (a table, said).
// Usage: node scripts/barindex_story_check.cjs <base>   (the big copy)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
async function start(b, w, h) {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
  await W.closeAll(p);
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
  await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(600); await row(5, 0).click(); await p.waitForTimeout(400);
  return { p, row };
}
const closePane = async (p) => { if (await p.locator('[data-testid=detail]').count()) { await p.locator('[data-cmd="detail.close"]').first().click(); await p.waitForTimeout(300); } };
const pane = async (p) => ({ open: await p.locator('[data-testid=detail]').count(), tab: await p.locator('[data-testid=detail] [role=tab][aria-selected=true]').first().getAttribute('data-tab').catch(() => null),
  story: await p.getByTestId('barindex-result').first().getAttribute('data-story').catch(() => null), shown: await p.getByTestId('index-story').count() });
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const { p, row } = await start(b, 1920, 1080);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barindex"]').first().click();
    const body = p.getByTestId('barindex-body').last(); await body.getByTestId('card-tilt').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(1200);
    await closePane(p);
    { // ⑥ 검토 S8-9a Q-2: the overlap card — µm as the big number · '겹치는 면적 −x' (ppm under 0.1 %) · a 40 px picture · the tip's MD · CD
      const ov = body.getByTestId('card-overlap').first(), ar = ov.getByTestId('card-overlap-area').first();
      const q2 = { big: (await ov.locator('.v').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim(), area: (await ar.innerText().catch(() => '')).trim(), share: Number(await ar.getAttribute('data-share').catch(() => NaN)),
        pic: await ov.getByTestId('card-overlap-pic').count(), tip: (await ar.getAttribute('title').catch(() => '')) ?? '', fs: await ar.evaluate((e) => getComputedStyle(e).fontSize).catch(() => '') };
      const unitOk = Number.isFinite(q2.share) && (q2.share < 0.001 ? /ppm/.test(q2.area) : /%/.test(q2.area));
      check(`⑥ 겹침 손실 카드 '${q2.big}' · '${q2.area}' (${q2.fs}) · 그림 ${q2.pic} · 풍선 '${q2.tip.slice(0, 40)}…'`, /µm/.test(q2.big) && /겹치는 면적 −/.test(q2.area) && unitOk && q2.pic === 1 && /MD .* CD .* µm/.test(q2.tip), q2);
    }
    const card = body.getByTestId('card-tilt').first(), tip = await card.getAttribute('title');
    await card.click(); await p.waitForTimeout(1500);
    const a = await pane(p), pressed = await card.getAttribute('aria-pressed');
    check(`① 상세 창 닫힘 → 카드 누름 → 열림 ${a.open} · 탭 ${a.tab} · 풀이 ${a.story} (${a.shown}) · 눌림 ${pressed} · 풍선 '${(tip ?? '').split(' · ').pop()}'`, a.open === 1 && a.tab === 'result' && a.story === 'tilt' && a.shown >= 1 && pressed === 'true' && /상세 창/.test(tip ?? ''), a);
    await card.click(); await p.waitForTimeout(1000);
    const a2 = await pane(p);
    check(`② 다시 누름 → 풀림(풀이 '${a2.story}') · 상세 창 그대로(${a2.open})`, a2.open === 1 && !a2.story && (await card.getAttribute('aria-pressed')) === 'false', a2);
    // ③ several bars: the table's column head
    await W.closeAll(p); await closePane(p);
    await row(5, 0).click(); await row(5, 1).click({ modifiers: ['Shift'] }); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barindex"]').first().click();
    const many = p.getByTestId('barindex-many').last(); await many.waitFor({ timeout: 120000 }).catch(() => {}); await p.waitForTimeout(1200);
    const th = many.locator('th[data-story]').first(), thN = await th.count(), k3 = thN ? await th.getAttribute('data-story') : null;
    if (thN) { await closePane(p); await th.click(); await p.waitForTimeout(1500); }
    const a3 = await pane(p);
    check(`③ 여러 bar 의 표 — 열 머리(${k3}) 누름 → 열림 ${a3.open} · 탭 ${a3.tab} · 풀이 ${a3.story}`, thN > 0 && a3.open === 1 && a3.tab === 'result' && a3.story === k3, { thN, a3 });
    await p.context().close();
    // ④ 1366
    const q = await start(b, 1366, 768);
    await q.p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await q.p.locator('.core-ribbon [data-cmd="open.barindex"]').first().click();
    const qb = q.p.getByTestId('barindex-body').last(); await qb.getByTestId('card-overlap').first().waitFor({ timeout: 120000 }); await q.p.waitForTimeout(1000);
    await closePane(q.p); await qb.getByTestId('card-overlap').first().click(); await q.p.waitForTimeout(1500);
    const a4 = await pane(q.p);
    check(`④ 1366 — 겹침 손실 카드 → 열림 ${a4.open} · 탭 ${a4.tab} · 풀이 ${a4.story}`, a4.open === 1 && a4.tab === 'result' && a4.story === 'overlap', a4);
    // the sweep: '누르면 …' tips in the Bar windows — what a press shows
    const table = [];
    for (const k of ['barindex', 'barfpall', 'baroverlap', 'barprof', 'barcause', 'barconcl', 'barlayer', 'bar3d', 'fpchart']) {
      await W.closeAll(q.p).catch(() => {}); await closePane(q.p);
      await q.p.click('.core-ribbon-tabs [data-tab="tab.bar"]').catch(() => {}); const bt = q.p.locator(`.core-ribbon [data-cmd="open.${k}"]`);
      if (!(await bt.count())) { table.push([k, 0, '리본에 없음']); continue; }
      await bt.first().click(); await q.p.waitForTimeout(4500);
      const wn = q.p.locator('section.core-win').last();
      const tips = await wn.evaluate((w) => [...w.querySelectorAll('[title*="누르면"]')].map((e) => e.getAttribute('title').replace(/^.*?(누르면[^·—]*).*$/, '$1').trim()));
      const uniq = [...new Set(tips)];
      let said = '—';
      if (uniq.length) {
        const el = wn.locator(`[title*="${uniq[0].slice(0, 12)}"]`).first(), before = await wn.innerHTML();
        await el.click().catch(() => {}); await q.p.waitForTimeout(1200);
        const pp = await pane(q.p), after = await wn.innerHTML();
        said = pp.open ? `상세 창 '${pp.tab}' 탭` : after !== before ? '창 안이 바뀜' : '보이는 것 없음';
      }
      table.push([k, uniq.length, uniq.length ? `'${uniq[0]}' → ${said}` : '누르면 풍선 없음']);
    }
    console.log('| 창 | \'누르면\' 풍선 | 첫 풍선 → 누르면 |\n|---|---|---|\n' + table.map(([k, n, s]) => `| ${k} | ${n} | ${s} |`).join('\n'));
    check(`⑤ 훑기 Bar 창 ${table.length} — '보이는 것 없음' ${table.filter((x) => /보이는 것 없음/.test(x[2])).length}`, table.every((x) => !/보이는 것 없음/.test(x[2])), table);
    await q.p.context().close();
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 6 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
