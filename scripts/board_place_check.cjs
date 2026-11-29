// 5단계 차례 8 걸음 3: a window's head dragged — onto another window of the board: the two change places (kept — a reload) ·
// onto another board's tab: the window goes there (that board shown, the slot it left empty) · a click on the head is no drag.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/board_place_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const closeStart = async () => { if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); } };
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000); await closeStart();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="board.add"]'); await p.waitForTimeout(400); await closeStart();
    for (let i = 0; i < 2; i++) { await p.click('.core-rbtn[data-cmd^="open."]'); await p.waitForTimeout(300); }
    const order = () => p.locator('.core-board > .core-win[data-win]').evaluateAll((l) => l.map((e) => e.getAttribute('data-win')));
    const o0 = await order();
    const head = (id) => p.locator(`.core-win[data-win="${id}"] .core-win-name`);
    const drag = async (from, to) => { const a = await from.boundingBox(), c = await to.boundingBox(); await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600); };
    await head(o0[0]).click(); await p.waitForTimeout(300);
    check(`a click on the head is no drag (${JSON.stringify(await order())})`, JSON.stringify(await order()) === JSON.stringify(o0), o0);
    await drag(head(o0[0]), p.locator(`.core-win[data-win="${o0[1]}"]`));
    const o1 = await order();
    check(`the first window's head onto the second: they change places (${o0.join(' · ')} → ${o1.join(' · ')})`, o0.length === 2 && o1[0] === o0[1] && o1[1] === o0[0], { o0, o1 });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500); await closeStart();
    check(`kept — after a reload (${(await order()).join(' · ')})`, JSON.stringify(await order()) === JSON.stringify(o1), null);
    const tabs = p.locator('.core-board-tabs [role=tab]');
    const firstTab = await tabs.nth(0).getAttribute('data-board');
    await drag(head(o1[1]), tabs.nth(0));
    const active = await p.locator('.core-board-tabs [role=tab][aria-selected=true]').getAttribute('data-board');
    const there = await order();
    check(`a head onto the first board's tab: that board shown (${active}) · the window there (${there.includes(o1[1])})`, active === firstTab && there.includes(o1[1]), { active, firstTab, there });
    await tabs.nth(1).click(); await p.waitForTimeout(500);
    const left = await order();
    check(`the board it left keeps the other one only (${left.join(' · ')})`, left.length === 1 && left[0] === o1[0], left);
    { // 걸음 4: without the mouse's drag — the window's quick menu: 다음 칸과 바꾸기
      // (a window with something in it has a quick menu — two animations of a picked roll, on a new board)
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="board.add"]'); await p.waitForTimeout(400); await closeStart();
      const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
      if ((await lv(2).nth(0).getAttribute('aria-expanded')) !== 'true') { await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); }
      if ((await lv(3).nth(0).getAttribute('aria-expanded')) !== 'true') { await lv(3).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); }
      await lv(4).nth(0).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
      for (let i = 0; i < 2; i++) { await p.click('.core-ribbon [data-cmd="open.rollanim"]'); await p.waitForTimeout(400); }
      await p.locator('[data-testid=anim-canvas]').nth(1).waitFor({ timeout: 90000 }); await p.waitForTimeout(800);
      const o2 = await order();
      const body = await p.locator(`.core-win[data-win="${o2[0]}"] [data-testid=anim-canvas]`).boundingBox();
      await p.mouse.click(body.x + body.width / 2, body.y + body.height / 2, { button: 'right' }); await p.waitForTimeout(400);
      const row = await menuLine(p, 'win.swapNext'); // (걸음 2-5 ②: under '창' when the menu is over twelve)
      const has = await row.count();
      if (has) { await row.click(); await p.waitForTimeout(500); } else await p.keyboard.press('Escape');
      const o3 = await order();
      check(`the quick menu's 다음 칸과 바꾸기 (${has}): ${o2.join(' · ')} → ${o3.join(' · ')}`, has === 1 && o3[0] === o2[1] && o3[1] === o2[0], { has, o2, o3 });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
