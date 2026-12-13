// rc8 판 7 (START_rc8 §2): the 만약 보기 window's assumption line — a chip per chosen assumption (its words) with × · [+ 가정 더하기]
// folds and opens the list · × drops that assumption (its box unticked) · page errors 0. The big copy · its first equipment's model.
// Usage: node scripts/wi7_check.cjs <base>
const { chromium } = require('playwright');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1200 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(400);
    await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.whatif"]').first().click();
    const body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 });
    const c0 = await body.getByTestId('wi7-chip').count();
    await body.getByTestId('wi-m2').check(); await body.getByTestId('wi-m2-cam').selectOption('3'); await p.waitForTimeout(300);
    const chip = body.locator('[data-testid=wi7-chip][data-kind=M2]'), words = (await chip.innerText().catch(() => '')).trim();
    check(`M2 ticked → its chip "${words}" (chips ${c0} → ${await body.getByTestId('wi7-chip').count()})`, /FP4/.test(words) && /X/.test(words), { words });
    await body.getByTestId('wi7-add').click(); await p.waitForTimeout(200); const hidden = await body.getByTestId('whatif-steps').isHidden();
    await body.getByTestId('wi7-add').click(); await p.waitForTimeout(200); const shown = await body.getByTestId('whatif-steps').isVisible();
    check(`[+ 가정 더하기] folds (${hidden}) and opens (${shown}) the list`, hidden && shown, { hidden, shown });
    await chip.getByTestId('wi7-chip-x').click(); await p.waitForTimeout(300);
    const left = await body.getByTestId('wi7-chip').count(), ticked = await body.getByTestId('wi-m2').isChecked();
    check(`× → the chip goes (${left}) · its box unticked (${!ticked})`, left === c0 && !ticked, { left, ticked });
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
