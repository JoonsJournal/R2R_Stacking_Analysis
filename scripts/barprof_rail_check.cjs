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
    // ② (NOTE_1201b: the table is the detail pane's '결과' tab — the window's own answer through the frame's new place)
    await body.click({ position: { x: 30, y: 30 } }).catch(() => {}); await p.keyboard.press('Control+.'); await p.waitForTimeout(400);
    if (!(await p.getByTestId('detail').count())) { await p.keyboard.press('Control+.'); await p.waitForTimeout(400); }
    await p.locator('[role=tab][id=dtab-result], [role=tab][data-tab=result]').first().click(); await p.waitForTimeout(800);
    const part = p.getByTestId('detail-part-result'), box = await part.locator('[data-testid=barprof-result]').count();
    const rows = await part.locator('[data-testid=trend-row]').count(), none = await part.locator('[data-testid=trend-none]').count();
    check(`② 추세 표 = 상세 창 '결과' 탭: part ${box} · rows ${rows}${none ? ' (this bar: every index flat)' : ''} · not in the body ${!(await body.locator('[data-testid=trend-row], [data-testid=trend-none]').count())}`,
      box === 1 && (rows > 0 || none === 1) && !(await body.locator('[data-testid=trend-row], [data-testid=trend-none]').count()), { box, rows, none });
    const r0 = await body.getAttribute('data-range');
    await body.locator('[data-testid=rail-seg]').first().click({ force: true }); await p.waitForTimeout(800);
    const r1 = await body.getAttribute('data-range');
    if (OUT) await shot(p, { path: `${OUT}/S7_56b_barprof_rail_d1920.png` });
    await p.keyboard.press('Escape'); await p.waitForTimeout(800);
    const r2 = await body.getAttribute('data-range');
    check(`③ a segment pressed on the rail: the group's range ${r0 ?? '–'} → ${r1 ?? '–'} → Esc ${r2 ?? '–'}`, !r0 && !!r1 && !r2, { r0, r1, r2 });
    { // (검토 S7-136: a part-of-the-bar segment (zigzag-like) — one Esc lets go of it and its range (it took two: the frame's Esc
      //  re-rendered the rail mid-dispatch)
      const n = Number(await body.getAttribute('data-layers') ?? 0) || 0;
      const ks = await body.locator('[data-testid=rail-seg]').evaluateAll((es) => es.map((e) => Number(e.getAttribute('data-k1')) - Number(e.getAttribute('data-k0')) + 1));
      const part = ks.findIndex((w) => n ? w < n : w < Math.max(...ks));
      if (part >= 0) {
        await body.locator('[data-testid=rail-seg]').nth(part).click({ force: true }); await p.waitForTimeout(800);
        const q1 = await body.getAttribute('data-range'), c1 = await body.locator('[data-testid=rail-seg][data-chosen="1"]').count();
        await p.keyboard.press('Escape'); await p.waitForTimeout(800);
        const q2 = await body.getAttribute('data-range'), c2 = await body.locator('[data-testid=rail-seg][data-chosen="1"]').count();
        check(`③′ a part-of-the-bar segment (#${part}): range ${q1 ?? '–'} · chosen ${c1} → one Esc → range ${q2 ?? '–'} · chosen ${c2}`, !!q1 && c1 === 1 && !q2 && c2 === 0, { q1, c1, q2, c2 });
      } else console.log('(③′ said: no part-of-the-bar segment on this bar)');
    }
    // ④ (S7-58 · NOTE_1201b §1): rc8's row left the body — the tool · 값 맞춤 on the tool row
    const inBody = await body.locator('[data-testid=profile-tool], [data-testid=profile-full], [data-testid=profile-fit]').count();
    await win.locator('.core-win-tools [data-cmd="opt.barprof.tool.pan"]').first().click(); await p.waitForTimeout(400);
    const tool = await body.locator('[data-testid=layer-profiles]').getAttribute('data-tool'), fit = await win.locator('.core-win-tools [data-cmd="barprof.fit"]').count();
    await p.waitForTimeout(6000); if (OUT) await shot(p, { path: `${OUT}/S7_58_barprof_tools_d1920.png` });
    check(`④ the body's own buttons ${inBody} · the tool row's 이동 → tool ${tool} · 값 맞춤 on the tool row ${fit}`, inBody === 0 && tool === 'pan' && fit === 1, { inBody, tool, fit });
    // ⑤ (12/1): 넓게 보기 — the lane heads do not run into each other (each one's box left of the next's)
    const over = async () => body.locator('[data-testid=rail-head-lane]').evaluateAll((ts) => { const r = ts.map((t) => t.getBBox()); let n = 0; r.forEach((b, i) => { if (i && b.x < r[i - 1].x + r[i - 1].width + 2) n++; }); return { n, lanes: r.length }; });
    const was = await body.locator('[data-wide]').first().getAttribute('data-wide');
    if (was !== '1') { await body.locator('[data-testid=rail-head]').first().click(); await p.waitForTimeout(500); }
    const wideOn = await body.locator('[data-wide]').first().getAttribute('data-wide'), ov = await over();
    if (OUT) await shot(p, { path: `${OUT}/S7_58_rail_wide_d1920.png` });
    if (was !== '1') { await body.locator('[data-testid=rail-head]').first().click(); await p.waitForTimeout(300); } // (as it was)
    check(`⑤ 넓게 보기 (${wideOn}): ${ov.lanes} heads · closer than 2 px to the next ${ov.n}`, wideOn === '1' && ov.lanes > 3 && ov.n === 0, ov);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length >= 5 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1); // (③′ — a part-of-the-bar segment — makes six when the bar has one)
})();
