// 차례 5 — the second exemplar (④'s FP 차트 — V070_13c I · ARCH_요약 3장), grown with its steps. Steps 1 ~ 3: the kind is
// registered — its open command on the Bar 분석 tab (group 카메라). Step 4: rc8's FP window in the 2판 window — its bar
// one at a time (i / n), the chart fills the window, the camera from the tool row · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fpchart_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(200);
    const open = p.locator('.core-ribbon [data-cmd="open.fpchart"]').first();
    const st = [await open.count(), (await open.textContent())?.trim()];
    check(`steps 1 ~ 3: 'FP 차트' on the Bar 분석 tab`, st[0] === 1 && st[1]?.includes('FP 차트'), st);
    // step 4: a roll chosen → the window draws rc8's FP window for its bars one at a time (the frame says i / n)
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(150);
    await open.click();
    const body = p.locator('[data-testid=fpchart-body]').first();
    await body.locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
    const win = p.locator('.core-win', { has: body }).first();
    const count = await win.locator('.core-win-count').textContent();
    const titleX = await body.locator('[data-testid=fp-chart-x]').textContent();
    check(`step 4: the window draws the chart of its bar — X · Y (${(titleX ?? '').slice(0, 16)}…) · the frame's count "${count}"`, /^1 \/ \d+$/.test(count ?? '') && (await body.locator('[data-testid=fp-chart-y]').count()) === 1, { count, titleX });
    const sz = await body.locator('[data-testid=fp-chart-x] svg').first().boundingBox();
    const wb = await win.locator('.core-win-body').boundingBox();
    check(`step 4: the chart fills the window (${Math.round(sz.width)} × ${Math.round(sz.height)} in ${Math.round(wb.width)} × ${Math.round(wb.height)})`, sz.width > wb.width * 0.4 && sz.height > wb.height * 0.6, { sz, wb });
    // the camera is the window's option: FP2 from the frame's tool row → the chart is FP2's
    await win.locator('.core-win-tools [data-cmd="opt.fpchart.cam"]').click(); await p.waitForTimeout(200);
    await p.locator('[data-list="opt.fpchart.cam"] [data-cmd="opt.fpchart.cam.FP2"]').click(); await p.waitForTimeout(1200);
    const titleX2 = await body.locator('[data-testid=fp-chart-x]').textContent();
    check(`step 4: the camera from the tool row (the window's option) — the chart follows (${(titleX2 ?? '').slice(0, 16)}…)`, (titleX2 ?? '').includes('FP2_DX'), titleX2);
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
    await win.locator('.core-win-tools [data-cmd="opt.fpchart.parity.odd"]').click(); await p.waitForTimeout(800);
    const v2 = await vrev();
    check(`step 5: a parity changed builds the values again (${v1} → ${v2} — the counter counts)`, Number(v2) > Number(v1), { v1, v2 });
    await win.locator('.core-win-tools [data-cmd="opt.fpchart.parity.all"]').click(); await p.waitForTimeout(500);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
