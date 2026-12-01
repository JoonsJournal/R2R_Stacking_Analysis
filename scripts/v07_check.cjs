// The 2판 frame, stage 4 step 2 ① (frame · board · window registry — `?shell=v07`): headless Chrome against a built
// app. Exit code 0 only when every check holds. Usage: NODE_PATH=frontend/node_modules node scripts/v07_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const page = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(800);
    return p;
  };
  const state = (p) => p.evaluate(() => ({
    wins: [...document.querySelectorAll('.core-board .core-win:not(.core-win-empty)')].length,
    tabs: [...document.querySelectorAll('.core-board-tabs [role=tab]')].map((x) => (x.getAttribute('aria-selected') === 'true' ? '*' : '') + x.textContent),
    layout: (document.querySelector('.core-board')?.className.match(/core-board-(one|two|four)/) ?? [])[1],
    say: document.querySelector('.core-say-float')?.textContent ?? null,
    boardSay: document.querySelector('[data-testid=board-say]')?.textContent ?? [...document.querySelectorAll('.core-win .core-say-line1')].map((x) => x.textContent).find((x) => x.includes('탐색기에서')) ?? null,
    active: document.querySelectorAll('.core-win.active').length,
  }));

  try {
  const a = await page();
  check('the frame is the 2판 one — core/app with the baro registration (and not the App)', await a.evaluate(() => !!document.querySelector('[data-shell-frame=baro]') && !document.querySelector('nav.nav')));
  check('no window: the board says how to open one', (await state(a)).boardSay?.includes('열린 창이 없습니다'));
  check('the explorer shows the data set in use and its equipment (step 2 ②-a — scripts/tree_check.cjs)', (await a.locator('[role=tree] [role=treeitem][aria-level="2"]').count()) > 0);
  await a.fill('[data-testid=explorer-filter]', 'zzz-none');
  check('the explorer filter filters (only the root stays)', (await a.locator('[role=tree] [role=treeitem][aria-level="2"]').count()) === 0);
  await a.fill('[data-testid=explorer-filter]', '');

  for (let i = 0; i < 5; i++) { await a.click('[data-cmd="open.fprun"]'); await a.waitForTimeout(120); }
  let s = await state(a);
  check('five opens: board 1 full at 2 × 2, the fifth in a new board tab (said once)', s.tabs.length === 2 && s.tabs[1].startsWith('*') && s.wins === 1 && s.say?.includes('새 작업판'), s);
  check('the window just opened is the one in use', s.active === 1, s);
  const says = await a.evaluate(() => [...document.querySelectorAll('.core-win:not(.core-win-empty)')].map((w) => ({ active: w.classList.contains('active'), say: w.querySelector('.core-say-line1')?.textContent ?? '' })));
  check('S4-8: nothing chosen — said once, in the window in use (the others show their name), never over a head', says.filter((x) => x.say.includes('탐색기에서 선택하면')).length === 1 && says.find((x) => x.active)?.say.includes('탐색기에서'), says);

  await a.click('.core-board-tabs [role=tab] >> nth=0');
  await a.waitForTimeout(150);
  s = await state(a);
  check('board 1: four windows in 2 × 2', s.wins === 4 && s.layout === 'four', s);
  await a.click('[data-cmd="arrange.none"]');
  await a.waitForTimeout(150);
  s = await state(a);
  check('shrink to one: no window hidden — three move to a new board (said)', s.wins === 1 && s.layout === 'one' && s.tabs.length === 3 && s.say?.includes('3개'), s);

  await a.click('.core-win:not(.core-win-empty) [data-cmd="win.close"]');
  await a.waitForTimeout(150);
  s = await state(a);
  check('✕ closes the window; its slot empties', s.wins === 0, s);
  check('⋯ is off with its reason (not a button that does nothing)', await a.locator('[data-cmd="win.more"]').count() === 0 || await a.evaluate(() => [...document.querySelectorAll('[data-cmd="win.more"]')].every((x) => x.getAttribute('aria-disabled') === 'true' && x.getAttribute('data-tip-off'))));

  // a reload alone (no other tab to catch up from): only this browser's storage can bring the boards back
  await a.click('.core-board-tabs [role=tab] >> nth=1');
  await a.click('[data-cmd="open.fprun"]'); await a.waitForTimeout(300);
  const alone = await state(a);
  await a.reload({ waitUntil: 'networkidle' }); await a.waitForTimeout(800);
  const reloaded = await state(a);
  check('a reload with no other tab restores the boards and windows from storage (no waiting)', reloaded.tabs.length === alone.tabs.length && reloaded.tabs.length === 3, { alone, reloaded });

  // a second tab of the same browser follows (the bus)
  const b2 = await page();
  const before = (await state(b2)).tabs.length;
  await a.click('.core-board-tabs [role=tab] >> nth=1');
  await a.click('[data-cmd="open.fprun"]');
  await a.waitForTimeout(600);
  const winsA = await a.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('anda.baro.ws1.win.') && !k.includes('.opt') && !k.includes('.view')).length);
  check('this browser keeps the windows under anda.baro.ws1 (never r2r.*)', winsA > 0 && await a.evaluate(() => !Object.keys(localStorage).some((k) => k.startsWith('r2r.') && k !== 'r2r.shell')), winsA);
  // the boards are each tab's own (a frame each — ARCH_요약 #1); what every tab shares follows by the bus: the theme
  const themeOf = (p) => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--surface-0').trim());
  const t0 = await themeOf(b2);
  await a.click('.core-merged-right [data-cmd="theme"]'); await a.waitForTimeout(500);
  const t1 = await themeOf(b2);
  check('another tab follows an act (bus): the theme switched in one tab switches the other', t0 && t1 && t0 !== t1, { t0, t1 });
  check('the boards stay each tab\'s own', (await state(b2)).tabs.length === before, before);

  // the frame value: ?shell=new brings the 1판 frame back; the door of the old frame does not send to v07
  const n = await ctx.newPage();
  await n.goto(`${BASE}/?shell=new`, { waitUntil: 'networkidle' }); await n.waitForTimeout(800);
  check('?shell=new: the 1판 frame (not v07)', await n.evaluate(() => !document.querySelector('[data-shell-frame=baro]')));

  // S4-6: a duplicated tab copies the tab's id (sessionStorage) — it must take a new id, keep its own boards, and both hear
  const idA = await a.evaluate(() => sessionStorage.getItem('anda.baro.win'));
  const dup = await ctx.newPage();
  await dup.addInitScript((id) => { try { sessionStorage.setItem('anda.baro.win', id); } catch { /* */ } }, idA);
  dup.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  await dup.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await dup.waitForTimeout(1500);
  const idDup = await dup.evaluate(() => sessionStorage.getItem('anda.baro.win'));
  check('S4-6: the duplicated tab took a new id (the first keeps its own)', idDup && idA && idDup !== idA && (await a.evaluate(() => sessionStorage.getItem('anda.baro.win'))) === idA, { idA, idDup });
  const tabsA = (await state(a)).tabs.length, tabsDup = (await state(dup)).tabs.length;
  check('S4-6: the duplicate starts with a copy of the boards (same count), its own from then on', tabsDup === tabsA, { tabsA, tabsDup });
  await dup.click('.core-rbtn[data-cmd="board.add"]'); await dup.waitForTimeout(400);
  check('S4-6: a board added in the duplicate does not appear in the first', (await state(a)).tabs.length === tabsA && (await state(dup)).tabs.length === tabsA + 1, { a: (await state(a)).tabs.length, dup: (await state(dup)).tabs.length });
  const themeOf2 = (p) => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--surface-0').trim());
  const d0 = await themeOf2(a);
  await dup.click('.core-merged-right [data-cmd="theme"]'); await dup.waitForTimeout(500);
  check('S4-6: the two hear each other (the theme switched in the duplicate switches the first)', (await themeOf2(a)) !== d0, { d0 });
  // a reload of the same tab is the same window: its id stays, nothing is copied (the old page's channel closed first)
  const boardsBefore = (await state(a)).tabs.length;
  await a.reload({ waitUntil: 'networkidle' }); await a.waitForTimeout(1500);
  check('S4-6: a reload keeps the id and does not copy the boards', (await a.evaluate(() => sessionStorage.getItem('anda.baro.win'))) === idA && (await state(a)).tabs.length === boardsBefore,
    { idAfter: await a.evaluate(() => sessionStorage.getItem('anda.baro.win')), boardsBefore, after: (await state(a)).tabs.length });
  // S4-5 · ARCH_05 6.7: keys through the command list — Ctrl (⌘) + . toggles the detail pane; not while typing; the
  // ribbon's tooltip names the key from the same list; Ctrl + A never selects the page's text
  const hasDetail = () => a.locator('.core-detail').count();
  const d1 = await hasDetail();
  await a.locator('.core-win').first().click().catch(() => a.mouse.click(900, 500)); await a.keyboard.press('Meta+.'); await a.waitForTimeout(200);
  const d2 = await hasDetail();
  await a.keyboard.press('Control+.'); await a.waitForTimeout(200);
  const d3 = await hasDetail();
  check('S4-5: Ctrl (⌘) + . toggles the detail pane — from the key map', d2 !== d1 && d3 === d1, { d1, d2, d3 });
  await a.focus('[data-testid=explorer-filter]'); await a.keyboard.press('Meta+.'); await a.waitForTimeout(200);
  check('S4-5: a text field keeps its keys (no toggle while typing)', (await hasDetail()) === d1);
  await a.mouse.click(900, 600); await a.keyboard.press('Meta+a'); await a.waitForTimeout(100);
  check('B-23: Ctrl + A outside the tree selects no page text', await a.evaluate(() => String(window.getSelection()).length === 0));
  check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); } // a step that cannot be taken fails, and the results so far still print
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
