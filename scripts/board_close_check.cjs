// F1 (rc1 field · review S5-17): close a board — 홈 › 작업판 닫기 closes the board in use (its windows go) · the last
// board's command is off with its reason · after a reload the closed board does not come back.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/board_close_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const tabs = () => p.locator('[data-board]').count();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]');
    const close = p.locator('.core-ribbon [data-cmd="board.close"]').first();
    const off0 = await close.getAttribute('aria-disabled'), why0 = (await close.getAttribute('data-tip-off')) ?? '';
    check(`one board: 작업판 닫기 off with its reason ("${why0}")`, off0 === 'true' && /마지막/.test(why0), { off0, why0 });
    await p.click('.core-ribbon [data-cmd="board.add"]'); await p.waitForTimeout(400);
    const n1 = await tabs();
    await close.click(); await p.waitForTimeout(500);
    const n2 = await tabs(), off2 = await close.getAttribute('aria-disabled');
    check(`two boards → 작업판 닫기 → one (tabs ${n1} → ${n2} — one board shows no tab strip · the command off again: ${off2})`, n1 === 2 && n2 <= 1 && off2 === 'true', { n1, n2, off2 });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]').catch(() => {});
    check(`after a reload: still one (tabs ${await tabs()} · closing off: ${await close.getAttribute('aria-disabled')})`, (await tabs()) <= 1 && (await close.getAttribute('aria-disabled')) === 'true', null);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
