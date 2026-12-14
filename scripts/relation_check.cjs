// 7단계 차례 6 (S7_차례6_걸음0_관계보기 · 검토 S7-47 §2): the 관계 보기 한눈표 against the server — rows = /eqview/relation's in the
// table's order (state, then |ρ|) · every view cell's state = the answer's · the head says the points and '함께 나온다 ≠
// 때문이다' · no page error. Usage: NODE_PATH=frontend/node_modules node scripts/relation_check.cjs <base> [out dir]
const { chromium } = require('playwright');
const { zoomCheck } = require('./lib/zoomCheck.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, ...(OUT ? { colorScheme: "dark" } : {}) }) /* (pictures dark — 검토 S7-119) */).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.relation"]').first().click();
    const body = p.getByTestId('relation-body').first();
    await body.locator('[data-testid=relation-row]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(400);
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      return (await fetch(`/api/eqview/relation?y=final_margin&dataset=${ds}`)).json(); });
    const ORDER = { strong: 0, weak: 1, none: 2, cannot: 3, part: 4 };
    const want = [...api.rows].sort((a, c) => Number(!!a.part) - Number(!!c.part) || ORDER[a.views.all.state] - ORDER[c.views.all.state] || Math.abs(c.views.all.rho ?? 0) - Math.abs(a.views.all.rho ?? 0));
    const seen = await body.locator('[data-testid=relation-row]').evaluateAll((l) => l.map((e) => [e.dataset.x, ...[...e.querySelectorAll('[data-testid=relation-cell]')].map((c) => c.dataset.state)]));
    const wantCells = want.map((r) => [r.x, r.views.all.state, r.views.within.state, r.views.layers.state]);
    const counts = (k) => api.rows.reduce((m, r) => ({ ...m, [r.views[k].state]: (m[r.views[k].state] ?? 0) + 1 }), {});
    check(`① rows ${seen.length} = the server's ${api.rows.length} in the table's order · every view's state the answer's — 전체 ${JSON.stringify(counts('all'))} · 칸 안 ${JSON.stringify(counts('within'))} · 층 수 ${JSON.stringify(counts('layers'))}`,
      JSON.stringify(seen) === JSON.stringify(wantCells), { seen: seen.slice(0, 3), want: wantCells.slice(0, 3) });
    const head = ((await body.locator('[data-testid=relation-head]').textContent()) ?? '') + ((await body.textContent()) ?? '').includes('함께 나온다 ≠ 때문이다');
    check(`② the head: "${head.slice(0, 70)}" · '함께 나온다 ≠ 때문이다' shown`, head.includes(`롤 ${api.n_points}`) && head.endsWith('true'), head);
    const hatched = await body.locator('[data-testid=relation-cell][data-state=cannot]').evaluateAll((l) => l.filter((e) => !(getComputedStyle(e).backgroundImage.includes('gradient') || /^url\(#/.test(e.querySelector('[data-testid=relation-fig-whisker]')?.getAttribute('fill') ?? ''))).length); // (rc8 relfig: the interval drawn as a hatched bar in the cell's picture · off: the cell's hatch)
    check(`③ every '판단 불가' cell is hatched (not hatched: ${hatched})`, hatched === 0, hatched);
    if (await body.getByTestId('relation-fig-axis').count()) { // (rc8 relfig — S8-6 §4 · S8-6a §3: a picture per cell · part: a point, no whisker · the 0 lines under the head's 0)
      const g = await body.evaluate((el) => { const cells = [...el.querySelectorAll('[data-testid=relation-cell]')], figs = cells.filter((c) => c.querySelector('[data-testid=relation-fig]'));
        const part = [...el.querySelectorAll('[data-testid=relation-cell][data-state=part] [data-testid=relation-fig-whisker]')].length;
        const zeroX = (c) => { const l = c.querySelector('[data-testid=relation-fig] line:nth-of-type(2)'); return l ? Math.round(l.getBoundingClientRect().left) : null; };
        const heads = [...el.querySelectorAll('[data-testid=relation-fig-axis] th span')].filter((s) => s.textContent === '0').map((s) => Math.round(s.getBoundingClientRect().left + s.getBoundingClientRect().width / 2));
        const cols = ['all', 'within', 'layers'].map((k) => [...new Set(cells.filter((c) => c.dataset.view === k).map(zeroX))]);
        return { n: cells.length, figs: figs.length, part, cols, heads }; });
      const lined = g.cols.every((xs, i) => xs.length === 1 && Math.abs(xs[0] - g.heads[i]) <= 2);
      check(`relfig: a picture in every cell (${g.figs} / ${g.n}) · part rows without a whisker (${g.part}) · each column's 0 line one x, under the head's 0 (${JSON.stringify(g.cols)} · ${g.heads})`, g.figs === g.n && g.part === 0 && lined, g);
    }
    // ④ S7-51 §3-1: Y = 최종 마진 — the factors (its parts) are the last group under their head, no state, out of BH (q none)
    { const parts = api.rows.filter((r) => r.part), head = await body.locator('[data-testid=relation-parts-head]').count();
      const lastStates = seen.slice(seen.length - parts.length).map((r) => r[1]);
      check(`④ the margin's parts: ${parts.length} rows last under their head (${head}) · states ${JSON.stringify([...new Set(lastStates)])} · q ${JSON.stringify([...new Set(parts.map((r) => r.views.all.q))])}`,
        parts.length > 0 && head === 1 && lastStates.every((x) => x === 'part' || x === 'cannot') && parts.every((r) => r.views.all.q == null), { parts: parts.length, head, lastStates }); }
    if (OUT) await shot(p, { path: `${OUT}/S7_6_2_relation_d1920.png` });
    // ⑤ 걸음 3 (점 그림): a row pressed → its points' drawing above the table — 전체 = every roll the server gives · 칸 안 = the
    //    rolls of cells with 3 or more · the bins' line · the row's state words as the table's
    { const x0 = await body.locator('[data-testid=relation-row]').first().getAttribute('data-x');
      await body.locator('[data-testid=relation-row]').first().click();
      await body.locator('[data-testid=relation-points]').waitFor({ timeout: 60000 }); await body.locator('[data-testid=relation-plot]').first().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(400);
      const sc = await p.evaluate(async ([x, d]) => (await (await fetch(`/api/eqview/relation/points?y=final_margin&x=${encodeURIComponent(x)}&dataset=${d}`)).json()), [x0, await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.default).id)]);
      const plots = await body.locator('[data-testid=relation-plot]').evaluateAll((l) => l.map((e) => Number(e.dataset.n)));
      const groups = await body.locator('[data-testid=relation-groups]').count();
      const within = sc.points.filter((q) => q.wx != null && q.wy != null).length;
      check(`⑤ 점 그림(${x0}): ${sc.groups ? `groups ${groups}` : `전체 ${plots[0]} = ${sc.n} · 칸 안 ${plots[1]} = ${within} · bins ${(sc.bins ?? []).length}`}`,
        sc.groups ? groups === 1 : plots[0] === sc.n && plots[1] === within && (await body.locator('[data-testid=relation-bins]').count()) === 1, { plots, n: sc.n, within });
      { // (밀도 걸음 2 · 자리 3: over 300 points the plot gets its ground and draws only the lone points on it)
        const gs = await body.locator('[data-testid=relation-plot]').evaluateAll((l) => l.map((e) => ({ n: Number(e.dataset.n), g: e.dataset.ground === '1', cells: e.querySelectorAll('[data-testid=relation-ground] rect').length, dots: e.querySelectorAll('circle').length })));
        check(`밀도 바탕: ${gs.map((x) => `점 ${x.n} → 바탕 ${x.g ? `${x.cells} 칸 · 점 ${x.dots}` : '없음'}`).join(' / ')}`, !!sc.groups || gs.length > 0 && gs.every((x) => x.g === (x.n > 300) && (!x.g || (x.cells > 0 && x.dots < x.n))), gs); }
      if (OUT) await shot(p, { path: `${OUT}/S7_6_3_relation_points_d1920.png` });
      if (!sc.groups) { const z = await zoomCheck(p, body.locator('[data-testid=relation-plot-box]').first(), OUT && `${OUT}/U185b_relation`, '[data-testid=relation-plot] > text:first-of-type'); check(`⑤' U-185 점 그림: ${z.r0} → ${z.r1} · "${z.note}" · Home → ${z.r2}`, z.ok, z); } else check(`⑤' U-185 점 그림: 무리 둘(그림 없음)`, true, {}); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length >= 7 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
