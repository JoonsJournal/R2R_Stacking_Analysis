// rc3 (found 2026-11-29 while the rc4 checks were mended): a Bar 분석 window opened while /api/settings is still on its way —
// the old settings answered 6 s late here, the bar's own answer first. Each of the nine kinds: the frame stays (the 3D took
// it down — rc8's Bar3D and the colours read the settings the moment the bar came: 'page error' and a blank app), the window
// is there and waits, then draws once the settings are in; no page error. The 롤 분석 kinds too (review S7-8a §1 — they draw
// rc8's parts that read the settings as well; three of them were switched on with rc3).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/late_settings_check.cjs <base url> [kind …]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
const KINDS = process.argv.slice(3).length ? process.argv.slice(3) : ['bar3d', 'barindex', 'barlayer', 'barconcl', 'barcause', 'barprof', 'baroverlap', 'barfpall', 'fpchart',
  'fprun', 'rollsum', 'rollcmp', 'rollstats', 'rollmatrix', 'rollpooled', 'rollmargin', 'rollchain', 'rolltrend', 'rolldiag', 'rolldatum', 'rollheat', 'rollanim'];
const LATE_MS = 12000; // (rc4: a Bar kind is reached through 넘기기 first — two more presses before its window is opened)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  for (const kind of KINDS) {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    const errs = []; p.on('pageerror', (x) => errs.push(String(x).slice(0, 140)));
    try {
      await p.route(/\/api\/settings(\?|$)/, async (r) => { await new Promise((x) => setTimeout(x, LATE_MS)); await r.continue(); });
      const t0 = Date.now();
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      await p.locator('[role=treeitem][aria-level="2"]').nth(0).locator('.core-fold').click(); await p.waitForTimeout(300);
      await p.locator('[role=treeitem][aria-level="3"]').nth(0).locator('.core-fold').click(); await p.waitForTimeout(300);
      await p.locator('[role=treeitem][aria-level="4"]').nth(0).click(); await p.waitForTimeout(300);
      if (/^(bar|fpchart$)/.test(kind)) await rollToBars(p); // (7단계 차례 0 — U-153: the Bar windows take bars; the 3D that line opens waits for the settings too, then is closed)
      await p.click(`.core-ribbon-tabs [data-tab="${/^(bar|fpchart$)/.test(kind) ? 'tab.bar' : 'tab.roll'}"]`); await p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().click({ timeout: 5000 });
      const openedAt = Date.now() - t0;
      await p.waitForTimeout(1200);
      const early = await p.evaluate(() => ({ frame: !!document.querySelector('.core-ribbon'), wins: document.querySelectorAll('.core-win:not(.core-win-empty)').length }));
      // (drawn: no waiting line left · a canvas, an SVG with marks, or words in the window's body — as open_time_check reads it)
      const isDrawn = () => p.evaluate(() => { const w = document.querySelector('.core-win .core-win-body'); if (!w || document.querySelector('.core-win [data-tone="wait"]') || w.querySelector('[role=status], [data-testid=job-progress]')) return false;
        return [...w.querySelectorAll('canvas')].some((c) => c.width > 10 && c.height > 10) || [...w.querySelectorAll('svg')].some((x) => x.querySelectorAll('circle, path, rect, line, polyline').length > 5) || (w.innerText ?? '').trim().length > 40; });
      await p.waitForTimeout(LATE_MS - 1200); // (the settings in by now)
      let drawn = false; for (let i = 0; i < 100 && !drawn; i++) { drawn = await isDrawn(); if (!drawn) await p.waitForTimeout(300); } // (the first answers of a heavy kind — the animation — take a while)
      const late = await p.evaluate(() => ({ frame: !!document.querySelector('.core-ribbon'), wins: document.querySelectorAll('.core-win:not(.core-win-empty)').length }));
      late.drawn = drawn;
      check(`${kind}: opened ${openedAt} ms in (settings ${LATE_MS} ms late) — the frame stays · the window waits (${early.wins}) · then draws (${late.drawn}) · no page error (${errs.length})`,
        openedAt < LATE_MS && early.frame && early.wins === 1 && late.frame && late.wins === 1 && late.drawn && errs.length === 0, { openedAt, early, late, errs });
    } catch (e) { check(`${kind}: the script ran to the last step`, false, String(e).split('\n')[0]); }
    await p.close();
  }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.length === KINDS.length && res.every((r) => r.ok) ? 0 : 1);
})();
