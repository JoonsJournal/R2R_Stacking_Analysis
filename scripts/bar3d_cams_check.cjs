// rc5 #6 ④ (S9f 4 · rc8 CamPanel): 3D 보기's '카메라 선 · 자리' (검토 S7-85 ①: with · 그리기 · 가려진 것 점선 — one name) — ① all at first (the 3D reads no camera off) ② two corners
// unchecked in the detail pane → the 3D reads them off (rc8's fpOff) · the picture changes ③ all back · page errors 0.
// Usage: node scripts/bar3d_cams_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const off = () => p.getByTestId('bar3d-body').first().getAttribute('data-fpoff');
  const pic = async () => (await p.getByTestId('bar3d-body').first().screenshot()).toString('base64').length;
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click();
    await p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 }); await p.waitForTimeout(2500);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    await p.locator('[role=tab][id=dtab-option]').first().click(); await p.waitForTimeout(500);
    const badges = await p.getByTestId('bar3d-body').first().locator('[data-testid=size-badge], [data-testid=size-chip], [data-testid=cam-badge], [data-testid=nominal-default], [data-testid=suspect-badge]').evaluateAll((l) => l.map((e) => `${e.getAttribute('data-testid')}:${(e.textContent ?? '').trim()}`));
    check(`⓪ the 3D's badges (S9f 5) — ${badges.join(' | ')}`, badges.some((b) => /^size-(badge|chip):/.test(b)), { badges });
    const o0 = await off(), p0 = await pic();
    check(`① all at first — the 3D reads none off ("${o0}")`, o0 === '', { o0 });
    if (OUT) await shot(p, { path: `${OUT}/S9f_bar3d_cams_all_d1920.png` });
    const boxes = p.locator('[data-testid=detail-options] input[data-opt^="camOn"]');
    const nBox = await boxes.count();
    for (const id of ['TL', 'BR']) { const bx = p.locator(`[data-testid=detail-options] input[data-opt="camOn.${id}"], [data-testid=detail-options] [data-opt="camOn.${id}"] input`).first(); if (await bx.count()) await bx.click(); await p.waitForTimeout(500); }
    await p.waitForTimeout(1500);
    const o1 = await off(), p1 = await pic();
    check(`② TL · BR unchecked (boxes ${nBox}) → the 3D reads "${o1}" off · the picture changed (${p0} → ${p1} bytes)`, o1 === 'TL,BR' && p0 !== p1, { o1, nBox, p0, p1 });
    if (OUT) await shot(p, { path: `${OUT}/S9f_bar3d_cams_two_off_d1920.png` });
    for (const id of ['TL', 'BR']) { const bx = p.locator(`[data-testid=detail-options] input[data-opt="camOn.${id}"], [data-testid=detail-options] [data-opt="camOn.${id}"] input`).first(); if (await bx.count()) await bx.click(); await p.waitForTimeout(500); }
    const o2 = await off();
    check(`③ back on → none off ("${o2}")`, o2 === '', { o2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
