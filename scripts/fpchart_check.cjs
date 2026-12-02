// 차례 5 — the second exemplar (④'s FP 차트 — V070_13c I · ARCH_요약 3장), grown with its steps. Steps 1 ~ 3: the kind is
// registered — its open command on the Bar 분석 tab (group 카메라). Step 4: rc8's FP window in the 2판 window — its bar
// one at a time (i / n), the chart fills the window, the camera from the tool row · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fpchart_check.cjs <base url>
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { menuLine } = require('./lib/menuLine.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');

const [BASE, OUT] = process.argv.slice(2); // (OUT: the step-6 photo's folder)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(200);
    const open = p.locator('.core-ribbon [data-cmd="open.fpchart"]').first();
    const st = [await open.count(), (await open.textContent())?.trim()];
    check(`steps 1 ~ 3: 'FP 차트' on the Bar 분석 tab`, st[0] === 1 && st[1]?.includes('FP 차트'), st);
    // step 4: a roll chosen → the window draws rc8's FP window for its bars one at a time (the frame says i / n)
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p); /* (걸음 2-4: bars through 넘기기) */
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(150);
    await open.click();
    const body = p.locator('[data-testid=fpchart-body]').first();
    await body.locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
    const win = p.locator('.core-win', { has: body }).first();
    const count = await win.locator('.core-win-count').textContent();
    const titleX = await body.locator('[data-testid=fp-chart-x]').textContent();
    check(`step 4: the window draws the chart of its bar — X · Y (${(titleX ?? '').slice(0, 16)}…) · the frame's count "${count}"`, /^1 \/ \d+$/.test(count ?? '') && (await body.locator('[data-testid=fp-chart-y]').count()) === 1, { count, titleX });
    const head = (await win.locator('.core-win-target').textContent())?.trim();
    check(`step 4 · S4-27: the head names the bar drawn ("${head}")`, /^Bar ?\d+ · R\d+ · EQ\d+ · CM\d+$/.test(head ?? ''), head);
    // S4-60 (ㄱ): the body's own browser tooltips become the frame's — the body not edited (rc8's FP window: `title` on its
    // buttons · SVG `<title>` on its lines): a button hovered → the frame's tooltip with its words, no `title` left on it;
    // a limit line (1 px — the pointer's event sent to it) → its words in the frame's tooltip, its SVG title emptied
    const titles0 = await body.evaluate((e) => ({ attr: e.querySelectorAll('[title]').length, svg: [...e.querySelectorAll('title')].filter((t) => t.textContent).length }));
    if (titles0.attr === 0) check(`S4-60 (ㄱ): no browser title on the body's buttons (0 — the inner tool row is the frame's since 차례 1 걸음 11)`, true);
    else {
      const tb = await body.locator('[title]').first().elementHandle(), tWords = await tb.getAttribute('title'); // (the element itself — a locator would find the next one)
      await tb.hover(); await p.waitForTimeout(1100);
      const tTip = (await p.locator('.core-tip').textContent().catch(() => '')) ?? '';
      const tLeft = await tb.evaluate((e) => e.getAttribute('title'));
      check(`S4-60 (ㄱ): a button's title (${titles0.attr} in the body) → the frame's tooltip ("${tTip.slice(0, 24)}…") · none left`, !!tWords && tTip.startsWith(tWords.slice(0, 12)) && tLeft == null, { tWords, tTip, tLeft });
    }
    const lim = body.locator('[data-testid=fp-chart-x] [data-testid=fp-limit]').first();
    const lWords = await lim.evaluate((e) => e.querySelector('title')?.textContent ?? '');
    await lim.dispatchEvent('pointerover', { clientX: 700, clientY: 500 }); await p.waitForTimeout(1100);
    const lTip = (await p.locator('.core-tip').textContent().catch(() => '')) ?? '';
    const lLeft = await lim.evaluate((e) => [e.querySelector('title')?.textContent ?? '', e.getAttribute('data-tip')]);
    check(`S4-60 (ㄱ): an SVG title (${titles0.svg} in the body — "${lWords.slice(0, 16)}…") → the frame's tooltip · emptied`, !!lWords && lTip.includes(lWords.slice(0, 10)) && lLeft[0] === '' && lLeft[1] === lWords, { lWords, lTip, lLeft });
    await p.mouse.move(5, 300); await p.waitForTimeout(300);
    const sz = await body.locator('[data-testid=fp-chart-x] svg').first().boundingBox();
    const wb = await win.locator('.core-win-body').boundingBox();
    check(`step 4: the chart fills the window (${Math.round(sz.width)} × ${Math.round(sz.height)} in ${Math.round(wb.width)} × ${Math.round(wb.height)})`, sz.width > wb.width * 0.4 && sz.height > wb.height * 0.6, { sz, wb });
    // the camera is the window's option: FP2 from the frame's tool row → the chart is FP2's
    await win.locator('.core-win-tools [data-cmd="opt.fpchart.cam"]').click(); await p.waitForTimeout(200);
    await p.locator('[data-list="opt.fpchart.cam"] [data-cmd="opt.fpchart.cam.FP2"]').click(); await p.waitForTimeout(1200);
    const titleX2 = await body.locator('[data-testid=fp-chart-x]').textContent();
    check(`step 4: the camera from the tool row (the window's option) — the chart follows (${(titleX2 ?? '').slice(0, 16)}…)`, (titleX2 ?? '').includes('FP2_DX'), titleX2);
    { // 5단계 차례 1 걸음 9 · 11: rc8's tool row is the frame's — the inner row not drawn; its buttons that are not options are
      // the window's commands (전체 범위 · 값 맞춤 in the tool row · 그림 · 표 on the kind's ribbon tab)
      const inner = await body.locator('[data-testid=fp-tools]').count();
      const tl = await win.locator('.core-win-tools [data-cmd="fpchart.full"], .core-win-tools [data-cmd="fpchart.valueFit"]').count();
      check(`step 11: no inner tool row (${inner}) · 전체 범위 · 값 맞춤 in the frame's tool row (${tl})`, inner === 0 && tl === 2, { inner, tl });
      const ticks = () => body.locator('[data-testid=fp-chart-x] svg').first().evaluate((e) => [...e.querySelectorAll('text')].map((t) => t.textContent).filter((x) => /^\d+$/.test(x ?? '')).join(','));
      const t0 = await ticks();
      const g = await body.locator('[data-testid=fp-chart-x] svg').first().boundingBox();
      await p.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.3); await p.mouse.down();
      await p.mouse.move(g.x + g.width * 0.5, g.y + g.height * 0.6, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
      await body.locator('[data-testid=fp-sel-range]').click(); await p.waitForTimeout(600);
      const t1 = await ticks();
      await win.locator('.core-win-tools [data-cmd="fpchart.full"]').click(); await p.waitForTimeout(600);
      const t2 = await ticks();
      check(`step 9: a layer range chosen (${t1}) — 전체 범위 from the tool row: the whole bar again (${t2})`, t1 !== t0 && t2 === t0, { t0, t1, t2 });
      await p.click(`.core-ribbon-tabs [data-tab="win.fpchart"]`).catch(() => {});
      const files = [];
      for (const id of ['fpchart.png', 'fpchart.xlsx']) {
        const btn = p.locator(`.core-ribbon [data-cmd="${id}"]`).first();
        const dl = p.waitForEvent('download', { timeout: 15000 }).catch(() => null);
        await btn.click().catch(() => {});
        const d = await dl; files.push(d ? d.suggestedFilename() : null);
      }
      check(`step 9: 그림 · 표 from the kind's ribbon tab — files (${files.join(' · ')})`, files.every(Boolean) && /\.png$/.test(files[0]) && /\.xlsx$/.test(files[1]), files);
      // 차례 1 걸음 8: what is under the pointer — the frame's tooltip (the chart's own tip not drawn) · a right click — the
      // frame's quick menu for the bar · a double click — the detail pane on the bar (U-43), the page stays
      const pl = await body.locator('[data-testid=fp-chart-x] svg').first().boundingBox();
      await p.mouse.move(pl.x + pl.width * 0.5, pl.y + pl.height * 0.45); await p.waitForTimeout(700);
      const ftip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '').trim(), own = await body.locator('[data-testid=fp-tip]').count();
      check(`step 8: the pointer over a layer — the frame's tooltip ("${ftip.slice(0, 30)}") · the chart's own tip ${own}`, /^\d+층 · /.test(ftip) && own === 0, { ftip, own });
      await p.mouse.move(pl.x + pl.width * 0.5, pl.y - 60); await p.waitForTimeout(300);
      const gone = await p.locator('.core-tip').count();
      check(`step 8: away from the chart — the tooltip goes (${gone})`, gone === 0, gone);
      await p.mouse.click(pl.x + pl.width * 0.5, pl.y + pl.height * 0.45, { button: 'right' }); await p.waitForTimeout(400);
      const qm = p.locator('[data-testid=quick-menu]');
      const qhead = (await qm.locator('.core-menu-head').textContent().catch(() => '')) ?? '';
      check(`step 8: a right click — the frame's quick menu for the bar ("${qhead}")`, (await qm.count()) === 1 && /Bar ?\d+/.test(qhead), qhead);
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      const url0 = p.url();
      await p.mouse.dblclick(pl.x + pl.width * 0.5, pl.y + pl.height * 0.45); await p.waitForTimeout(1200);
      const dh = (await p.locator('[data-testid=detail-head]').textContent().catch(() => '')) ?? '', dp = (await p.locator('[data-testid=detail]').textContent().catch(() => '')) ?? '';
      check(`step 8: a double click — the detail pane on the bar ("${dh.slice(0, 24)}" · ${(dp.match(/Bar\s?\d+/) ?? [''])[0]}) — the page stays`, /Bar\s?\d+/.test(dp) && p.url() === url0, { dh, dp: dp.slice(0, 100) });
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      // 차례 1 걸음 10 (UI_02 B-20 · B-22 · B-27): ↑ the chosen layer + 1 · Shift + ↑ + 10 (the shown layers — parity) · Home the
      // whole bar · Shift + F10 the frame's quick menu
      const chart = body.locator('[data-testid=fp-chart-x]');
      const sel = async () => Number(await chart.getAttribute('data-sel'));
      await p.mouse.click(pl.x + pl.width * 0.5, pl.y + pl.height * 0.5); await p.waitForTimeout(400);
      const k0 = await sel();
      await p.keyboard.press('ArrowUp'); await p.waitForTimeout(250); const k1 = await sel();
      await p.keyboard.press('Shift+ArrowUp'); await p.waitForTimeout(250); const k2 = await sel();
      await p.keyboard.press('ArrowDown'); await p.waitForTimeout(250); const k3 = await sel();
      check(`step 10: ↑ ↓ the chosen layer (${k0} → ${k1} → Shift ${k2} → ${k3})`, k0 > 0 && k1 > k0 && k1 - k0 <= 2 && k2 - k1 >= 10 && k2 - k1 <= 20 && k3 < k2, { k0, k1, k2, k3 });
      const ticks2 = () => chart.locator('svg').first().evaluate((e) => [...e.querySelectorAll('text')].map((t) => t.textContent).filter((x) => /^\d+$/.test(x ?? '')).join(','));
      const h0 = await ticks2();
      await p.mouse.move(pl.x + pl.width * 0.5, pl.y + pl.height * 0.3); await p.mouse.down();
      await p.mouse.move(pl.x + pl.width * 0.5, pl.y + pl.height * 0.6, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(300);
      await body.locator('[data-testid=fp-sel-range]').click(); await p.waitForTimeout(500);
      const h1 = await ticks2();
      // (the value axis zoomed too — the zoom key + the wheel over its numbers; 자동 값 맞춤 off from the quick menu first:
      //  with it on, the range alone fits the values again — Home's own part is the value axis)
      await p.mouse.click(pl.x + pl.width * 0.5, pl.y + pl.height * 0.5, { button: 'right' }); await p.waitForTimeout(300);
      await (await menuLine(p, 'opt.fpchart.autoFit')).click(); await p.waitForTimeout(400);
      await p.mouse.move(pl.x + pl.width * 0.5, pl.y + pl.height - 8);
      for (const k of ['Meta', 'Control']) { await p.keyboard.down(k); await p.mouse.wheel(0, -300); await p.keyboard.up(k); await p.waitForTimeout(200); }
      const vz1 = await chart.getAttribute('data-vzoom');
      await p.mouse.move(pl.x + pl.width * 0.5, pl.y + pl.height * 0.5); await p.keyboard.press('Home'); await p.waitForTimeout(500);
      const h2 = await ticks2(), vz2 = await chart.getAttribute('data-vzoom');
      check(`step 10: Home — the whole bar again (${h1} → ${h2}) · the value axis too (zoomed ${vz1} → ${vz2})`, h1 !== h0 && h2 === h0 && vz1 === '1' && vz2 === '0', { h0, h1, h2, vz1, vz2 });
      await p.mouse.click(pl.x + pl.width * 0.5, pl.y + pl.height * 0.5, { button: 'right' }); await p.waitForTimeout(300);
      await (await menuLine(p, 'opt.fpchart.autoFit')).click(); await p.waitForTimeout(400); // (back on)
      // (the chart takes keys under the mouse or holding the focus — the menu line just clicked may lie below the chart once
      // the menu grows: 733dc8f's new kind pushed 'autoFit' 25 px past it, and the step failed with the product unchanged)
      await p.mouse.move(pl.x + pl.width * 0.5, pl.y + pl.height * 0.5); await p.waitForTimeout(100);
      await p.keyboard.press('Shift+F10'); await p.waitForTimeout(400);
      const mk = (await p.locator('[data-testid=quick-menu] .core-menu-head').textContent().catch(() => '')) ?? '';
      check(`step 10: Shift + F10 — the frame's quick menu for the bar ("${mk}")`, /Bar ?\d+/.test(mk), mk);
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    }
    // step 5 (ARCH_05 6.8 — the mark layer): a layer picked moves the mark only — the value layer is not built again
    // (data-vrev — how many times it was built); a parity changed builds it again (the counter counts); the time from the
    // press to the mark, 20 picks (the gate's 150 ms p95 — measured on a production build)
    const cx = body.locator('[data-testid=fp-chart-x]');
    const vrev = () => cx.locator('[data-testid=fp-values]').getAttribute('data-vrev');
    await p.evaluate(() => {
      const el = document.querySelector('[data-testid=fpchart-body] [data-testid=fp-chart-x]');
      window.__t = []; let t0 = 0;
      el.addEventListener('pointerdown', () => { t0 = performance.now(); }, true);
      new MutationObserver(() => { if (!t0) return; const a = t0; t0 = 0; requestAnimationFrame(() => window.__t.push(performance.now() - a)); }).observe(el, { attributes: true, attributeFilter: ['data-sel'] });
    });
    const plot = await cx.locator('svg').first().boundingBox();
    { // 5단계 차례 0-가 (review G4 §3): the body never subscribes to the marks — twenty pointer positions, its draws the same
      // (≈ 2.5 s — longer than the frame's 2 s job poll, which drew every body again until 0-가)
      const moves = async () => { for (let i = 0; i < 20; i++) { await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * (0.15 + 0.035 * i)); await p.waitForTimeout(120); } await p.waitForTimeout(300); };
      await p.waitForTimeout(800);
      const ra = await body.getAttribute('data-renders');
      await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.1); await p.waitForTimeout(800); // (into the chart once)
      const r0 = await body.getAttribute('data-renders'); await moves();
      const r1 = await body.getAttribute('data-renders');
      check(`0-가: twenty pointer positions — the body drawn ${r0} → ${r1} (the same · coming into the chart: ${ra} → ${r0})`, r0 != null && r0 === r1, { ra, r0, r1 });
    }
    const v0 = await vrev(), sels = new Set();
    for (let i = 0; i < 20; i++) {
      await p.mouse.click(plot.x + plot.width * 0.5, plot.y + plot.height * (0.15 + 0.035 * i)); await p.waitForTimeout(250);
      sels.add(await cx.getAttribute('data-sel'));
    }
    const v1 = await vrev();
    const ts = await p.evaluate(() => window.__t.slice().sort((a, b) => a - b));
    const p95 = ts.length ? ts[Math.min(ts.length - 1, Math.ceil(ts.length * 0.95) - 1)] : null;
    check(`step 5: 20 layers picked (${sels.size} marks) — the value layer built ${v0} → ${v1} (not again)`, sels.size >= 15 && v0 === v1 && (await cx.locator('[data-testid=fp-selected]').count()) === 1, { v0, v1, sels: [...sels] });
    check(`step 5: the time from the press to the mark — p95 ${p95?.toFixed(1)} ms of ${ts.length} (≤ 150)`, ts.length >= 15 && p95 <= 150, ts);
    await win.locator('.core-win-tools [data-cmd="opt.fpchart.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.fpchart.parity"] [data-cmd="opt.fpchart.parity.odd"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(800);
    const v2 = await vrev();
    check(`step 5: a parity changed builds the values again (${v1} → ${v2} — the counter counts)`, Number(v2) > Number(v1), { v1, v2 });
    await win.locator('.core-win-tools [data-cmd="opt.fpchart.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.fpchart.parity"] [data-cmd="opt.fpchart.parity.all"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(500);
    { // step 6 (ARCH_05 6.9 ④): the channels through the window — the value kind given by the opening command (U-27), two FP
      // 차트 windows and the FP 연속 차트 following one group (a layer chosen · the pointer), dark 1920 × 1080
      const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
      q.on('pageerror', (x) => errors.push(`step 6: ${String(x).slice(0, 200)}`));
      const asked = { series: 0, bar: 0 }, bad = [];
      q.on('request', (r) => { const u = r.url(); if (/\/fp-series\?/.test(u)) asked.series++; if (/\/api\/bar\?/.test(u)) asked.bar++; });
      q.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/')) bad.push(`${r.status()} ${r.url().split('?')[0]}`); });
      await q.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1200);
      if (await q.locator('[data-testid=start]').count()) { await q.click('[data-testid=start] [data-cmd="dialog.close"]'); await q.waitForTimeout(150); }
      if ((await q.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await q.click('.core-merged-right [data-cmd="theme"]'); await q.waitForTimeout(300); }
      const row = (l, n) => q.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await q.waitForTimeout(400);
      await row(4, 0).click(); await q.waitForTimeout(200);
      await q.click('.core-ribbon-tabs [data-tab="tab.home"]'); await q.click('[data-cmd="arrange.tile"]');
      await q.click('.core-rbtn[data-cmd="open.fprun"]');
      const fr = q.locator('.core-win', { has: q.locator('[data-testid=fprun-body]') }).first();
      await fr.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 });
      await fr.locator('.core-win-tools [data-cmd="opt.fprun.value"]').click(); await q.waitForTimeout(200);
      await q.locator('[data-list="opt.fprun.value"] [data-cmd="opt.fprun.value.raw"]').click(); await q.waitForTimeout(800);
      const frValue = (await fr.locator('.core-win-tools [data-cmd="opt.fprun.value"]').textContent())?.trim();
      // (the FP 연속 차트 in use) → FP 차트 from the ribbon: it takes the value kind looked at
      // (걸음 2-4 — U-153: the FP 차트 takes bars — the roll's, through 넘기기; the FP 연속 차트 stays (it reads the bars' roll). The
      //  3D that line opens is closed again; it asked for the bar — the one ask counted)
      const asked0 = { ...asked }; // (counted from here: the 3D asks for the bar — the FP 차트 windows after it take the store's answer)
      await rollToBars(q, { keep: true });
      await q.locator('.core-win:has([data-testid=bar3d-body]) [data-cmd="win.close"]').click(); await q.waitForTimeout(800);
      await fr.locator('.core-win-head').click({ position: { x: 30, y: 8 } }); await q.waitForTimeout(150);
      await q.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await q.click('.core-rbtn[data-cmd="open.fpchart"]'); // (S7-58 §4: 홈 keeps four kinds — FP 차트 is on its Bar tab)
      const fcs = q.locator('.core-win', { has: q.locator('[data-testid=fpchart-body]') });
      await fcs.first().locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 });
      const c1 = fcs.nth(0);
      const v1 = (await c1.locator('.core-win-tools [data-cmd="opt.fpchart.value"]').textContent())?.trim();
      check(`step 6: opened from the FP 연속 차트 (value "${frValue}") — the FP 차트 takes it ("${v1}" — U-27)`, !!frValue && v1 === frValue && frValue.includes('측정'), { frValue, v1 });
      // a second FP 차트 (from the first in use) — camera FP2
      // (rc5 #1: the ribbon brings the open FP 차트 forward — U-172 ②; a second one is its 새 창으로 복제 from the head)
      await c1.locator('.core-win-name').click({ button: 'right' }); await q.waitForTimeout(150); await q.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click();
      await q.click('.core-ribbon-tabs [data-tab="tab.home"]'); await q.click('[data-cmd="arrange.tile"]'); await q.waitForTimeout(300); // (three windows: 2 × 2 — as rc4's grown layout)
      await fcs.nth(1).locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 });
      const c2 = fcs.nth(1);
      await c2.locator('.core-win-tools [data-cmd="opt.fpchart.cam"]').click(); await q.waitForTimeout(200);
      await q.locator('[data-list="opt.fpchart.cam"] [data-cmd="opt.fpchart.cam.FP2"]').click(); await q.waitForTimeout(1500);
      // 5단계 차례 1 걸음 7: the asks are the frame's store's — two FP 차트 of one bar (the same value kind) ask once
      check(`step 7: the 3D and two FP 차트 of one bar — the bar asked ${asked.bar - asked0.bar} · its FP series ${asked.series - asked0.series} (once each — the frame's store)`,
        asked.bar - asked0.bar === 1 && asked.series - asked0.series === 1, { asked, asked0 });
      // a layer chosen in the first → marked in the second · named in the FP 연속 차트
      const x1 = c1.locator('[data-testid=fp-chart-x]'), x2 = c2.locator('[data-testid=fp-chart-x]');
      const pb = await x1.locator('svg').first().boundingBox();
      await q.mouse.click(pb.x + pb.width * 0.5, pb.y + pb.height * 0.42); await q.waitForTimeout(900);
      const s1 = await x1.getAttribute('data-sel'), s2 = await x2.getAttribute('data-sel');
      const frText = (await fr.innerText()) + ' ' + (await fr.locator('[data-tip]').evaluateAll((e) => e.map((x) => x.dataset.tip).join(' '))); // (a narrow window's notes are icons — their words in the tip)
      check(`step 6: a layer chosen in one FP 차트 (${s1}층) — the other marks it (${s2}층 · FP2) · the FP 연속 차트 names it`, !!s1 && s1 === s2 && frText.includes(`${s1}층`), { s1, s2, fr: frText.slice(0, 200) });
      // the second chooses another — the first follows (both ways)
      const pb2 = await x2.locator('svg').first().boundingBox();
      await q.mouse.click(pb2.x + pb2.width * 0.5, pb2.y + pb2.height * 0.7); await q.waitForTimeout(900);
      const t1 = await x1.getAttribute('data-sel'), t2 = await x2.getAttribute('data-sel');
      check(`step 6: chosen in the second (${t2}층) — the first follows (${t1}층)`, !!t2 && t2 !== s2 && t1 === t2, { t1, t2 });
      // the pointer: over the first → the second shows the layer (its hover layer); away → gone
      await q.mouse.move(pb.x + pb.width * 0.5, pb.y + pb.height * 0.3); await q.mouse.move(pb.x + pb.width * 0.52, pb.y + pb.height * 0.3); await q.waitForTimeout(500);
      const h2 = await c2.locator('[data-testid=fp-hover]').count();
      if (OUT) await shot(q, { path: `${OUT}/S5_6_d1920_group.png` });
      await q.mouse.move(5, 300); await q.waitForTimeout(500);
      const h2b = await c2.locator('[data-testid=fp-hover]').count();
      check(`step 6: the pointer over one — the other shows it (${h2}) · away — gone (${h2b})`, h2 > 0 && h2b === 0, { h2, h2b });
      // the other way: a point chosen in the FP 연속 차트 — the FP 차트 goes to that bar (the frame's current one) and marks its layer
      const before = await c1.locator('.core-win-count').textContent();
      const cv = await fr.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
      await q.mouse.click(cv.x + cv.width * 0.35, cv.y + cv.height * 0.5); await q.waitForTimeout(2500); await q.mouse.move(5, 300);
      const after = await c1.locator('.core-win-count').textContent();
      const headAfter = (await c1.locator('.core-win-target').textContent())?.trim();
      const r1 = await x1.getAttribute('data-sel'), r2 = await x2.getAttribute('data-sel');
      const note = await fr.locator('[data-tip]').evaluateAll((e) => e.map((x) => x.dataset.tip).find((t) => /Bar\d+ · \d+층/.test(t ?? '')) ?? (document.querySelector('.core-win-tools')?.textContent ?? ''));
      check(`step 6: a point chosen in the FP 연속 차트 (${(/Bar\d+ · \d+층/.exec(await fr.innerText() + ' ' + note) ?? ['?'])[0]}) — both FP 차트 go there (${before} → ${after} · "${headAfter}") and mark ${r1}층 · ${r2}층`, before !== after && (/^Bar ?(\d+) · /.exec(headAfter ?? '') ?? [])[1] === (/Bar(\d+) · \d+층/.exec(await fr.innerText() + ' ' + note) ?? [])[1] && !!r1 && r1 === r2 && (await fr.innerText() + ' ' + note).includes(`${r1}층`), { before, after, r1, r2, note });
      check(`step 7: no 4xx · 5xx asked (${bad.length})`, bad.length === 0, bad.slice(0, 4));
      check(`step 6: dark 1920 — the windows in the photo (FP 연속 차트 1 · FP 차트 ${await fcs.count()})`, (await fcs.count()) === 2 && (await q.evaluate(() => document.documentElement.dataset.theme)) === 'dark', OUT ?? 'no photo folder');
      await q.context().close();
    }
    { // step 15 (ARCH_07 6.2 — 5단계 차례 1 걸음 15 켬): a build given out — without `?unfinished` both open here, unmarked
      const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
      await q.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1200);
      if (await q.locator('[data-testid=start]').count()) { await q.click('[data-testid=start] [data-cmd="dialog.close"]'); await q.waitForTimeout(150); }
      const row = (l, n) => q.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await q.waitForTimeout(400);
      await row(4, 0).click(); await q.waitForTimeout(200); await rollToBars(q); /* (걸음 2-4: bars through 넘기기) */
      // (S7-58 §4: 홈 keeps four kinds — each read on its own tab: FP 연속 차트 on 롤 분석 · FP 차트 on Bar 분석)
      const fc = q.locator('.core-rbtn[data-cmd="open.fpchart"]'), fr = q.locator('.core-rbtn[data-cmd="open.fprun"]');
      await q.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await q.waitForTimeout(150);
      const frBadges = await fr.first().locator('[data-badge]').count();
      await q.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await q.waitForTimeout(150);
      const marks = [await fc.first().locator('[data-badge]').getAttribute('data-badge').catch(() => null), frBadges];
      await fc.first().click(); await q.waitForTimeout(2500);
      const where = new URL(q.url());
      const drawn = await q.locator('[data-testid=fpchart-body] [data-testid=fp-chart-x]').count();
      check(`step 15: a build given out — FP 차트 unmarked (${marks[0]}) opens here (${where.pathname} · drawn ${drawn}) · FP 연속 차트 unmarked (${marks[1]})`, marks[0] == null && marks[1] === 0 && where.pathname === '/' && drawn === 1, { marks, url: q.url(), drawn });
      await q.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
