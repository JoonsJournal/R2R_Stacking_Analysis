// The 2판 explorer's tree, stage 4 step 2 ②-a (UI_07 — the E-numbers): headless Chrome against a built app
// (`?shell=v07`). Exit code 0 only when every check holds. On macOS a Ctrl-click is the context click, so "add" is
// pressed with Meta here (the app takes either — the field's Windows uses Ctrl).
// Usage: NODE_PATH=frontend/node_modules node scripts/tree_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const open = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    return p;
  };
  const rows = (p) => p.evaluate(() => [...document.querySelectorAll('[role=treeitem]')].map((x) => ({
    level: Number(x.getAttribute('aria-level')), text: x.querySelector('.core-row-label')?.textContent ?? '', open: x.getAttribute('aria-expanded'),
    picked: x.classList.contains('picked'), cur: x.classList.contains('cur'), dim: x.classList.contains('dim'), key: x.getAttribute('data-key'),
  })));
  const members = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => /\.set\./.test(k)).flatMap((k) => (JSON.parse(localStorage.getItem(k)).value?.members ?? []).map((m) => m.id)));
  const row = (p, level, n) => p.locator(`[role=treeitem][aria-level="${level}"]`).nth(n);
  try {
    const a = await open();
    let r = await rows(a);
    check('E-7: the data set in use opens first, its equipment shown', r[0]?.level === 1 && r[0]?.open === 'true' && r[1]?.level === 2, r.slice(0, 3));
    await a.evaluate(() => { const t = document.querySelector('[role=tree]'); t.scrollTop = t.scrollHeight; }); await a.waitForTimeout(200);
    const bottom = await rows(a);
    check('Q8: the other data sets are rows below the tree, dimmed', bottom.filter((x) => x.level === 1 && x.dim).length > 0, bottom.filter((x) => x.level === 1).length);
    await a.evaluate(() => { document.querySelector('[role=tree]').scrollTop = 0; }); await a.waitForTimeout(200);
    check('E-63 · a11y: tree · multiselectable · level · expanded', await a.evaluate(() => { const t = document.querySelector('[role=tree]'); return t?.getAttribute('aria-multiselectable') === 'true' && !!document.querySelector('[role=treeitem][aria-level][aria-expanded]'); }));

    // open the first equipment and its model, then a roll (its bars come on opening — E-9)
    await row(a, 2, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    await row(a, 4, 0).locator('.core-fold').click();
    const loading = await a.locator('.core-row-note', { hasText: '읽는 중' }).count();
    await a.waitForTimeout(800);
    r = await rows(a);
    check('E-9: a roll opened reads its bars (a loading row while asked)', r.some((x) => x.level === 5), { loading, bars: r.filter((x) => x.level === 5).length });
    const total = Number(await a.getAttribute('[data-testid=tree]', 'data-rows'));
    check('E-15: only the rows in view are drawn', total > 0 && r.length < total, { drawn: r.length, total });
    await row(a, 4, 0).locator('.core-fold').click(); await a.waitForTimeout(200); // close it again (its bars push the others out of view)

    // a failed read says why and is asked again (E-10)
    let fail = true;
    await a.route('**/api/explorer/bars**', (route) => (fail ? route.fulfill({ status: 500, body: 'x' }) : route.continue()));
    await row(a, 4, 1).locator('.core-fold').click(); await a.waitForTimeout(500);
    check('E-10: a failed read shows why and [다시 읽기]', (await a.locator('[data-testid=tree-failed]').count()) === 1 && (await a.locator('[data-testid=tree-failed]').textContent()).includes('500'));
    fail = false;
    await a.locator('[data-testid=tree-failed] button').click(); await a.waitForTimeout(800);
    check('E-10: [다시 읽기] asks again and the bars come', (await a.locator('[data-testid=tree-failed]').count()) === 0);
    await a.unroute('**/api/explorer/bars**');
    await row(a, 4, 1).locator('.core-fold').click(); await a.waitForTimeout(200); // close it (keep the tree short for the clicks)

    // choosing: click = replace · Meta = add · Shift = from the anchor · Meta + Shift = add the range (E-41 ~ E-43 · Q4)
    await row(a, 4, 0).click(); await a.waitForTimeout(200);
    check('E-41: a click chooses that row (and it is the current one)', (await members(a)).length === 1 && (await rows(a)).find((x) => x.level === 4 && x.picked && x.cur));
    await row(a, 4, 2).click({ modifiers: ['Meta'] }); await a.waitForTimeout(200);
    check('E-42: Meta/Ctrl adds', (await members(a)).length === 2, await members(a));
    await row(a, 4, 1).click(); await a.waitForTimeout(200); // anchor = roll 2
    await row(a, 4, 3).click({ modifiers: ['Shift'] }); await a.waitForTimeout(200);
    const m1 = await members(a);
    check('E-43: Shift runs from the anchor (the row pressed last) — rolls 2 ~ 4', m1.length === 3, m1);
    await row(a, 4, 0).click(); await a.waitForTimeout(200); // anchor roll 1, only it chosen
    await row(a, 3, 0).click({ modifiers: ['Meta'] }); await a.waitForTimeout(200); // a model row added (another level)
    await row(a, 4, 3).click(); await a.waitForTimeout(200); // anchor = roll 4 (U-195: the explorer's plain click is always that one — inside the chosen model too)
    const inside = await members(a);
    check('E-41 (U-195): a click inside what is chosen chooses that row alone', inside.length === 1 && inside[0].split('|').length === 3, inside);

    // the keyboard (UI_02 2.3 · UI_07 E-45 ~ E-50): ↑ ↓ move and choose · Shift widens · Space toggles · Esc never empties
    await a.locator('[role=tree]').focus();
    await a.keyboard.press('ArrowUp'); await a.waitForTimeout(200);
    const up = await members(a);
    const focused = await a.evaluate(() => { const r = document.querySelector('.core-row.focus'); return r && { key: r.getAttribute('data-key'), cur: r.classList.contains('cur') }; });
    // (the one click rule: the roll is inside the chosen model, so only the current one moves — #28 — as with the mouse)
    check('E-45 (U-195): ↑ moves the focus and chooses that row alone (the keys as the click)', focused?.cur && up.length === 1, { up, focused });
    await a.keyboard.press('Shift+ArrowDown'); await a.waitForTimeout(200);
    const widened = await members(a);
    check('E-45: Shift + ↓ widens from the anchor (a range of rolls replaces)', widened.length === 2 && widened.every((m) => m.split('|').length === 3), widened);
    await a.keyboard.press('Space'); await a.waitForTimeout(200);
    const afterSpace = (await members(a)).length;
    check('E-47: Space takes the focused row out', afterSpace === 1, afterSpace);
    await a.keyboard.press('Space'); await a.waitForTimeout(200);
    check('E-47: Space again adds it back', (await members(a)).length === 2, await members(a));
    await a.keyboard.press('Escape'); await a.waitForTimeout(150); await a.keyboard.press('Escape'); await a.waitForTimeout(150);
    check('E-49: Esc steps back but never empties what is chosen', (await members(a)).length === 2, await members(a));
    const focusedOpenBefore = await a.evaluate(() => document.querySelector('.core-row.focus')?.getAttribute('aria-expanded'));
    await a.keyboard.press('ArrowLeft'); await a.waitForTimeout(150);
    check('E-44: ← closes the focused open row (or goes to its parent)', await a.evaluate(() => !!document.querySelector('.core-row.focus')), focusedOpenBefore);

    // the open rows are this frame's, kept per data set (Q3): a reload finds them
    const openKeys = (await rows(a)).filter((x) => x.open === 'true').map((x) => x.key);
    await a.reload({ waitUntil: 'networkidle' }); await a.waitForTimeout(1200);
    const openAfter = (await rows(a)).filter((x) => x.open === 'true').map((x) => x.key);
    check('E-20 · Q3: open rows come back after a reload', openKeys.length > 1 && openKeys.every((k) => openAfter.includes(k)), { openKeys, openAfter });

    // another tab chooses a roll: this tab follows — opens its path and shows it (E-17 · E-54)
    await a.evaluate(() => { const t = document.querySelector('[role=tree]'); if (t) t.scrollTop = 0; });
    const c = await open();
    await row(c, 2, 1).locator('.core-fold').click(); await c.waitForTimeout(300);
    await row(c, 3, 0).locator('.core-fold').click(); await c.waitForTimeout(300);
    const target = await row(c, 4, 0).getAttribute('data-key');
    await row(c, 4, 0).click(); await c.waitForTimeout(700);
    const seen = await a.evaluate((k) => { const el = document.querySelector(`[role=treeitem][data-key="${CSS.escape(k)}"]`); if (!el) return null; const t = document.querySelector('[role=tree]').getBoundingClientRect(); const r = el.getBoundingClientRect(); return { cur: el.classList.contains('cur'), inView: r.top >= t.top && r.bottom <= t.bottom }; }, target);
    check('E-54: a roll chosen in another tab is opened to and shown here', seen?.cur && seen?.inView, seen);
    await c.close();

    // the name filter keeps the path to what matches (rolls · up)
    const rollName = (await rows(a)).find((x) => x.level === 4)?.text;
    await a.fill('[data-testid=explorer-filter]', rollName ?? 'none'); await a.waitForTimeout(300);
    const fr = await rows(a);
    check('E-30: the name filter keeps the roll and its path', fr.filter((x) => x.level === 4).every((x) => x.text.includes(rollName)) && fr.some((x) => x.level === 4), fr.filter((x) => x.level >= 2).map((x) => x.text));
    await a.fill('[data-testid=explorer-filter]', ''); await a.waitForTimeout(200);

    // another data set (Q8 · #33): the tree goes to it, what is chosen empties (said), the windows stay
    await a.click('[data-cmd="open.fprun"]'); await a.waitForTimeout(300);
    const winsBefore = await a.locator('.core-board .core-win:not(.core-win-empty)').count();
    const chosen = (await members(a)).length;
    await a.evaluate(() => { const t = document.querySelector('[role=tree]'); t.scrollTop = t.scrollHeight; }); await a.waitForTimeout(200);
    await a.locator('[role=treeitem].dim').first().click(); await a.waitForTimeout(1200);
    const after = await rows(a);
    check('Q8: another data set — its tree first, what was chosen empties (said), windows stay',
      after[0]?.level === 1 && !after[0].dim && (await members(a)).length === 0 && (await a.locator('.core-board .core-win:not(.core-win-empty)').count()) === winsBefore
        && (chosen === 0 || (await a.locator('.core-say-float').textContent()).includes('비움')), { chosen, first: after[0] });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
