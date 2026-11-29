// The quick menu on a small screen (5단계 차례 1 · U-100 — 1366 × 768): a menu taller than the screen stays on it — its
// lines scroll, the last is reached (End · the wheel) and runs; a values list (S4-52) opens whole beside its line.
// Headless Chrome. Exit code 0 only when every check holds. Usage: NODE_PATH=frontend/node_modules node scripts/menu_fit_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
let bad = 0;
const check = (name, ok, info) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(info)}`}`); };

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const plot = p.locator('[data-testid=fprun-chart]').first(); await plot.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const bb = await plot.boundingBox();
    await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * 0.6, { button: 'right' }); await p.waitForTimeout(500);
    const menu = p.locator('[data-testid=quick-menu]');
    const m = await menu.boundingBox();
    const n = await menu.locator('.core-menu-scroll > .core-menu-group > [role=menuitem]').count();
    const tall = await menu.locator('.core-menu-scroll').evaluate((e) => e.scrollHeight > e.clientHeight + 1);
    check(`the menu (${n} lines${tall ? ' — taller than the screen, its lines scroll' : ''}) stays on the screen (${Math.round(m.y)} ~ ${Math.round(m.y + m.height)} of 768)`, m.y >= 0 && m.y + m.height <= 768, m);
    // a values list (S4-52 — e.g. 이상 bar ▸) beside its line, whole on the screen
    const parent = menu.locator('.core-menu-parent').first();
    if (await parent.count()) {
      await parent.scrollIntoViewIfNeeded(); await parent.hover(); await p.waitForTimeout(300);
      const sub = await menu.locator('.core-submenu').boundingBox(), pr = await parent.boundingBox();
      check(`a values list opens beside its line, whole (${sub ? `${Math.round(sub.x)},${Math.round(sub.y)} ${Math.round(sub.width)}×${Math.round(sub.height)}` : 'none'})`,
        !!sub && sub.x >= pr.x + pr.width - 2 && sub.y >= 0 && sub.y + sub.height <= 768 && Math.abs(sub.y - pr.y) < 40 + (sub.height > 768 - pr.y ? sub.height : 0), { sub, pr });
    } else check('a values list (none in this menu)', false, {});
    // End → the last line (the frame's '창 ▸' — 걸음 2: the window lines folded there) — seen; its 표시 옵션… run
    await menu.locator('.core-menu-scroll > .core-menu-group > [role=menuitem]').first().focus();
    await p.keyboard.press('End'); await p.waitForTimeout(200);
    const last = await p.evaluate(() => { const e = document.activeElement; const r = e?.getBoundingClientRect(); return { id: e?.getAttribute('data-cmd'), top: r?.top, bottom: r?.bottom }; });
    check(`End → the last line (${last.id}) — on the screen (${Math.round(last.top)} ~ ${Math.round(last.bottom)})`, last.id === 'win' && last.top >= 0 && last.bottom <= 768, last);
    await (await menuLine(p, 'win.options')).dispatchEvent('click'); await p.waitForTimeout(600);
    const opts = await p.locator('[data-testid=detail-options]').count();
    check(`it runs — the detail pane's option tab (${opts})`, opts === 1, { opts });
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
