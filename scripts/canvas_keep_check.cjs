// 검토 S7-163d · 163e B: when the browser's GPU process dies and comes back, the 2D canvases are emptied — our drawings must come
// back (lib/canvasKeep: every canvas's 'contextrestored' · the page shown again → drawn again). Here: FP 연속 차트 · 롤 매트릭스 ·
// 층 히트맵 · 애니메이션 open side by side (the animation's frame loop draws again by itself — it may never read as cleared) → each window's inked pixels counted → every canvas cleared (as the GPU loss leaves
// them) → one 'contextrestored' → the inked pixels back (≥ 80 % of before) in all four. Usage: node scripts/canvas_keep_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 300)}`); };
const BODIES = [['fprun', 'fprun-body'], ['rollmatrix', 'matrix-body'], ['rollheat', 'heat-body'], ['rollanim', 'anim-body']];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${process.argv[2]}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    for (const l of [2, 3]) { await row(l, 0).locator('.core-fold').click(); await p.waitForTimeout(400); }
    await row(4, 0).click(); await p.waitForTimeout(600);
    for (const [k] of BODIES) { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(150); await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(1200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]');
    for (const [, tid] of BODIES) await p.getByTestId(tid).first().locator('canvas').first().waitFor({ timeout: 120000 }).catch(() => {});
    await p.waitForTimeout(6000);
    const ink = () => p.evaluate((tids) => Object.fromEntries(tids.map((t) => { let n = 0;
      document.querySelectorAll(`[data-testid="${t}"] canvas`).forEach((c) => { if (!c.width || !c.height) return; const x = c.getContext('2d'); if (!x) return;
        const d = x.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 7) if (d[i] > 0) n++; });
      return [t, n]; })), BODIES.map((x) => x[1]));
    const before = await ink();
    await p.evaluate(() => document.querySelectorAll('canvas').forEach((c) => { const x = c.getContext('2d'); if (!x) return; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.restore(); }));
    const cleared = await ink();
    await p.evaluate(() => document.querySelector('canvas')?.dispatchEvent(new Event('contextrestored')));
    await p.waitForTimeout(2500);
    const after = await ink();
    for (const [k, tid] of BODIES) check(`${k}: inked ${before[tid]} → cleared ${cleared[tid]} → given back ${after[tid]}`, before[tid] > 0 && (cleared[tid] === 0 || k === 'rollanim') && after[tid] >= 0.8 * before[tid], { before: before[tid], cleared: cleared[tid], after: after[tid] });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length === BODIES.length + 1 && res.every((r) => r.ok) ? 0 : 1);
})();
