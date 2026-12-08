// 7-나 걸음 4 (§3-3 R4): the phenomena's places (ctx.span — the cause answers already made) on the FP 연속 차트's layer axis —
// an orange band at each row's foot · its words in the tooltip. Big copy: EQ017 · CM31 has a settle answer (bars 1 ~ n).
// Usage: [EQ= MODEL=] NODE_PATH=frontend/node_modules node scripts/phspan_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const res = [];
const check = (name, ok, got) => { res.push(!!ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(got).slice(0, 300)}`}`); };
const { shot } = require(process.env.HOME + '/r2r_v070/camwt/scripts/shot_guard.cjs');
const [BASE, OUT] = process.argv.slice(2), EQ = process.env.EQ || 'EQ017', MODEL = process.env.MODEL || 'CM31';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 150)));
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
  const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
  await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first().click(); await p.waitForTimeout(800);
  await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
  const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(6000);
  const phs = await fp.locator('canvas[data-ph]').evaluateAll((l) => l.map((e) => e.getAttribute('data-ph')));
  check(`bands on the rows (${phs.slice(0, 4).join(' · ')})`, phs.length > 0 && phs.every((x) => Number(x) > 0), phs);
  let said = '';
  const cv = fp.locator('canvas[data-ph]').first(), bx = await cv.boundingBox();
  for (let fx = 0.02; fx < 1; fx += 0.04) { await p.mouse.move(bx.x + bx.width * fx, bx.y + bx.height - 3); await p.waitForTimeout(250);
    const tip = (await p.locator('.core-tip, [role=tooltip]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    if (/원인 분석의 답/.test(tip)) { said = tip; if (OUT) await shot(p, { path: `${OUT}/R4_fprun_d1920.png` }); break; } }
  check(`the band's words "${said.slice(0, 60)}"`, !!said, said);
  // the option 'phSpan' (현상의 구간 표시) off in the detail pane → no band
  await p.locator('.core-win:has([data-testid=fprun-body]) .core-win-head').first().click(); await p.waitForTimeout(300);
  if (!(await p.locator('[role=tab][data-tab=option]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]').catch(() => {}); await p.locator('[data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(800); } // (the detail pane closed: opened)
  await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(500);
  const opt = p.locator('[data-testid=detail-options] input[data-opt="phSpan"]').first();
  const had = await opt.count(); if (had && await opt.isChecked()) { await opt.click(); await p.waitForTimeout(2500); }
  const off = await fp.locator('canvas[data-ph]').evaluateAll((l) => l.map((e) => e.getAttribute('data-ph')));
  check(`옵션 '현상의 구간 표시' 끄면 띠 없음 (${off.slice(0, 4).join(' · ')})`, had > 0 && off.every((x) => x === '0'), { had, off });
  check('no page error · no fence', errs.length === 0 && !(await p.getByText('이 창을 그릴 수 없음').count()), errs);
  await b.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})();
