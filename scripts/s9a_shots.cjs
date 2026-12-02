// 검토 S7-69 §2-1 — rc5 #1 창과 탭의 사진(어둡게 · 알림 없이): ① 탭 넷 ② 떠 있는 창 둘(하나는 탭 위) ③ 내린 줄 ④ 바둑판 ·
// 좌우 · 상하 ⑤ 1366 에서 탭이 넘칠 때(◂ ▸ ▾ — 목록을 연 채) ⑥ 옛 작업판에서 옮겨 온 첫 화면 ⑦ 단추 셋(탭의 창 ▁ ❐ ✕ ·
// 떠 있는 창 ▁ ☐ ✕ — ② 에 함께). Every shot through shot_guard (no forbidden names). The said line is let go first.
// Usage: node scripts/s9a_shots.cjs http://127.0.0.1:8071 <outDir>   (scratch — never the user's data set)
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071', OUT = process.argv[3];
if (!OUT) { console.log('usage: s9a_shots.cjs <base> <outDir>'); process.exit(2); }
const errors = [], made = [];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const quiet = async (p) => { await p.evaluate(() => { for (const x of document.querySelectorAll('[data-testid=say-line]')) x.style.visibility = 'hidden'; }); await p.mouse.move(5, 1000); await p.waitForTimeout(400); };
  const snap = async (p, name) => { await quiet(p); await shot(p, { path: `${OUT}/${name}` }); made.push(name); };
  const start = async (w, h, ctxOpt = {}) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: 'dark', ...ctxOpt });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    return { ctx, p };
  };
  const pickTwo = async (p) => {
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    if ((await row(2, 0).getAttribute('aria-expanded')) !== 'true') { await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
    if ((await row(3, 0).getAttribute('aria-expanded')) !== 'true') { await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
  };
  const go = async (p) => {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(900);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(500); }
  };
  const open = async (p, k) => { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(800); };
  try {
    { // ① ② ③ ④ ⑦ at 1920
      const { ctx, p } = await start(1920, 1065);
      await go(p); await W.closeAll(p); await W.arrange(p, 'none').catch(() => {}); await pickTwo(p);
      for (const k of ['rollsum', 'rollstats', 'rolltrend', 'rollcmp']) await open(p, k);
      await W.show(p, (await W.wins(p))[1].id); await p.waitForTimeout(3000);
      await snap(p, 'S9a_tabs_four_d1920.png');
      const ws = await W.wins(p);
      await W.show(p, ws[2].id); await p.locator(`section.core-win[data-win="${ws[2].id}"] [data-cmd="win.float"]`).click(); await p.waitForTimeout(500);
      await W.show(p, ws[3].id); await p.locator(`section.core-win[data-win="${ws[3].id}"] [data-cmd="win.float"]`).click(); await p.waitForTimeout(500);
      const f2 = p.locator(`[data-float-win="${ws[3].id}"] .core-win-name`), hb = await f2.boundingBox();
      await p.mouse.move(hb.x + 4, hb.y + 6); await p.mouse.down(); await p.mouse.move(hb.x + 520, hb.y + 260, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(3000);
      await snap(p, 'S9a_float_two_d1920.png');
      await p.locator(`section.core-win[data-win="${ws[2].id}"] [data-cmd="win.min"]`).click(); await p.waitForTimeout(400);
      await p.locator(`section.core-win[data-win="${ws[3].id}"] [data-cmd="win.min"]`).click(); await p.waitForTimeout(1500);
      await snap(p, 'S9a_mins_d1920.png');
      for (const id of [ws[2].id, ws[3].id]) { await p.locator(`[data-area=mins] [data-min-win="${id}"] [data-cmd="win.restore"]`).click(); await p.waitForTimeout(300); await p.locator(`section.core-win[data-win="${id}"] [data-cmd="win.tab"]`).click(); await p.waitForTimeout(300); }
      for (const how of ['tile', 'side', 'stack']) { await W.arrange(p, how); await p.waitForTimeout(3500); await snap(p, `S9a_arrange_${how}_d1920.png`); }
      // (S7-71 §2 c: the ▾ list — every window with its place: 배열 · 떠 있음 · 내림 · 탭)
      await W.arrange(p, 'tile'); await p.waitForTimeout(1500);
      const arr = (await W.drawn(p)).filter((x) => x.arr).map((x) => x.id);
      await p.locator(`section.core-win[data-win="${arr[3]}"] [data-cmd="win.min"]`).click(); await p.waitForTimeout(400);
      await p.locator(`section.core-win[data-win="${arr[2]}"] .core-win-name`).click({ button: 'right' }); await p.waitForTimeout(200);
      await p.keyboard.press('Escape'); await quiet(p);
      await p.locator('[data-cmd="tabs.list"]').click(); await p.waitForTimeout(400);
      await shot(p, { path: `${OUT}/S9a_list_states_d1920.png` }); made.push('S9a_list_states_d1920.png');
      await p.keyboard.press('Escape');
      await W.arrange(p, 'none'); await ctx.close();
    }
    { // ⑤ 1366: overflow, the list open
      const { ctx, p } = await start(1366, 768);
      await go(p); await W.closeAll(p); await W.arrange(p, 'none').catch(() => {}); await pickTwo(p);
      const kinds = await p.locator('.core-ribbon [data-cmd^="open.roll"]').evaluateAll((l) => [...new Set(l.filter((e) => e.getAttribute('aria-disabled') !== 'true').map((e) => e.getAttribute('data-cmd').slice(5)))]);
      for (const k of kinds.slice(0, 13)) await open(p, k);
      await p.waitForTimeout(2500); await snap(p, 'S9a_tabs_over_d1366.png');
      await quiet(p); await p.locator('[data-cmd="tabs.list"]').click(); await p.waitForTimeout(400);
      await shot(p, { path: `${OUT}/S9a_tabs_list_d1366.png` }); made.push('S9a_tabs_list_d1366.png');
      await ctx.close();
    }
    { // ⑥ the first screen after an rc4 workspace (two boards — the one in use 좌우)
      const ME = 'shots1', H = `h${ME}`, T = 1700000000000;
      const head = (kind, board, slot) => ({ kind, group: 'g1', binding: { set: 'follow', pick: 'all' }, place: { host: H, board, slot: String(slot) } });
      const seed = { 'win.wa': head('rollsum', 'b1', 0), 'win.wb': head('rollstats', 'b1', 1), 'win.wc': head('rolltrend', 'b2', 0),
        [`host.${H}.boards`]: { active: 'b1', list: [{ id: 'b1', layout: 'two', slots: ['wa', 'wb', null, null] }, { id: 'b2', layout: 'one', slots: ['wc', null, null, null] }] } };
      const { ctx, p } = await start(1920, 1065);
      await ctx.addInitScript(({ me, seed, t }) => {
        if (sessionStorage.getItem('anda.baro.win')) return; sessionStorage.setItem('anda.baro.win', me);
        for (const k of Object.keys(localStorage)) if (k.startsWith('anda.baro.ws')) localStorage.removeItem(k);
        let i = 0; for (const [k, v] of Object.entries(seed)) localStorage.setItem(`anda.baro.ws1.${k}`, JSON.stringify({ at: t + ++i, by: me, value: v }));
      }, { me: ME, seed, t: T });
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      await pickTwo(p); await p.waitForTimeout(3500);
      await shot(p, { path: `${OUT}/S9a_migrated_first_d1920.png` }); made.push('S9a_migrated_first_d1920.png'); // (its one line kept — it is what this shot shows)
      await ctx.close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`shots ${made.length}: ${made.join(' · ')}`);
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(made.length === 10 && !errors.length ? 0 : 1);
})();
