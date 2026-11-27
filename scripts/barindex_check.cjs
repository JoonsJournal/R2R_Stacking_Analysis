// 6단계 형상 지수 — first light (U-140): barindex opens on the group's bar · its table is the app's answer (/bars/u/{uid}/norm)
// row by row (the value · the MADs from the usual · the percentile · the group's level) · no judgement words · PageDown to the
// next bar.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barindex_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barindex"]');
    const body = p.getByTestId('barindex-body').first(); await body.getByTestId('barindex-table').waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
    const uid = await body.getAttribute('data-uid');
    const shown = await body.locator('tbody tr').evaluateAll((l) => l.map((r) => ({ key: r.dataset.key, z: r.dataset.z, pct: r.dataset.pct, level: r.dataset.level })));
    const ds = await body.getAttribute('data-ds'); // (the window's data set)
    const api = await p.evaluate(async ([u, d]) => (await fetch(`/api/bars/u/${encodeURIComponent(u)}/norm?dataset=${d}`)).json(), [uid, ds]);
    const want = api.indices.map((x) => ({ key: x.key, z: x.z == null ? '' : String(x.z), pct: x.pct == null ? '' : String(x.pct), level: x.level ?? '' }));
    check(`opens on the roll's first bar (${uid?.split('|')[3]}) · ${shown.length} indices`, /Bar1\|/.test(uid ?? '') && shown.length >= 10, { uid, n: shown.length });
    check(`the table is the app's answer row by row (key · z · percentile · group level)`, JSON.stringify(shown) === JSON.stringify(want), { shown: shown.slice(0, 2), want: want.slice(0, 2) });
    const words = await body.innerText();
    check(`no judgement words (약함 · 뚜렷함 · 정상 · mixed · 이상) in the table`, !/약함\b|뚜렷함\b(?!\))|정상|mixed|이상/.test(words.replace(/판정의 말\(약함 · 뚜렷함\)/, '')), words.slice(0, 200));
    await p.locator('.core-win:has([data-testid=barindex-body]) .core-win-head').click(); await p.keyboard.press('PageDown');
    await p.waitForFunction((u) => document.querySelector('[data-testid=barindex-body]')?.getAttribute('data-uid') !== u, uid, { timeout: 30000 });
    await body.getByTestId('barindex-table').waitFor({ timeout: 30000 });
    check(`PageDown → the next bar (${(await body.getAttribute('data-uid'))?.split('|')[3]})`, /Bar2\|/.test((await body.getAttribute('data-uid')) ?? ''), null);
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
