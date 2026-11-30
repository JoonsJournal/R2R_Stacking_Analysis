// U-142 ① (review S6-13a): the quick menu's lines carry the ribbon's icons — every line whose command has a ribbon button:
// its data-icon = that button's icon (the same picture) · lines without an icon keep the slot (every line's words start at
// the same x) · on an explorer roll row and on a matrix cell. Headless Chrome against a built app (VITE_R2R_WORK=1).
// Usage: NODE_PATH=frontend/node_modules node scripts/menu_icon_check.cjs <base url>   (SHOT_DIR: pictures — dark · light)
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    for (const th of ['dark', 'light']) {
      const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: th })).newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== th) await p.click('[data-cmd="theme"]');
      // the ribbon's icon of every command (every tab)
      const ribbon = {}, byWords = {};
      for (const tab of await p.locator('.core-ribbon-tabs [data-tab]').evaluateAll((l) => l.map((e) => e.dataset.tab))) {
        await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(120);
        for (const [c, i, w] of await p.locator('.core-ribbon [data-cmd]').evaluateAll((l) => l.map((e) => [e.dataset.cmd, e.querySelector('svg[data-icon]')?.getAttribute('data-icon') ?? '', e.textContent.trim()]))) if (i) { ribbon[c] = i; byWords[w] = i; }
      }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
      const lines = async () => p.locator('[data-testid=quick-menu] .core-menu-scroll .core-menu-line').evaluateAll((l) => l.map((e) => ({ cmd: e.dataset.cmd, icon: e.querySelector('.core-menu-icon')?.getAttribute('data-icon') ?? null, x: Math.round(e.querySelector('.core-grow')?.getBoundingClientRect().left ?? -1) })));
      const judge = (where, ls) => {
        const withRibbon = ls.filter((x) => ribbon[x.cmd]), wrong = withRibbon.filter((x) => x.icon !== ribbon[x.cmd]), noSlot = ls.filter((x) => x.icon == null), xs = new Set(ls.map((x) => x.x));
        check(`${th} · ${where}: ${ls.length} lines · ${withRibbon.length} with a ribbon button — their icons the ribbon's (wrong ${wrong.length}) · every line the icon slot (missing ${noSlot.length}) · the words start at one x (${[...xs].join(',')})`,
          ls.length > 3 && (withRibbon.length > 0 || where !== 'an explorer roll row') && wrong.length === 0 && noSlot.length === 0 && xs.size === 1, { wrong: wrong.slice(0, 3), noSlot: noSlot.slice(0, 3), xs: [...xs] });
      };
      await row(4, 0).click({ button: 'right' }); await p.waitForTimeout(500);
      judge('an explorer roll row', await lines());
      if (process.env.SHOT_DIR) await shot(p, { path: `${process.env.SHOT_DIR}/U142_menu_roll_${th}.png` });
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      // a matrix cell
      await row(4, 0).click(); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
      const cell = p.locator('[data-testid=matrix-body] canvas').first(); await cell.waitFor({ timeout: 60000 }); await p.waitForTimeout(2000);
      const cellLines = async () => { // (the open.other sub-menu opened too — its lines the analyses' openers)
        // (걸음 2-2: the other analyses one line each — open.in.<tab> · a kind without a tab under open.other; each opened in turn)
        const top = await lines(); const heads = p.locator('[data-testid=quick-menu] [data-cmd^="open.in."], [data-testid=quick-menu] [data-cmd="open.other"]');
        const sub = [];
        for (let i = 0, n = await heads.count(); i < n; i++) {
          await heads.nth(i).dispatchEvent('click'); await p.waitForTimeout(500);
          for (const x of await p.locator('[data-testid=quick-menu] .core-submenu .core-menu-line').evaluateAll((l) => l.map((e) => ({ cmd: e.dataset.cmd, icon: e.querySelector('.core-menu-icon')?.getAttribute('data-icon') ?? null, x: -1 })))) if (!sub.some((y) => y.cmd === x.cmd)) sub.push(x);
        }
        const def = await p.locator('[data-testid=quick-menu] [data-cmd="open.default"]').first().evaluate((e) => ({ icon: e.querySelector('.core-menu-icon')?.getAttribute('data-icon') ?? '', words: e.querySelector('.core-grow')?.textContent ?? '' })).catch(() => null);
        return { top, sub, def }; };
      const cb = await p.locator('[data-testid=matrix-body] canvas').evaluateAll((l) => { const r = l.map((c) => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x: r.x, y: r.y, width: r.width, height: r.height }; }); // (the cells' canvas — the largest)
      await p.mouse.click(cb.x + 30, cb.y + 12, { button: 'right' }); await p.waitForTimeout(600); // (the first row's first cell)
      { const { top, sub, def } = await cellLines();
        judge('a matrix cell', top);
        const subWrong = sub.filter((x) => ribbon[x.cmd] && x.icon !== ribbon[x.cmd]);
        const want = def ? Object.entries(byWords).filter(([w]) => w && def.words.startsWith(w)).sort((a, b) => b[0].length - a[0].length)[0]?.[1] : null; // (the ribbon button of the same name — the longest match)
        check(`${th} · a matrix cell: '다른 분석에서 열기 ▸' — ${sub.filter((x) => ribbon[x.cmd]).length} lines with the ribbon's icons (wrong ${subWrong.length}) · the default line "${def?.words}" — ${def?.icon} = the ribbon's ${want}`,
          sub.filter((x) => ribbon[x.cmd]).length > 3 && subWrong.length === 0 && !!def?.icon && def.icon === want, { subWrong: subWrong.slice(0, 3), def, want }); }
      if (process.env.SHOT_DIR) await shot(p, { path: `${process.env.SHOT_DIR}/U142_menu_cell_${th}.png` });
      await p.close();
    }
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
