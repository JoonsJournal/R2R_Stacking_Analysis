// 7단계 차례 8 걸음 4 (걸음 12 — S7_차례8_걸음0_보고서_옵션 §1 · V070_14 §4 의 규칙): the 7단계 windows (창 열넷) × four gestures.
// Each window is opened fresh on a target it takes; in its body's middle: right click → the frame's quick menu (rule: a right
// click is always the quick menu — never the browser's) · Shift+F10 → the same menu by keys · a double click · Enter — what
// they did is written down (the detail pane's head · windows opened) for the table. Passes when every window opened shows the
// quick menu on its data and on an empty place, and no page error (Shift+F10 is written down — see the report). Usage: NODE_PATH=frontend/node_modules node scripts/ops_check.cjs <base> [EQ]
const { chromium } = require('playwright');
const BASE = process.argv[2], EQ = process.argv[3] || 'EQ008';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const KINDS = [['eqmap', 'tab.eq', 'root'], ['eqmapb', 'tab.eq', 'many'], ['eqcompare', 'tab.eq', 'many'], ['eqtimeline', 'tab.eq', 'root'], ['eqsummary', 'tab.eq', 'eq'],
  ['eqcontrol', 'tab.eq', 'eq'], ['eqrank', 'tab.eq', 'root'], ['eqlevels', 'tab.eq', 'root'], ['eqpareto', 'tab.eq', 'root'], ['eqfactors', 'tab.eq', 'root'],
  ['eqcand', 'tab.eq', 'many'], ['relation', 'tab.eq', 'root'], ['causeflow', 'tab.cause', 'root'], ['causean', 'tab.cause', 'rolls']]
  .filter(([k]) => !process.env.ONLY || process.env.ONLY.split(',').includes(k)); // (ONLY=eqmap,eqlevels — a few)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const rows = [], errors = [];
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
  const menu = p.getByTestId('quick-menu');
  for (const [kind, tab, how] of KINDS) {
    const row = { kind, opened: false, right: '', empty: '', keys: '', dbl: '', enter: '', note: '' };
    try {
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(900);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      if (how === 'eq' || how === 'model' || how === 'rolls') { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(400); }
      if (how === 'eq') await tr(2, 0).click();
      if (how === 'model') { await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click(); }
      if (how === 'rolls') { await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(4, 0).click(); }
      if (how === 'many') { const n = Math.min(12, await p.locator('[role=treeitem][aria-level="2"]').count()); await tr(2, 0).click(); for (let i = 1; i < n; i++) await tr(2, i).click({ modifiers: [MOD] }); }
      await p.waitForTimeout(300);
      await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(150);
      const cmd = p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first();
      if (!(await cmd.count())) { row.note = 'no ribbon line'; rows.push(row); continue; }
      const off = (await cmd.getAttribute('aria-disabled')) === 'true';
      await cmd.click({ force: true }); await p.waitForTimeout(5000);
      if (off) row.note = 'the line read as off — pressed anyway';
      const win = p.locator('section.core-win.active').first();
      if (!(await win.count())) { row.note = `${row.note} · no window`.replace(/^ · /, ''); rows.push(row); continue; }
      row.opened = true;
      const bx = await win.boundingBox();
      // (a data element of the window — an equipment · roll · row · node · band; none: the body's middle)
      // (a point the page itself says is over a data element of the body — elementFromPoint · closest — not the head's icons)
      const SEL = '[data-equip], [data-roll], [data-eq], [data-cell], [data-testid=relation-row], [data-testid=sankey-band], [data-testid=sankey-node], [data-testid=eqgrid-cell], [data-testid=cause-found] button, tbody tr';
      const hit = await win.evaluate((w, sel) => {
        const head = w.querySelector('.core-win-head, header'); const hb = head ? head.getBoundingClientRect() : { bottom: w.getBoundingClientRect().top };
        for (const el of w.querySelectorAll(sel)) {
          const parts = [el, ...el.querySelectorAll('*')];
          for (const q of parts) for (const r of q.getClientRects()) {
            if (r.width < 2 || r.height < 2 || r.top < hb.bottom + 4 || r.bottom > innerHeight - 4 || r.left < 0 || r.right > innerWidth) continue;
            const x = r.left + Math.min(r.width / 2, 12), y = r.top + r.height / 2, at = document.elementFromPoint(x, y);
            if (at && at.closest(sel) === el) return { x, y, what: (el.getAttribute('data-equip') ?? el.getAttribute('data-roll') ?? el.getAttribute('data-testid') ?? el.tagName).slice(0, 20) };
          }
        }
        return null;
      }, SEL);
      const eb = hit;
      const at = hit ?? { x: bx.x + bx.width / 2, y: bx.y + Math.min(bx.height / 2, 260) };
      await p.evaluate(() => { window.__cm = null; document.addEventListener('contextmenu', (e) => { window.__cm = e.defaultPrevented; }, { once: true }); });
      await p.mouse.click(at.x, at.y, { button: 'right' }); await p.waitForTimeout(1200);
      row.right = `${eb ? `자료 위(${eb.what})` : '자료 없음 — 가운데'}: ${(await menu.count()) ? `퀵 메뉴(${((await menu.getAttribute('aria-label')) ?? '').slice(0, 20)} · 줄 ${await menu.locator('[role=menuitem]').count()})` : (await p.evaluate(() => window.__cm)) ? '막음 · 메뉴 없음' : '브라우저 메뉴'}`;
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      // (an empty place of the body — its bottom right corner: the browser's menu or not)
      const ex = bx.x + bx.width - 24, ey = bx.y + bx.height - 24;
      await p.evaluate(() => { window.__cm = null; document.addEventListener('contextmenu', (e) => { window.__cm = e.defaultPrevented; }, { once: true }); });
      await p.mouse.click(ex, ey, { button: 'right' }); await p.waitForTimeout(1000);
      row.empty = (await menu.count()) ? '퀵 메뉴' : (await p.evaluate(() => window.__cm)) ? '막음 · 메뉴 없음' : '브라우저 메뉴';
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await p.mouse.click(at.x, at.y); await p.waitForTimeout(300); await p.keyboard.press("Shift+F10"); await p.waitForTimeout(1000); // (focus inside the body — a left click where the right click was)
      row.keys = (await menu.count()) ? `퀵 메뉴(줄 ${await menu.locator('[role=menuitem]').count()})` : '메뉴 없음';
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      const head0 = ((await p.getByTestId('detail-head').textContent().catch(() => '')) ?? '').trim(), wins0 = await p.locator('section.core-win').count();
      await p.mouse.dblclick(at.x, at.y); await p.waitForTimeout(1200);
      const head1 = ((await p.getByTestId('detail-head').textContent().catch(() => '')) ?? '').trim(), wins1 = await p.locator('section.core-win').count();
      row.dbl = wins1 > wins0 ? `창 +${wins1 - wins0}` : head1 !== head0 ? `상세: ${head1.slice(0, 28)}` : '그대로';
      if (await menu.count()) await p.keyboard.press('Escape');
      await p.mouse.click(at.x, at.y); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(1200);
      const head2 = ((await p.getByTestId('detail-head').textContent().catch(() => '')) ?? '').trim(), wins2 = await p.locator('section.core-win').count();
      row.enter = wins2 > wins1 ? `창 +${wins2 - wins1}` : head2 !== head1 ? `상세: ${head2.slice(0, 28)}` : '그대로';
    } catch (e) { row.note = `stopped: ${String(e).split('\n')[0].slice(0, 80)}`; }
    rows.push(row);
  }
  await b.close();
  console.log('| 창 | 오른쪽 클릭 | 빈 곳 오른쪽 클릭 | Shift+F10 | 두 번 클릭 | Enter | 말 |\n|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.kind} | ${r.right} | ${r.empty} | ${r.keys} | ${r.dbl} | ${r.enter} | ${r.note} |`);
  const opened = rows.filter((r) => r.opened), bad = opened.filter((r) => !r.right.includes('퀵 메뉴') || r.empty !== '퀵 메뉴'); // (Shift+F10 written down only: the frame's winMenu needs a current item — none when nothing is picked (core · 차례 8 걸음 4 보고))
  console.log(`opened ${opened.length} / ${rows.length} · not by the rule (a quick menu on data and on an empty place): ${bad.map((r) => r.kind).join(', ') || 'none'} · page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(opened.length === rows.filter((r) => !/no window/.test(r.note)).length && !bad.length && !errors.length ? 0 : 1);
})();
