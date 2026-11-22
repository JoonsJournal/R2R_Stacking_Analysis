// Review S4-4's acceptance: the invented process (core/testkit/app) comes up with core/app alone — the same mounting
// path as the app. Headless Chrome on the mock-up (dev server, VITE_ANDA_MOCK=1). Exit code 0 only when every check
// holds. Usage: NODE_PATH=frontend/node_modules node scripts/mock_app_check.cjs <mock url>
const { chromium } = require('playwright');

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  const errors = [];
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    await p.goto(process.argv[2], { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    check('core/app is up with the invented registration', await p.evaluate(() => !!document.querySelector('[data-shell-frame="anda-test"]')));
    check('its name in the title line', (await p.locator('.core-merged-app').textContent()) === '창고 살핌');
    const shelves = await p.locator('[role=treeitem][aria-level="2"]').allTextContents();
    check("the explorer shows the invented tree (the store's shelves)", shelves.length === 3 && shelves[0].includes('A'), shelves);
    await p.locator('[role=treeitem][aria-level="2"]').nth(0).click(); await p.waitForTimeout(200);
    await p.click('.core-rbtn[data-cmd="open.table"]'); await p.waitForTimeout(300);
    const cells = await p.locator('[data-testid=test-units] td.t-value').allTextContents();
    check('a window of an invented kind shows what was chosen (shelf A)', cells.join(',') === 'A', cells);
    check('the kind off with its reason stays off (U-46)', (await p.getAttribute('.core-rbtn[data-cmd="open.scatter"]', 'aria-disabled')) === 'true');
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
