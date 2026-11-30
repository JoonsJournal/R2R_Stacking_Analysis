// 6단계 3D ⑨ (PRECHECK_6 §3 ⑨ · review S6-11 §2): on a server whose data set is the dummy test data ('더미 시험(U-133)' — the
// synthetic DB's log.BarsData_dummy, split by the receiving side) — a bar with n dummy layers: the 3D's head "더미 n 층은 그리지
// 않음 · 층 번호는 n+1 부터" (n = the app's own answer) and only its product layers drawn · a bar without: no note.
// Headless Chrome against a built app on that server. Usage: NODE_PATH=frontend/node_modules node scripts/dummy3d_check.cjs <base url>
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') await p.click('[data-cmd="theme"]');
    const root = (await p.locator('[role=treeitem][aria-level="1"]').first().textContent()) ?? '';
    check(`the data set is the dummy test data ("${root.slice(0, 30)}")`, /더미 시험/.test(root), root);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
    const body = p.getByTestId('bar3d-body').first();
    await p.waitForFunction(() => Number(document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-layers') ?? 0) > 0, null, { timeout: 60000 }); await p.waitForTimeout(800);
    await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').click();
    const ds = await body.getAttribute('data-ds');
    const seen = [];
    for (let k = 0; k < 6; k++) {
      const uid = await body.getAttribute('data-uid');
      const api = await p.evaluate(async ([u, d]) => (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all&dataset=${d}`)).json(), [uid, ds]);
      const note = await body.getByTestId('dummy-note').count() ? (await body.getByTestId('dummy-note').textContent()) : null;
      seen.push({ bar: uid.split('|').slice(2, 4).join('|'), dummy: api.dummy ?? 0, layers: Number(await body.getAttribute('data-layers')), product: api.layers.layer_idx.length, note });
      if (k === 2 && process.env.SHOT && api.dummy) { await p.mouse.move(5, 5); await shot(p, { path: process.env.SHOT }); }
      await p.keyboard.press('PageDown');
      await p.waitForFunction((u) => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-uid') !== u, uid, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(900);
    }
    const withD = seen.filter((x) => x.dummy > 0), without = seen.filter((x) => !x.dummy);
    check(`bars with dummies (${withD.map((x) => `${x.bar} ${x.dummy}`).join(' · ')}) → the note "더미 n 층 … n+1 부터" with the app's n · only the product layers drawn`,
      withD.length > 0 && withD.every((x) => x.note && x.note.includes(`더미 ${x.dummy} 층`) && x.note.includes(`${x.dummy + 1} 부터`) && x.layers === x.product), withD);
    check(`bars without (${without.map((x) => x.bar).join(' · ')}) → no note`, without.length > 0 && without.every((x) => x.note == null), without);
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
