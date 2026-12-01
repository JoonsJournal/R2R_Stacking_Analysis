// 검토 S7-57b #4 (FEEDBACK_1201_롤 L3): a tool-row list with long names (프로파일 비교's 지수) — no line over the next,
// every line as tall as its words, the list inside the screen; at 1920 and 1366.
// Usage: node scripts/toollist_overlap_check.cjs http://127.0.0.1:8057 [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8057', OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const w of [1920, 1366]) {
      const p = await (await b.newContext({ viewport: { width: w, height: w === 1920 ? 1065 : 768 }, colorScheme: 'dark' })).newPage();
      p.on('pageerror', (e) => errors.push(String(e)));
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(700);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollcmp"]').first().click(); await p.waitForTimeout(3000);
      await p.locator('.core-win-tools [data-cmd="opt.rollcmp.metric"]').first().click(); await p.waitForTimeout(500);
      const m = await p.locator('[data-list="opt.rollcmp.metric"]').first().evaluate((el) => {
        const ls = [...el.querySelectorAll('.core-menu-line')].map((x) => ({ r: x.getBoundingClientRect(), t: x.querySelector('.core-grow') }));
        let over = 0, short = 0;
        ls.forEach((l, i) => { if (i && l.r.top < ls[i - 1].r.bottom - 0.5) over++; if (l.t && l.t.getBoundingClientRect().height > l.r.height + 0.5) short++; });
        const r = el.getBoundingClientRect();
        return { n: ls.length, over, short, bottom: Math.round(r.bottom), vh: innerHeight, scroll: el.scrollHeight > el.clientHeight };
      });
      if (OUT) await shot(p, { path: `${OUT}/S7_57b_L3_list_${w}.png` });
      check(`${w}: 지수 list ${m.n} lines · over the next ${m.over} · words taller than the line ${m.short} · bottom ${m.bottom} ≤ ${m.vh}${m.scroll ? ' (scrolls)' : ''}`, m.n > 10 && m.over === 0 && m.short === 0 && m.bottom <= m.vh, m);
      await p.context().close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
