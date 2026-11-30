// 7단계 차례 6 (S7_차례6_걸음0_관계보기 · 검토 S7-47 §2): the 관계 보기 한눈표 against the server — rows = /eqview/relation's in the
// table's order (state, then |ρ|) · every view cell's state = the answer's · the head says the points and '함께 나온다 ≠
// 때문이다' · no page error. Usage: NODE_PATH=frontend/node_modules node scripts/relation_check.cjs <base> [out dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.relation"]').first().click();
    const body = p.getByTestId('relation-body').first();
    await body.locator('[data-testid=relation-row]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(400);
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      return (await fetch(`/api/eqview/relation?y=final_margin&dataset=${ds}`)).json(); });
    const ORDER = { strong: 0, weak: 1, none: 2, cannot: 3 };
    const want = [...api.rows].sort((a, c) => ORDER[a.views.all.state] - ORDER[c.views.all.state] || Math.abs(c.views.all.rho ?? 0) - Math.abs(a.views.all.rho ?? 0));
    const seen = await body.locator('[data-testid=relation-row]').evaluateAll((l) => l.map((e) => [e.dataset.x, ...[...e.querySelectorAll('[data-testid=relation-cell]')].map((c) => c.dataset.state)]));
    const wantCells = want.map((r) => [r.x, r.views.all.state, r.views.within.state, r.views.layers.state]);
    const counts = (k) => api.rows.reduce((m, r) => ({ ...m, [r.views[k].state]: (m[r.views[k].state] ?? 0) + 1 }), {});
    check(`① rows ${seen.length} = the server's ${api.rows.length} in the table's order · every view's state the answer's — 전체 ${JSON.stringify(counts('all'))} · 칸 안 ${JSON.stringify(counts('within'))} · 층 수 ${JSON.stringify(counts('layers'))}`,
      JSON.stringify(seen) === JSON.stringify(wantCells), { seen: seen.slice(0, 3), want: wantCells.slice(0, 3) });
    const head = ((await body.locator('[data-testid=relation-head]').textContent()) ?? '') + ((await body.textContent()) ?? '').includes('함께 나온다 ≠ 때문이다');
    check(`② the head: "${head.slice(0, 70)}" · '함께 나온다 ≠ 때문이다' shown`, head.includes(`롤 ${api.n_points}`) && head.endsWith('true'), head);
    const hatched = await body.locator('[data-testid=relation-cell][data-state=cannot]').evaluateAll((l) => l.filter((e) => !getComputedStyle(e).backgroundImage.includes('gradient')).length);
    check(`③ every '판단 불가' cell is hatched (not hatched: ${hatched})`, hatched === 0, hatched);
    if (OUT) await shot(p, { path: `${OUT}/S7_6_2_relation_d1920.png` });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
