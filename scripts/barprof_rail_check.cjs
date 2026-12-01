// 검토 S7-56b §1-2 (FEEDBACK_1201 B9 · B14 — rc8 에 있던 것): 층 성분 — ① rc8's 추세 띠 beside the profiles (on at first): its
// segments · events from the bar's result bundle · ② 추세(Trend) 표 (the tool row's switch) under them: one row a segment ·
// ③ a segment pressed on the rail → chosen (the group's layer range = its layers — the 3D · FP 차트 follow, as rc8's) · Esc
// → let go · no page error. Usage: NODE_PATH=frontend/node_modules node scripts/barprof_rail_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barprof"]').click();
    const body = p.getByTestId('barprof-body').first();
    await body.locator('[data-testid=event-rail][data-on="1"]').waitFor({ timeout: 60000 }); await p.waitForTimeout(800);
    const segs = Number(await body.locator('[data-testid=event-rail]').getAttribute('data-segments')), ev = Number(await body.locator('[data-testid=event-rail]').getAttribute('data-events'));
    check(`① 추세 띠 on at first: segments ${segs} · events ${ev}`, segs > 0, { segs, ev });
    const win = p.locator('section.core-win:has([data-testid=barprof-body])').first();
    await win.locator('[data-cmd="opt.barprof.trendTable"]').first().click(); await p.waitForTimeout(800);
    const box = await body.locator('[data-testid=barprof-trend]').count(), cmds = await win.locator('[data-cmd^="opt.barprof"]').evaluateAll((es) => es.map((e) => e.getAttribute('data-cmd')));
    const rows = await body.locator('[data-testid=trend-row]').count();
    const none = await body.locator('[data-testid=trend-none]').count();
    check(`② 추세 표 (tool row): box ${box} · rows ${rows}${none ? ' (this bar: every index flat — "추세 구간 없음")' : ''}`, box === 1 && (rows > 0 || none === 1), { rows, box, none, cmds });
    const r0 = await body.getAttribute('data-range');
    await body.locator('[data-testid=rail-seg]').first().click({ force: true }); await p.waitForTimeout(800);
    const r1 = await body.getAttribute('data-range');
    if (OUT) await shot(p, { path: `${OUT}/S7_56b_barprof_rail_d1920.png` });
    await p.keyboard.press('Escape'); await p.waitForTimeout(800);
    const r2 = await body.getAttribute('data-range');
    check(`③ a segment pressed on the rail: the group's range ${r0 ?? '–'} → ${r1 ?? '–'} → Esc ${r2 ?? '–'}`, !r0 && !!r1 && !r2, { r0, r1, r2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
