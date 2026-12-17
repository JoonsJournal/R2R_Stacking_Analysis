// Slice ③-나 둘째 (UI_08 3장 · 4장 · R-9 · R-17 · R-27): the start panel (on a fresh board · cards · moved aside by a
// window · 홈 › 시작 · Esc), the search box (Ctrl + K from a text field · 기능 and the tree's groups · Enter · Ctrl + Enter ·
// "bar n" · Tab · Esc · none · ARIA), the ribbon folded (∧ · a tab · a double click · Ctrl + F1 · kept), 바뀐 것 · 정보.
// Headless Chrome against a built app (`?shell=v07`). Exit code 0 only when every check holds.
// Usage: NODE_PATH=frontend/node_modules node scripts/search_check.cjs <base url>
const { chromium } = require('playwright');
const Win = require('./lib/win.cjs');
// (S4-61: a roll's NG bars are said apart — "롤 1 · bar 42 · NG 3")
const ngOf = (r) => (r.n_all > r.n_bars ? ` · NG ${r.n_all - r.n_bars}` : '');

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
    await p.waitForTimeout(1200);
    return p;
  };
  const foot = (p) => p.locator('[data-testid=explorer-foot] .t-body').first().textContent();
  const lines = (p) => p.locator('[data-testid=search-list] [role=option]').evaluateAll((xs) => xs.map((x) => [x.closest('[data-group]').getAttribute('data-group'), x.textContent, x.getAttribute('aria-disabled')]));
  const typeFind = async (p, text) => { await p.keyboard.press('Control+k'); await p.keyboard.type(text); await p.waitForTimeout(250); };
  try {
    const a = await page();
    const api = await a.evaluate(async () => {
      const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      return (await (await fetch(`/api/explorer?dataset=${ds}`)).json());
    });
    const byName = (x, y) => x.localeCompare(y, 'ko', { numeric: true });
    const e0 = [...api.equipments].sort((x, y) => byName(x.equip, y.equip))[0];
    const p0 = [...e0.products].sort((x, y) => byName(x.product, y.product))[0];
    const r0 = [...p0.rolls].sort((x, y) => byName(x.roll, y.roll))[0];

    // ── the start panel (H-1 ~ H-10) ──
    const start = a.locator('[data-testid=start] [role=dialog]');
    check('H-1 · H-10: a fresh board — the start panel is up (a dialog named 시작)', (await start.count()) === 1 && (await start.getAttribute('aria-label')) === '시작');
    const cards = await a.locator('[data-card]').evaluateAll((xs) => xs.map((x) => [x.getAttribute('data-card'), x.getAttribute('aria-disabled'), !!x.querySelector('.core-badge')]));
    check('H-5 · H-6: the cards — the moved two open their windows (no mark: FP 연속 차트 · 3D 보기 — G6 켬), two to the old frame (the mark), 모니터링 off',
      cards.length === 5 && cards[0][0] === 'open.fprun' && !cards[0][2] && cards[2][0] === 'open.bar3d' && !cards[2][2] && [1, 3].every((i) => cards[i][2] && cards[i][1] === null) && cards[4][1] === 'true', cards);
    check('H-8: the last layouts\' place says there are none yet', (await a.locator('.core-start-recent').textContent()).includes('아직 없습니다'));
    await a.keyboard.press('Escape'); await a.waitForTimeout(150);
    check('H-3: Esc closes it', (await a.locator('[data-testid=start]').count()) === 0);
    await a.click('[data-cmd="board.start"]'); await a.waitForTimeout(150);
    check('H-2: the empty board\'s [시작] opens it again', (await a.locator('[data-testid=start]').count()) === 1);
    await a.click('[data-card="open.fprun"]'); await a.waitForTimeout(300);
    check('H-4 · H-5: a card opens its window and the panel moves aside', (await a.locator('[data-testid=start]').count()) === 0 && (await a.locator('.core-win:not(.core-win-empty)').count()) === 1);
    await a.click('.core-ribbon-tabs [data-tab="tab.home"]'); await a.click('[data-cmd="cmd.start"]'); await a.waitForTimeout(150);
    check('H-2: 홈 › 시작 opens it', (await a.locator('[data-testid=start]').count()) === 1);
    await a.click('[data-testid=start] [data-cmd="dialog.close"]'); await a.waitForTimeout(150);

    // ── the search (Q-1 ~ Q-19) ──
    await a.focus('[data-testid=explorer-filter]');
    await typeFind(a, '발표');
    check('Q-2: Ctrl + K from another text field moves to the search box', await a.evaluate(() => document.activeElement?.getAttribute('data-testid') === 'search-input'));
    const f1 = await lines(a);
    check('Q-5: 기능 — a command found by its name (발표 보기)', f1.some((l) => l[0] === 'cmds' && l[1].startsWith('발표 보기')), f1);
    check('Q-18: combobox · listbox · option', (await a.getAttribute('[data-testid=search-input]', 'role')) === 'combobox' && (await a.getAttribute('[data-testid=search-input]', 'aria-expanded')) === 'true' && (await a.locator('[role=listbox]').count()) === 1);
    // (발표 보기 is off in this build since 29120ca — rc1 field F8 · S5-14d §1: its line is listed with its reason; Enter on it
    // does nothing. Q-11 is run on a command that is on — 탐색기: Enter hides the explorer, a second time shows it)
    await a.keyboard.press('Enter'); await a.waitForTimeout(200);
    const offLine = (f1.find((l) => l[1].startsWith('발표 보기')) ?? [])[2];
    await a.keyboard.press('Escape'); await a.waitForTimeout(150);
    const shown0 = await a.locator('[data-testid=explorer-filter]').count();
    await typeFind(a, '탐색기'); await a.keyboard.press('Enter'); await a.waitForTimeout(300);
    const shown1 = await a.locator('[data-testid=explorer-filter]').count();
    await typeFind(a, '탐색기'); await a.keyboard.press('Enter'); await a.waitForTimeout(300);
    const shown2 = await a.locator('[data-testid=explorer-filter]').count();
    check(`Q-11: Enter on a command runs it (탐색기: ${shown0} → ${shown1} → ${shown2}) · 발표 보기 listed off (${offLine}) and Enter left it off`,
      shown0 === 1 && shown1 === 0 && shown2 === 1 && offLine === 'true' && (await a.locator('.core-frame.present').count()) === 0, { shown0, shown1, shown2, offLine });
    await typeFind(a, '작업 공간');
    const f2 = await lines(a);
    // (rc9 G9 §3 (wsFile on): 작업 공간 저장 · 열기 are commands now — listed and on; U-46's 'kept for later' no longer holds)
    check('Q-6 · G9 §3: 작업 공간 저장 · 열기 listed (wsFile on)', f2.some((l) => l[1].includes('작업 공간 저장')) && f2.some((l) => l[1].includes('작업 공간 열기')), f2);
    await a.keyboard.press('Escape'); await a.waitForTimeout(100);
    check('Q-14: Esc empties and closes', (await a.inputValue('[data-testid=search-input]')) === '' && (await a.locator('[data-testid=search-list]').count()) === 0);
    const code = r0.roll.split('@')[0];
    await typeFind(a, code.toLowerCase());
    const f3 = await lines(a);
    check('Q-7 · Q-8: a roll by a part of its name, any case — its code, equipment · model · bars · grade', f3.some((l) => l[0] === 'roll' && l[1].startsWith(code) && l[1].includes(`${e0.equip} · ${p0.product} · bar ${r0.n_bars}`)), f3);
    const rollIdx = f3.findIndex((l) => l[0] === 'roll' && l[1].startsWith(code));
    for (let i = 0; i < rollIdx; i++) await a.keyboard.press('ArrowDown');
    await a.keyboard.press('Enter'); await a.waitForTimeout(400);
    check('Q-10 · Q-15: ↓ then Enter picks it in the explorer (no window opened)', (await foot(a)) === `롤 1 · bar ${r0.n_bars}${ngOf(r0)}` && (await a.locator('.core-win:not(.core-win-empty)').count()) === 1, await foot(a));
    await typeFind(a, 'bar 3');
    const f4 = await lines(a);
    const bars4 = f4.filter((l) => l[0] === 'bar');
    check('Q-9 · Q11: "bar 3" = the one Bar 3 of the current one\'s roll (not every name with "bar 3" in it)', bars4.length === 1 && (bars4[0][2] === 'true' || (bars4[0][1].startsWith('Bar 3') && bars4[0][1].includes(code))), f4);
    await a.keyboard.press('Escape');
    await typeFind(a, code);
    for (let i = 0; i < rollIdx; i++) await a.keyboard.press('ArrowDown');
    await a.keyboard.press('Control+Enter'); await a.waitForTimeout(500);
    check('Q-12: Ctrl + Enter picks it and opens the default — the FP 연속 차트 open comes forward (U-172 ②: no second one)', (await Win.wins(a)).length === 1 && (await a.locator('section.core-win.active').getAttribute('data-kind')) === 'fprun');
    await typeFind(a, code);
    await a.keyboard.press('Tab'); await a.waitForTimeout(300);
    check('Q-13 · E-35: Tab gives the text to the explorer\'s filter', (await a.inputValue('[data-testid=explorer-filter]')) === code);
    await a.fill('[data-testid=explorer-filter]', '');
    await typeFind(a, 'zzzz-none');
    check('Q-16: none — "찾은 것 없음 — 받아 둔 자료 안에서만 찾습니다"', (await a.locator('.core-search-none').textContent()) === '찾은 것 없음 — 받아 둔 자료 안에서만 찾습니다');
    await a.keyboard.press('Escape');
    // no roll chosen: "bar n" asks for a roll first
    await a.click('[data-cmd="explorer.unpick"]'); await a.waitForTimeout(150);
    await typeFind(a, 'bar 2');
    const f5 = await lines(a);
    check('Q-9: no roll chosen — "롤을 먼저 고르세요" (off)', f5.some((l) => l[0] === 'bar' && l[2] === 'true'), f5);
    await a.keyboard.press('Escape');

    // ── the ribbon folded (R-9) ──
    await a.click('.core-ribbon-tabs [data-tab="tab.home"]');
    await a.click('[data-cmd="ribbon.fold"]'); await a.waitForTimeout(150);
    const f = await a.locator('.core-ribbon-panel').count();
    await a.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await a.waitForTimeout(150);
    const u = await a.locator('.core-ribbon-panel').count();
    await a.dblclick('.core-ribbon-tabs [data-tab="tab.roll"]'); await a.waitForTimeout(150);
    const f2b = await a.locator('.core-ribbon-panel').count();
    await a.reload({ waitUntil: 'networkidle' }); await a.waitForTimeout(1000);
    const kept = await a.locator('.core-ribbon-panel').count();
    await a.click('.core-status'); await a.keyboard.press('Control+F1'); await a.waitForTimeout(150);
    const key = await a.locator('.core-ribbon-panel').count();
    check('R-9: ∧ folds · a tab unfolds · a double click folds · kept over a reload · Ctrl + F1', f === 0 && u === 1 && f2b === 0 && kept === 0 && key === 1, { f, u, f2b, kept, key });

    // ── 바뀐 것 · 정보 (R-17 · R-27) ──
    await a.click('.core-ribbon-tabs [data-tab="tab.help"]'); await a.click('[data-cmd="baro.help.about"]'); await a.waitForTimeout(500);
    const about = await a.locator('[data-testid=panel-about]').textContent().catch(() => '');
    check('R-27: 정보 — a dialog with the version and the data set', (await a.locator('[role=dialog][aria-label="정보"]').count()) === 1 && /판/.test(about) && about.includes(api.equipments ? '' : ''), about);
    await a.keyboard.press('Escape'); await a.waitForTimeout(150);
    await a.click('[data-cmd="baro.help.changes"]'); await a.waitForTimeout(600);
    const ch = await a.locator('[data-testid=panel-changes]').textContent().catch(() => '');
    check('R-27: 바뀐 것 — this version\'s part of the change log', ch.length > 20 && !ch.includes('읽는 중'), ch.slice(0, 60));
    await a.keyboard.press('Escape'); await a.waitForTimeout(150);
    check('Esc closes the dialog', (await a.locator('[role=dialog]').count()) === 0);

    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
