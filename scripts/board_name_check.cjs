// 5단계 차례 8 걸음 1: a board's tab named — a double click turns it into a field: Enter keeps the name (and a reload),
// Esc keeps the old one, empty goes back to "작업판 n".
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/board_name_check.cjs <base url>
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
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="board.add"]'); await p.waitForTimeout(500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const tabs = p.locator('.core-board-tabs [role=tab]');
    const second = async () => ((await tabs.nth(1).textContent()) ?? '').trim();
    const before = await second();
    await tabs.nth(1).dblclick(); await p.waitForTimeout(200);
    const field = p.getByTestId('board-name');
    await field.fill('설비 넷 견줌'); await field.press('Enter'); await p.waitForTimeout(500);
    const named = await second();
    check(`a double click names the tab ("${before}" → "${named}")`, before === '작업판 2' && named === '설비 넷 견줌', { before, named });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    check(`after a reload the name is there ("${await second()}")`, (await second()) === '설비 넷 견줌', null);
    await tabs.nth(1).dblclick(); await p.waitForTimeout(200);
    await p.getByTestId('board-name').fill('바뀌면 안 됨'); await p.getByTestId('board-name').press('Escape'); await p.waitForTimeout(400);
    check(`Esc keeps the old name ("${await second()}")`, (await second()) === '설비 넷 견줌', null);
    await tabs.nth(1).dblclick(); await p.waitForTimeout(200);
    await p.getByTestId('board-name').fill(''); await p.getByTestId('board-name').press('Enter'); await p.waitForTimeout(500);
    check(`empty → back to "작업판 2" ("${await second()}")`, (await second()) === '작업판 2', null);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
