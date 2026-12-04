// rc6 '성분 바탕' 걸음 3 (걸음 0 §4-1 · §6 ⑥ · 물음 ④ (가)): with the 성분 바탕 on, a Bar window opens above a bar — ① a model
// picked in the explorer → 리본 › Bar 분석 › 층 상세 is on · the window draws the model's representative bar · its head line says so ·
// the explorer's pick stays the model ② three rolls picked → three windows, a bar each (rolls 2 ~ 4: a window each) ③ the
// representative answer asked once (no request per window — a network count) · page errors 0. GROUP=EQ077|CM03.
// Needs a server whose bases are made (rc6 · partsbase.ON). Usage: [GROUP=…] node … <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], GROUP = process.env.GROUP || 'EQ077|CM03';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const reps = []; p.on('request', (r) => { if (/\/api\/eqview\/base\/rep/.test(r.url())) reps.push(r.url()); });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const [eq, model] = GROUP.split('|');
    const g = await p.evaluate(async (grp) => {
      const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
      return (await (await fetch(`/api/eqview/base/rep?dataset=${d}`)).json()).groups[grp];
    }, GROUP);
    if (!g?.bar) throw new Error(`no representative for ${GROUP} (${g?.why})`);
    await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().click(); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(300);
    const cmd = p.locator('.core-ribbon [data-cmd="open.barlayer"]').first();
    const off = await cmd.getAttribute('aria-disabled');
    await cmd.click({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(4000);
    const uid = await p.getByTestId('barlayer-body').first().getAttribute('data-uid').catch(() => null);
    const line = (await p.getByTestId('rep-line').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const picked = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).map((x) => x.split('\n')[0]);
    const foot = (await p.locator('.core-explorer-foot').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(`① ${GROUP} picked → 층 상세 on (${off !== 'true'}) · the window on ${uid?.split('|')[3]} (the representative ${g.bar.label}) · "${line.slice(0, 50)}" · the explorer's pick ${picked.join(',')}`,
      off !== 'true' && uid === g.bar.uid && /대표 bar/.test(line) && picked.length === 1 && picked[0].startsWith(model), { off, uid, want: g.bar.uid, line, picked });
    check(`① the explorer's foot: "${foot.slice(0, 70)}" (the representative in the line — the explorer not opened to it)`, foot.includes(`대표 bar: ${String(g.bar.roll ?? '').split('@')[0]} · ${g.bar.label}`), { foot, bar: g.bar });
    await W.closeAll(p);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().locator('.core-fold').click(); await p.waitForTimeout(1200);
    await p.click('[data-cmd="explorer.unpick"]'); await p.waitForTimeout(200); // (a row inside the pick moves only the current one — rule #28)
    const rr = p.locator('[role=treeitem][aria-level="4"]');
    await rr.nth(0).click(); await rr.nth(1).click({ modifiers: ['Meta'] }); await rr.nth(2).click({ modifiers: ['Meta'] }); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(300);
    await cmd.click({ timeout: 5000 }).catch(() => {}); await p.waitForTimeout(6000);
    const ws = (await W.wins(p)).filter((x) => x.kind === 'barlayer');
    check(`② three rolls → ${ws.length} windows of 층 상세 (a window each roll)`, ws.length === 3, { ws });
    check(`③ the representative answer asked ${reps.length - 1} time(s) by the app — once, when the data set came (no request per window)`, reps.length - 1 <= 1, { reps: reps.length }); // (one of them is this script's own)
    // ④ (걸음 3b) a group whose shape splits: the line off, its reason said (the tooltip) — no window
    const sp = await p.evaluate(async () => {
      const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
      const gs = (await (await fetch(`/api/eqview/base/rep?dataset=${d}`)).json()).groups;
      return Object.keys(gs).find((k) => gs[k].why === 'split') ?? null;
    });
    if (sp) {
      const [se, sm] = sp.split('|');
      await W.closeAll(p);
      await p.getByPlaceholder('이름으로 거르기').fill(se); await p.waitForTimeout(800);
      await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(500);
      await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: sm }).first().click(); await p.waitForTimeout(800);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(300);
      const off4 = await cmd.getAttribute('aria-disabled'), why4 = (await cmd.getAttribute('data-tip-off')) ?? '';
      check(`④ ${sp} (split) → 층 상세 off (${off4}) · "${why4}"`, off4 === 'true' && /두 갈래/.test(why4), { off4, why4 });
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length >= 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
