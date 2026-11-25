// rc1 (review S5-7a §1): the roll matrix — a cell of a roll the explorer has not read: the bar is placed under its roll
// before it is picked, so the frame sees it inside the set's model — the model stays the set (its rolls' marks with it) and
// the bar is the current one. Before: the set became that bar alone.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_place_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const setOf = (p) => p.evaluate(() => { const id = JSON.parse(localStorage.getItem('anda.baro.ws1.group.g1.target') ?? '{}').value; const v = JSON.parse(localStorage.getItem(`anda.baro.ws1.set.${id}`) ?? '{}').value; return v ? { members: v.members.map((m) => m.id), cur: v.cur?.id ?? null } : null; });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="layout.one"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    const body = p.getByTestId('matrix-body'); await body.getByTestId('mx-main').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const before = await setOf(p);
    const mb = await body.getByTestId('mx-main').boundingBox(), nr = Number(await body.getAttribute('data-nrows'));
    await p.mouse.click(mb.x + 8, mb.y + 11 + 24 * (nr - 1)); await p.waitForTimeout(1200);
    const st = await setOf(p);
    check(`a cell of the model's last roll (${nr} rolls — not read by the explorer) — the model stays the set (${before?.members.join(' · ')} → ${st?.members.join(' · ')}) · its bar the current one (${(st?.cur ?? '').split('|')[3]})`,
      st?.members.length === 1 && st.members[0] === before?.members[0] && !/\|Bar/.test(st.members[0]) && /\|Bar\d+\|/.test(st?.cur ?? ''), { before, st });
    const still = await body.getByTestId('mx-main').count();
    check(`the matrix stays drawn (${still})`, still === 1, still);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
