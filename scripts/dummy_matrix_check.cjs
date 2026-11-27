// U-133 (review S5-14 §3 — the user 11/25: the roll's layer count takes the dummy layers, grades and the other sums do not):
// the roll matrix on the separate dummy test data (it must be the default data set while this runs) — [누적 층수]: a
// hatched band in front of each dummy bar's cell (as many as the bars with n > 0 the server sends) · the row ends at
// Σ(product + n); [bar 순번]: a corner mark per dummy bar. With `plain` (run it again with a data set without dummies as the
// default): no band, no mark, no `dummy` sent — in both modes.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/dummy_matrix_check.cjs <base url> [plain]
const { chromium } = require('playwright');

const BASE = process.argv[2], PLAIN = process.argv[3] === 'plain';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    let last = null;
    p.on('response', async (r) => { if (/\/matrix\?/.test(r.url())) { try { last = await r.json(); } catch { /* (an aborted one) */ } } });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const root = ((await p.locator('[role=treeitem][aria-level="1"]').first().textContent()) ?? '').trim();
    check(`the default data set is ${PLAIN ? 'not ' : ''}the dummy test data ("${root.slice(0, 40)}")`, /더미 시험/.test(root) !== PLAIN, root);
    const row = (l, text) => p.locator(`[role=treeitem][aria-level="${l}"]`, { hasText: text }).first();
    const nth = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    if (PLAIN) { await nth(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await nth(3, 0).click(); }
    else { await row(2, 'DEQ7').locator('.core-fold').click(); await p.waitForTimeout(300); await row(3, 'MODEL-Y').click(); }
    await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    const main = p.getByTestId('matrix-body').locator('[data-testid=mx-main]');
    await main.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const marks = async () => Number(await main.getAttribute('data-dummy-marks'));
    const sent = () => (last?.cells?.dummy ?? []).filter((n) => n > 0).length;
    const m0 = await marks(), s0 = sent();
    const want = (s) => (PLAIN ? s === 0 && last && !('dummy' in (last.cells ?? {})) : s >= 10);
    check(`[bar 순번]: a corner mark per dummy bar (${m0} drawn · ${s0} sent${PLAIN ? ' · no `dummy` sent' : ''})`, want(s0) && m0 === s0, { m0, s0, mode: last?.col_mode });
    await p.locator('.core-win-tools [data-cmd="opt.rollmatrix.col"]').first().click(); await p.waitForTimeout(300); // (one button · its values under it)
    await p.locator('[data-cmd="opt.rollmatrix.col.cum"]:visible').first().click(); await p.waitForTimeout(2500);
    const m1 = await marks(), s1 = sent();
    const c = last?.cells ?? {}; const ends = (last?.rows ?? []).map((r, k) => {
      const idx = c.row.map((x, i) => (x === k ? i : -1)).filter((i) => i >= 0);
      return [r.x_max, idx.reduce((a, i) => a + c.n_layers[i] + (c.dummy?.[i] ?? 0), 0)];
    });
    check(`[누적 층수]: a hatched band in front of each dummy bar (${m1} drawn · ${s1} sent) · each row ends at Σ(product + n) (${ends.map((e) => e.join('=')).join(' · ')})`,
      last?.col_mode === 'cum' && m1 === s1 && want(s1) && ends.length >= 3 && ends.every(([a, z]) => a === z), { m1, s1, ends });
    if (!PLAIN) { // S5-21b 경과 시간: a band from the dummies' first row (d0) in front of each dummy bar that has it
      await p.locator('.core-win-tools [data-cmd="opt.rollmatrix.col"]').first().click(); await p.waitForTimeout(300);
      await p.locator('[data-cmd="opt.rollmatrix.col.time"]:visible').first().click(); await p.waitForTimeout(3000);
      const m2 = await marks(), withD0 = (last?.cells?.d0 ?? []).filter((v, i) => v != null && (last.cells.dummy?.[i] ?? 0) > 0).length;
      check(`[경과 시간]: a band from the dummies' first row (${m2} drawn · ${withD0} with d0)`, last?.col_mode === 'time' && withD0 >= 10 && m2 === withD0, { m2, withD0 });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
