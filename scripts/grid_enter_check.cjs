// Review S5-33 §3: Enter in a window opens as in the tree (the frame's map says so — open.default): a roll matrix's cell
// clicked, Enter → one window more (the first for the cell's bar) · Enter in the tree: one window (not two — the tree's own
// is prevented first) · Enter on a focused button: the button's only (no window).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/grid_enter_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const wins = async () => (await W.wins(p)).length; // (rc5 탭 = 창: a window behind as a tab has no .core-win — lib/win.cjs counts every one)
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]'); await p.waitForTimeout(3000);
    const mb = await p.getByTestId('mx-main').first().boundingBox();
    await p.mouse.click(mb.x + 10, mb.y + 12); await p.waitForTimeout(900);
    const w0 = await wins();
    await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
    const w1 = await wins();
    const names = [...new Set([...(await p.locator('[data-area="tabs"] [data-tab-win]').allTextContents()), ...(await p.locator('.core-win .core-win-name').allTextContents())].map((x) => x.trim()))]; // (tabs and drawn heads — one each)
    check(`a matrix cell clicked, Enter: windows ${w0} → ${w1} — the cell's bar's first window (${names.join(' · ')})`, w1 === w0 + 1 && names.some((x) => /FP 차트/.test(x)) && names.filter((x) => /롤 매트릭스/.test(x)).length === 1, { w0, w1, names });
    await lv(3).nth(0).click(); await p.waitForTimeout(300); await p.keyboard.press('Enter'); // (the tree box holds the focus — a row is pressed, as a person does; .focus() on a row was never the key's way) await p.waitForTimeout(2500);
    const w2 = await wins();
    const sel2 = (await p.locator('[data-area="tabs"] [data-tab-win][aria-selected=true]').allTextContents()).join(' · ');
    // (rc5: the row's first window — one more, or, already open for that row, brought forward: the same analysis is not doubled)
    check(`Enter in the tree: the row's first window — one more or brought forward (${w1} → ${w2} · shown "${sel2}")`, w2 === w1 + 1 || (w2 === w1 && /롤 매트릭스/.test(sel2)), { w1, w2, sel2 });
    const fit = p.locator('.core-win-tools button').first();
    await fit.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
    check(`Enter on a focused button: no window (${w2} → ${await wins()})`, (await wins()) === w2, null);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
