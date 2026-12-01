// 5단계 차례 3-나 걸음 7 (START_S5 §3 ② — "rc8 과 같은 숫자"): a mixed pick — a roll of each of two models — in the 2판's
// roll matrix (bands: each model whole, the picked rolls marks) ↔ rc8's roll screen with the same pick (?pick= — a folding
// section per equipment · model, its matrix of the picked rolls only; every section opened). Per bar rc8 shows: the cell's
// value · flags · final grade in the 2판's band are the same (the bands ask the model whole — rc8's sections only the rolls
// picked: column means and colour ranges differ by design, the bars' numbers may not).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_bands_same_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const capture = (page) => { const got = []; page.on('response', async (r) => { if (/\/matrix\?/.test(r.url()) && r.status() === 200) { try { got.push({ url: r.url(), j: await r.json() }); } catch { /* gone */ } } }); return got; };
  const cellsOf = (j) => { const c = j.cells, out = new Map(); c.uid.forEach((u, i) => out.set(u, `${c.value[i]}|${c.flags[i]}|${c.final_grade?.[i] ?? ''}`)); return out; };
  try {
    // the 2판: a roll of EQ001's first model and of EQ003's first model (explorer · Ctrl)
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    const a = capture(p);
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300);
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 1).click(); // (EQ001's first model's second roll)
    // EQ003: its equipment is the 2nd level-2 row after EQ001's subtree
    const eq3 = p.locator('[role=treeitem][aria-level="2"]', { hasText: 'EQ003' }).first();
    await eq3.locator('.core-fold').click(); await p.waitForTimeout(300);
    const m3 = p.locator('[role=treeitem][aria-level="3"]').nth(1); await m3.locator('.core-fold').click(); await p.waitForTimeout(500);
    const r3 = p.locator('[role=treeitem][aria-level="4"]').nth(5); await r3.click({ modifiers: ['Meta'] }); await p.waitForTimeout(500);
    const set = await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('anda.baro.ws1.group.g1.target') ?? '{}').value; const v = JSON.parse(localStorage.getItem(`anda.baro.ws1.set.${id}`) ?? '{}').value; return v ? v.members.map((m) => m.id) : []; });
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.none"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    const body = p.getByTestId('matrix-body'); await body.waitFor({ timeout: 30000 }); await p.waitForTimeout(5000);
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => /rc8/.test(d.name))?.id);
    check(`the 2판: a roll of two models picked (${set.join(' · ')}) — ${await body.getAttribute('data-bands')} bands`, set.length === 2 && (await body.getAttribute('data-bands')) === '2', set);
    // rc8: the same pick — its sections, each opened
    const pick = set.map((id) => id.split('|').join('~')).join(',');
    const [e0, p0] = set[0].split('|');
    const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    const o = capture(q);
    await q.goto(`${BASE}/roll/${e0}?product=${p0}&pick=${encodeURIComponent(pick)}&dataset=${ds}&shell=old`, { waitUntil: 'networkidle' }); await q.waitForTimeout(3000);
    const heads = q.locator('[data-testid=pick-section] [data-testid=pick-toggle]');
    const nh = await heads.count();
    for (let i = 0; i < nh; i++) { const h = heads.nth(i); if ((await h.getAttribute('aria-expanded')) === 'false') { await h.click(); await q.waitForTimeout(2500); } }
    await q.waitForTimeout(2000);
    // per model: the bars rc8 shows — their numbers in the 2판's band
    let compared = 0; const differ = [];
    for (const id of set) {
      const [eq, prod] = id.split('|');
      const mine = a.filter((x) => x.url.includes(`/equipments/${eq}/`) && new URL(x.url).searchParams.get('product') === prod).pop();
      const theirs = o.filter((x) => x.url.includes(`/equipments/${eq}/`) && new URL(x.url).searchParams.get('product') === prod).pop();
      if (!mine || !theirs) { differ.push({ id, missing: !mine ? '2판' : 'rc8' }); continue; }
      const A = cellsOf(mine.j), O = cellsOf(theirs.j);
      for (const [u, v] of O) { if (!A.has(u)) { differ.push({ id, u, rc8: v, new: null }); continue; } compared++; if (A.get(u) !== v) differ.push({ id, u, rc8: v, new: A.get(u) }); }
    }
    check(`per bar rc8 shows: value · flags · final grade the same in the 2판's bands — ${compared} bars, ${differ.length} differ (rc8 sections ${nh})`, compared >= 20 && differ.length === 0, { differ: differ.slice(0, 4), compared, nh, asked: o.map((x) => x.url.split('?')[1]) });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 700)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
