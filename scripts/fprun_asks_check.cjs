// Stage 4 차례 4 걸음 7 (ARCH_05 6.9 ⑤ · ARCH_04 6.1 · UI_05 1.3 #22 · 23): the FP 연속 차트 window asks through the
// frame's one store — the roll trend and the diagnosis under the analysis condition (the group's options):
//   the diagnosis line comes (its waiting in the frame's words) · 이상 bar 제외 in one window → the group's other window
//   shows the same choice · the trend and the diagnosis are asked again with the bars left out — once for the two
//   windows · no request of the window fails (4xx · 5xx).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_asks_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const failed = [];
  const asked = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('response', (r) => { const u = r.url(); if (u.includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${u.replace(/^https?:\/\/[^/]+/, '')}`); });
    p.on('request', (r) => { const u = r.url(); if (/roll-trend\?|roll-diagnosis\?|jobs\/prepare\?/.test(u)) asked.push(u.replace(/^https?:\/\/[^/]+\/api/, '')); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = (i) => p.locator('[data-testid=fprun-body]').nth(i);
    await w(0).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
    // the diagnosis line (the frame's words meanwhile)
    let sawWait = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 90000) {
      if (await w(0).locator('.core-cell-line[data-cell=waiting]').count()) sawWait = true;
      if (await w(0).locator('[data-testid=fprun-diag]').count()) break;
      await p.waitForTimeout(250);
    }
    const diagText = await w(0).locator('[data-testid=fprun-diag]').first().textContent().catch(() => null);
    check(`the diagnosis line comes (${((Date.now() - t0) / 1000).toFixed(1)} s${sawWait ? ' — the frame\'s words while it was asked' : ''}): "${(diagText ?? '').slice(0, 50)}"`, !!diagText, diagText);
    // a second window of the group
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    await w(1).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
    await w(1).locator('[data-testid=fprun-diag]').first().waitFor({ timeout: 60000 });
    await p.waitForTimeout(800);
    const n0 = asked.length;
    // 이상 bar 제외 in window 1 (the analysis condition — the group's option)
    await w(0).locator('[data-testid=fprun-show] > summary').first().click(); await p.waitForTimeout(200); // (the [표시 ▾] menu holds it)
    const outBtn = w(0).locator('[data-testid="fprun-rt-outmode-out"]').first();
    await outBtn.click(); await p.waitForTimeout(500);
    await p.keyboard.press('Escape'); await p.mouse.click(960, 10);
    const both = [await w(0).locator('[data-testid="fprun-rt-outmode-out"]').first().getAttribute('class'), await w(1).locator('[data-testid="fprun-rt-outmode-out"]').first().getAttribute('class')];
    check('이상 bar 제외 — the group\'s: both windows show it chosen', both.every((c) => (c ?? '').split(' ').includes('on')), both);
    const t1 = Date.now();
    while (Date.now() - t1 < 60000 && !(await w(0).locator('[data-testid=fprun-diag]').count() && !(await w(0).locator('.core-cell-line').count()))) await p.waitForTimeout(250);
    await p.waitForTimeout(1000);
    const after = asked.slice(n0);
    const withEx = (re) => after.filter((u) => re.test(u) && /exclude=/.test(u)).length;
    const trend = withEx(/^\/equipments\/[^/]+\/roll-trend\?/), diag = withEx(/^\/equipments\/[^/]+\/roll-diagnosis\?/);
    check(`the trend and the diagnosis asked again with the bars left out — once for the two windows (trend ${trend} · diagnosis ${diag})`, trend === 1 && diag === 1, after);
    check(`no request of the window failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
