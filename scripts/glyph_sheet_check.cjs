// U-186 ① (걸음 0 §5 ③): the picture letters' one sheet — four sets × 16 · 24 · 48 px — dark and light · every key drawn
// (shape 11 · mode 8 · ph 7 · solid 13) · page errors 0 · the pictures (one a theme).
// Usage: node scripts/glyph_sheet_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const WANT = { shape: 11, mode: 10, ph: 7, solid: 13 }; // (검토 S7-112 ①: + Ax · By — Sankey A's own two)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  for (const th of ['dark', 'light']) {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await p.goto(`${BASE}/?shell=v07&glyphsheet=1&theme=${th}`, { waitUntil: 'networkidle' }); await p.getByTestId('glyph-sheet').waitFor({ timeout: 30000 });
      const n = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-testid=glyph-sheet] section')].map((s) => [s.getAttribute('data-set'), new Set([...s.querySelectorAll('[data-testid=glyph]')].map((g) => g.getAttribute('data-k'))).size])));
      const labels = await p.locator('[data-testid=glyph] title').count();
      check(`${th}: every key drawn ${JSON.stringify(n)} · named (${labels})`, Object.entries(WANT).every(([k, v]) => n[k] === v) && labels > 0, { n });
      if (OUT) await shot(p.getByTestId('glyph-sheet'), { path: `${OUT}/U186_glyph_sheet_${th}.png` });
    } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
    await p.close();
  }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
