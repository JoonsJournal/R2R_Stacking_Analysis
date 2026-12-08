// 7단계 차례 0 걸음 3-3 (S7_차례0_걸음3_걸음0 §4 · §9): the line under a window's head — the filter slice there when the
// filter narrows the window's target (an equipment picked, its rolls drawn): always one line 28 px · no overflow · four
// windows at 1920 and 1366 (short form '거름 …' when it does not fit) · the same chip as the explorer's, both ways · no line
// with no filter (the body taller by the line). Headless Chrome against a built app.
// Usage: NODE_PATH=frontend/node_modules node scripts/head_line_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3];
const KINDS = ['fprun', 'rollsum', 'rollmatrix', 'rolltrend'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id; return (await (await fetch(`/api/explorer?dataset=${ds}`)).json()); });
    const one = api.equipments.find((e) => e.products.length === 1 && e.products[0].rolls.length >= 3);
    const other = api.equipments.find((e) => e.equip !== one.equip);
    const slice = p.getByTestId('slice-explorer'); await slice.waitFor({ timeout: 30000 });
    // the filter: two equipment (the explorer's slice)
    await slice.locator('[data-slice=eq] .baro-slice-open').click(); await p.waitForTimeout(300);
    for (const id of [one.equip, other.equip]) await p.locator(`[data-testid=slice-list-eq] [data-item="${id}"] input`).check();
    await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    await p.locator('[role=treeitem][aria-level="2"]', { hasText: one.equip }).first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    for (const k of KINDS) { await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(1500); }
    await p.waitForTimeout(2500);
    const lines = () => p.evaluate(() => [...document.querySelectorAll('.core-win:not(.core-win-empty)')].map((w) => {
      const u = w.querySelector('[data-testid=win-under]'), body = w.querySelector('.core-win-body');
      return { under: !!u && u.getBoundingClientRect().height > 0, /* (a line with nothing in it is hidden — night_1209) */ h: u ? Math.round(u.getBoundingClientRect().height) : 0, over: u ? u.scrollWidth - u.clientWidth : 0, tight: u?.getAttribute('data-tight') ?? null,
        text: (u?.textContent ?? '').replace(/\s+/g, ' ').trim(), w: Math.round(w.getBoundingClientRect().width), body: Math.round(body?.getBoundingClientRect().height ?? 0) };
    }));
    const judge = (tag, L) => check(`${tag}: ${L.length} windows · the line in each (${L.filter((x) => x.under).length}) · 28 px (${[...new Set(L.map((x) => x.h))].join()}) · no overflow (${Math.max(0, ...L.map((x) => x.over))}) · tight ${L.map((x) => x.tight).join('')} · "${L[0]?.text.slice(0, 40)}"`,
      L.length === 4 && L.every((x) => x.under && x.h === 28 && x.over <= 0 && (/설비 2/.test(x.text) || (x.tight === '1' && /거름 2/.test(x.text)))), L);
    const L1 = await lines();
    judge('1920', L1);
    if (OUT) await shot(p, { path: `${OUT}/S7_3_head_line_d1920_four.png` });
    await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(1500);
    const L2 = await lines();
    judge('1366 × 768', L2);
    if (OUT) await shot(p, { path: `${OUT}/S7_3_head_line_d1366_four.png` });
    // narrower still (760 — a window under the slice's width): the short form · wide again: the full form back
    await p.setViewportSize({ width: 760, height: 768 }); await p.waitForTimeout(1500);
    const L4 = await lines();
    if (OUT) await shot(p, { path: `${OUT}/S7_3_head_line_d760_four.png` });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(1500);
    const L5 = await lines();
    // (said, not judged: windows do not go under the frame's smallest width — 396 here — and one part fits there; the
    //  short form is judged when a second part comes to the line — 7-나)
    console.log(`(said: 760 wide — windows ${L4.map((y) => y.w).join()} · tight ${L4.map((y) => y.tight).join('')} · overflow ${Math.max(0, ...L4.map((y) => y.over))} · "${L4[0]?.text}" · 1920 again tight ${L5.map((y) => y.tight).join('')})`);
    check(`760 wide: still one line 28 px · no overflow (${Math.max(0, ...L4.map((y) => y.over))})`, L4.every((y) => y.h === 28 && y.over <= 0) && L5.every((y) => y.h === 28), { L4, L5 });
    // the other way: a window's slice changes the explorer's (its ✕ — or, short, its ✕ lets all go)
    const w0 = p.locator('.core-win:not(.core-win-empty)').first();
    const x = w0.locator('[data-testid=win-under] [data-cmd="slice.clear.eq"], [data-testid=win-under] [data-cmd="slice.clearAll"]').first();
    await x.click(); await p.waitForTimeout(800);
    const ex = (await slice.locator('[data-slice=eq]').innerText()).trim();
    const L3 = await lines();
    // (7-나 걸음 2: a roll · Bar window keeps the context strip on that line — the slice's chips go; a window without the strip
    //  loses the line and its body grows by it)
    const st = await p.locator('section.core-win').evaluateAll((es) => es.map((e) => ({ slice: e.querySelectorAll('[data-testid=win-under] [data-cmd^="slice."]').length, ctx: !!e.querySelector('[data-testid=ctx-band]') })));
    check(`a window's ✕ → the explorer's chip '${ex}' · no slice chip left (${st.map((x) => x.slice).join()}) · without the strip: no line, the body taller (${L3.map((y, i) => (st[i]?.ctx ? 'ctx' : y.body - L1[i].body)).join()})`,
      /설비 전부/.test(ex) && st.every((x) => x.slice === 0) && L3.every((y, i) => st[i]?.ctx || (!y.under && y.body - L1[i].body >= 28 && y.body - L1[i].body <= 30)), { ex, st, L3: L3.map((y) => y.body), L1: L1.map((y) => y.body) });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
