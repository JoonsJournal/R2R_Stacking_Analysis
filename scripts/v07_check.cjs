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
    boardSay: document.querySelector('[data-testid=v07-board-say]')?.textContent ?? null,
    active: document.querySelectorAll('.core-win.active').length,
  }));

  try {
  const a = await page();
  check('the frame is the 2판 one (and not the App)', await a.evaluate(() => !!document.querySelector('[data-shell-frame=v07]') && !document.querySelector('nav.nav')));
  check('no window: the board says how to open one', (await state(a)).boardSay?.includes('열린 창이 없습니다'));
  check('the explorer shows the data set in use and its equipment (step 2 ②-a — scripts/tree_check.cjs)', (await a.locator('[role=tree] [role=treeitem][aria-level="2"]').count()) > 0);
  await a.fill('[data-testid=explorer-filter]', 'zzz-none');
  check('the explorer filter filters (only the root stays)', (await a.locator('[role=tree] [role=treeitem][aria-level="2"]').count()) === 0);
  await a.fill('[data-testid=explorer-filter]', '');

  for (let i = 0; i < 5; i++) { await a.click('[data-cmd="open.fprun"]'); await a.waitForTimeout(120); }
  let s = await state(a);
  check('five opens: board 1 full at 2 × 2, the fifth in a new board tab (said once)', s.tabs.length === 2 && s.tabs[1].startsWith('*') && s.wins === 1 && s.say?.includes('새 작업판'), s);
  check('the window just opened is the one in use', s.active === 1, s);
  check('nothing chosen: the board says it once, the window body stays quiet', s.boardSay?.includes('탐색기에서 선택하면') && (await a.locator('.core-win .core-say-line1').count()) === 0, s);

  await a.click('.core-board-tabs [role=tab] >> nth=0');
  await a.waitForTimeout(150);
  s = await state(a);
  check('board 1: four windows in 2 × 2', s.wins === 4 && s.layout === 'four', s);
  await a.click('[data-cmd="layout.one"]');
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
  check('?shell=new: the 1판 frame (not v07)', await n.evaluate(() => !document.querySelector('[data-shell-frame=v07]')));
  check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); } // a step that cannot be taken fails, and the results so far still print
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
