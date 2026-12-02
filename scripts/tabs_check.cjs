// rc5 #1 창과 탭 (S9a §3 · §6-4 · 검토 S7-63 §4): the tab row at the field's 1366 × 768 ① up to fourteen windows → the page never
// scrolls sideways · each tab 96 … 220 px · ◂ ▸ show when the row overflows, and move it ② the tab shown is always in
// sight ③ ▾ lists every window (a floating · a minimized one too) — a line pressed shows it ④ the middle button closes a
// tab ⑤ Alt + PageDown · PageUp — the next · previous window (the minimized skipped) ⑥ a tab's right press → the window's
// own lines (닫기 · 다른 창 모두 닫기 · 새 창으로 복제 …) · page errors 0.
// Usage: node scripts/tabs_check.cjs http://127.0.0.1:8071   (scratch — never the user's data set)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1366, height: 768 }, colorScheme: 'dark' })).newPage();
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
    const kinds = await p.locator('.core-ribbon [data-cmd^="open.roll"]').evaluateAll((l) => [...new Set(l.filter((e) => e.getAttribute('aria-disabled') !== 'true').map((e) => e.getAttribute('data-cmd').slice(5)))]);
    for (const k of kinds.slice(0, 14)) { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(500); }
    const st = await p.evaluate(() => {
      const r = document.querySelector('[data-area=tabs] [role=tablist]');
      return { page: document.scrollingElement.scrollWidth - window.innerWidth, over: r.scrollWidth > r.clientWidth + 1,
        widths: [...document.querySelectorAll('[data-area=tabs] [data-tab-win]')].map((e) => Math.round(e.getBoundingClientRect().width)),
        arrows: document.querySelectorAll('[data-cmd="tabs.left"], [data-cmd="tabs.right"]').length };
    });
    check(`① ${st.widths.length} tabs at 1366: the page does not scroll sideways (${st.page} px) · tabs ${Math.min(...st.widths)} … ${Math.max(...st.widths)} px · ◂ ▸ ${st.arrows} (row over: ${st.over})`,
      st.page <= 0 && st.widths.length >= 10 && st.over && st.widths.every((w) => w >= 95 && w <= 221) && st.arrows === 2, st);
    // ② the tab shown in sight: the first tab picked (◂ side), then the last
    const tabs = await p.locator('[data-area=tabs] [data-tab-win]').evaluateAll((l) => l.map((e) => e.getAttribute('data-tab-win')));
    const inSight = (id) => p.evaluate((x) => { const r = document.querySelector('[data-area=tabs] [role=tablist]').getBoundingClientRect(), t = document.querySelector(`[data-tab-win="${x}"]`).getBoundingClientRect(); return t.left >= r.left - 1 && t.right <= r.right + 1; }, id);
    if (st.over) { for (let i = 0; i < 12; i++) await p.locator('[data-cmd="tabs.left"]').click(); await p.waitForTimeout(600); }
    const leftBy = st.over ? await p.evaluate(() => document.querySelector('[data-area=tabs] [role=tablist]').scrollLeft) : 0;
    const leftOk = await inSight(tabs[0]);
    await p.locator('[data-cmd="tabs.list"]').click(); await p.waitForTimeout(200);
    await p.locator(`[data-win-line="${tabs[tabs.length - 1]}"]`).click(); await p.waitForTimeout(600);
    check(`② ◂ moves the row (the first tab in sight: ${leftOk}) · the last window picked from ▾ is in sight (${await inSight(tabs[tabs.length - 1])})`, leftOk && await inSight(tabs[tabs.length - 1]), { leftBy });
    // ③ ▾ lists a floating and a minimized one too
    await p.locator(`section.core-win[data-win="${tabs[tabs.length - 1]}"] [data-cmd="win.float"]`).click(); await p.waitForTimeout(400);
    await W.show(p, tabs[0]); await p.locator(`section.core-win[data-win="${tabs[0]}"] [data-cmd="win.min"]`).click(); await p.waitForTimeout(400);
    await p.locator('[data-cmd="tabs.list"]').click(); await p.waitForTimeout(200);
    const lines = await p.locator('[data-win-line]').evaluateAll((l) => l.map((e) => e.getAttribute('data-win-line')));
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check(`③ ▾ lists every window (${lines.length} = ${tabs.length}) — the floating and the minimized ones too`, lines.length === tabs.length && lines.includes(tabs[0]) && lines.includes(tabs[tabs.length - 1]), { lines, tabs });
    // ④ the middle button closes a tab
    const victim = tabs[2];
    await p.locator(`[data-area=tabs] [data-tab-win="${victim}"]`).click({ button: 'middle' }); await p.waitForTimeout(500);
    check(`④ the middle button closes a tab (${(await W.wins(p)).some((x) => x.id === victim) ? 'still there' : 'gone'})`, !(await W.wins(p)).some((x) => x.id === victim), null);
    // ⑤ Alt + PageDown · PageUp
    const order = (await W.wins(p)).filter((x) => x.at !== 'min').map((x) => x.id);
    await W.show(p, tabs[1]); await p.locator(`section.core-win[data-win="${tabs[1]}"] .core-win-name`).click(); await p.waitForTimeout(200);
    const act = () => p.evaluate(() => document.querySelector('section.core-win.active')?.getAttribute('data-win') ?? null);
    const a0 = await act();
    await p.keyboard.press('Alt+PageDown'); await p.waitForTimeout(500); const a1 = await act();
    await p.keyboard.press('Alt+PageUp'); await p.waitForTimeout(500); const a2 = await act();
    check(`⑤ Alt + PageDown → another window in use (${a1 !== a0}) · Alt + PageUp → back (${a2 === a0}) · never the minimized one (${a1 !== tabs[0]})`, !!a0 && !!a1 && a1 !== a0 && a2 === a0 && a1 !== tabs[0], { a0, a1, a2, order });
    // ⑥ a tab's right press → the window's own lines
    await p.locator(`[data-area=tabs] [data-tab-win="${tabs[1]}"]`).click({ button: 'right' }); await p.waitForTimeout(300);
    const ids = await p.locator('[data-testid=quick-menu] [data-cmd]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
    await p.keyboard.press('Escape');
    check(`⑥ a tab's right press → its lines (${ids.join(' · ')})`, ['win.closeIt', 'win.closeOthers', 'win.clone'].every((x) => ids.includes(x)), ids);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 6 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
