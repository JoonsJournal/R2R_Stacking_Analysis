// 검토 S7-56b §1-3 (FEEDBACK_1201 B4 — rc8 의 '형상 · 핵심 지수'): 형상 지수 — ① several bars, 보기 자동: the table (as before) ·
// ② 보기 → 카드 (the tool row's button · its list): rc8's cards, an index a card, the U-140 line above · ③ a card pressed: its 결론
// in the detail pane's '결과' tab (NOTE_1201b — rc8 IndexStory, from the window's data set) · ✕ closes it · no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/barindex_cards_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => { errors.push(String(x).slice(0, 200)); if (process.env.DBG) console.log('PAGEERR', String(x.stack ?? x).slice(0, 900)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barindex"]').click();
    const body = p.getByTestId('barindex-body').first(), win = p.locator('section.core-win:has([data-testid=barindex-body])').first();
    await body.locator('[data-testid=barindex-many]').waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
    check(`① several bars · 자동: the table (bars ${await body.locator('[data-testid=barindex-many]').getAttribute('data-bars')}) · no cards`, !(await body.locator('[data-testid=barindex-cards]').count()), {});
    await win.locator('button', { hasText: /자동\(bar 하나 = 카드\)|^카드$|^표$/ }).first().click(); await p.waitForTimeout(300);
    await p.locator('[role=menuitem], [role=menuitemradio], [role=option]', { hasText: /^카드$/ }).first().click(); await p.waitForTimeout(1500);
    await body.locator('[data-testid=barindex-cards] [data-testid^=card-]').first().waitFor({ timeout: 30000 });
    const cards = await body.locator('[data-testid=barindex-cards] [data-testid^=card-]:not([data-testid=card-usual])').count(), line = (await body.getByTestId('barindex-labels').textContent().catch(() => '')) ?? '';
    check(`② 보기 → 카드: cards ${cards} · the U-140 line "${line.slice(0, 40)}" · the table hidden ${!(await body.locator('[data-testid=barindex-many]').count())}`, cards >= 4 && line.length > 0 && !(await body.locator('[data-testid=barindex-many]').count()), { cards, line });
    if (process.env.DBG) await p.screenshot({ path: '/private/tmp/claude-501/-Users-dongjoonlee-Developer-R2R-Stacking-Analysis/ce02a7fb-5841-41df-a3d1-1ff95c38c2a2/scratchpad/dbg_cards.png' });
    if (process.env.DBG) console.log('cards', JSON.stringify(await body.locator('[data-testid^=card-]').evaluateAll((es) => es.map((e) => [e.getAttribute('data-testid'), e.tagName, e.getBoundingClientRect().height]))));
    await body.locator('[data-testid=card-bow]').click(); await p.waitForTimeout(400);
    await p.keyboard.press('Control+.'); await p.waitForTimeout(400); if (!(await p.getByTestId('detail').count())) { await p.keyboard.press('Control+.'); await p.waitForTimeout(400); }
    await p.locator('[role=tab][id=dtab-result], [role=tab][data-tab=result]').first().click(); await p.waitForTimeout(800);
    const sbody = p.getByTestId('detail-part-result');
    await sbody.locator('[data-testid=index-story-sentence]').waitFor({ timeout: 30000 }).catch(() => {});
    const inBody = await body.locator('[data-testid=index-story]').count();
    const sentence = ((await sbody.locator('[data-testid=index-story-sentence]').textContent().catch(() => '')) ?? '').trim();
    await p.waitForTimeout(6500); // (S7-58 §2-4: the line '고름을 … 바꿈' gone before the picture)
    if (OUT) await shot(p, { path: `${OUT}/S7_56b_barindex_cards_d1920.png` });
    await sbody.locator('[data-testid=index-story] button[aria-label="결론 닫기"]').click(); await p.waitForTimeout(400);
    const closed = !(await sbody.locator('[data-testid=index-story]').count());
    check(`③ the 휨 card pressed: its 결론 in the '결과' tab "${sentence.slice(0, 50)}" (in the body ${inBody}) · ✕ closed ${closed}`, sentence.length > 5 && closed && inBody === 0, { sentence, closed, inBody });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
