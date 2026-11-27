// 5단계 차례 6 · Datum 추세 걸음 14 (START_S5 §3 ② — "rc8 과 같은 숫자" · G5 의 표가 찾은 빠짐): the 2판 window ↔ rc8's roll
// screen of the same model · rolls · data set (its lower tab 'datum'): the rows (each row's bars) · every point (uid · out ·
// the numbers of its tooltip) · the change points · ρ · the conclusion's numbers. Words differ by design — numbers do not.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/datum_same_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const nums = (s) => (s.match(/-?\d+(\.\d+)?/g) ?? []).join(' ');
const read = async (root) => ({
  rows: await root.locator('[data-testid=datum-trend]').evaluateAll((l) => l.map((e) => e.getAttribute('data-bars'))),
  pts: await root.locator('[data-testid=datum-pt]').evaluateAll((l) => l.map((c) => `${c.getAttribute('data-uid')}|${c.getAttribute('data-out') ?? ''}|${c.querySelector('title')?.textContent ?? ''}`)),
  cps: await root.locator('[data-cps]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cps') ?? '')),
  rho: await root.locator('[data-testid=datum-rho]').evaluateAll((l) => l.map((e) => e.textContent ?? '')),
  concl: await root.locator('[data-testid=datum-conclusion]').evaluateAll((l) => l.map((e) => e.textContent ?? '')),
});
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rolldatum"]');
    const body = p.getByTestId('datum-body').first(); await body.locator('[data-testid=datum-pt]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(3000);
    const model = await body.getAttribute('data-model'), rolls = await body.getAttribute('data-rolls');
    const a = await read(body);
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.active)?.id ?? null).catch(() => null);
    const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    const [eq, product] = (model ?? '').split('|');
    await q.goto(`${BASE}/roll/${eq}?product=${product}${ds ? `&dataset=${ds}` : ''}&rolls=${encodeURIComponent(rolls ?? '')}&tab=datum&shell=old`, { waitUntil: 'networkidle' });
    await q.locator('[data-testid=datum-pt]').first().waitFor({ timeout: 120000 }); await q.waitForTimeout(3000);
    const o = await read(q.locator('body'));
    check(`the model (${model}) · two rolls (${rolls})`, !!model && (rolls ?? '').split(',').length === 2, { model, rolls });
    check(`rows · their bars: ${a.rows.join(' · ')} (rc8 ${o.rows.join(' · ')})`, a.rows.length > 0 && JSON.stringify(a.rows) === JSON.stringify(o.rows), { a: a.rows, o: o.rows });
    const pn = (x) => x.map((s) => { const [u, out, tt] = s.split('|'); return `${u}|${out}|${nums(tt)}`; });
    check(`every point — ${a.pts.length}: uid · out · the tooltip's numbers (rc8 ${o.pts.length})`, a.pts.length > 50 && JSON.stringify(pn(a.pts)) === JSON.stringify(pn(o.pts)), { a: pn(a.pts).slice(0, 3), o: pn(o.pts).slice(0, 3) });
    check(`the change points (${a.cps.join(' · ')}) · ρ (${a.rho.map(nums).join(' / ')}) · the conclusion's numbers — rc8 (${o.cps.join(' · ')} · ${o.rho.map(nums).join(' / ')})`,
      JSON.stringify(a.cps) === JSON.stringify(o.cps) && JSON.stringify(a.rho.map(nums)) === JSON.stringify(o.rho.map(nums)) && JSON.stringify(a.concl.map(nums)) === JSON.stringify(o.concl.map(nums)),
      { a: { cps: a.cps, rho: a.rho.map(nums), concl: a.concl.map(nums) }, o: { cps: o.cps, rho: o.rho.map(nums), concl: o.concl.map(nums) } });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 900)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
