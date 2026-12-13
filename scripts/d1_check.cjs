// S7-196a D · 판 10 (switch '현장 카드를 판 대로' › 진단 한 장 — off at first): 진단 one page on 롤 분석 › 진단 (the first equipment's
// first model — the period's first roll) — off: the old panel · on: the head · six film scenes · the three panels · the evidence grid
// (as many cells as the answer's lines) · [자세히 ▸] → the old panel · page errors 0 · pictures (OUT · dark 1920 · light 1366).
// Usage: node scripts/d1_check.cjs <base> [outDir] [tag]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], TAG = process.argv[4] || 'big';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
async function open(b, on, th, vw) {
  const p = await (await b.newContext({ viewport: { width: vw, height: 1200 }, colorScheme: th })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await p.addInitScript((v) => { try { localStorage.setItem('anda.baro.cardPlate.diag', v); } catch { /* */ } }, on ? '1' : '0');
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  if (th === 'light') { await p.locator('[data-cmd=theme]').first().click(); await p.waitForTimeout(600); } // (the frame's own theme — its toggle at the right of the head)
  await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
  await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rolldiag"]');
  return p;
}
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    { const p = await open(b, false, 'dark', 1920); await p.getByTestId('diag-panel').first().waitFor({ timeout: 300000 });
      check(`off: the old panel (${await p.getByTestId('diag-panel').count()}) · one page ${await p.getByTestId('d1').count()}`, (await p.getByTestId('d1').count()) === 0, {}); await p.context().close(); }
    for (const [th, vw] of [['dark', 1920], ['light', 1366]]) {
      const p = await open(b, true, th, vw); const c = p.getByTestId('d1').first(); await c.waitFor({ timeout: 300000 }); await p.waitForTimeout(2000);
      const scenes = await c.getByTestId('d1-scene').count(), panels = await Promise.all(['d1-along', 'd1-margin', 'd1-where', 'd1-evidence'].map((t) => c.getByTestId(t).count()));
      const ev = await c.getByTestId('d1-ev').count(), title = (await c.getByTestId('d1-title').innerText()).trim();
      const over = await c.evaluate((el) => { const r = el.getBoundingClientRect(); let k = 0; el.querySelectorAll('svg, [data-plate-box], b, span, button').forEach((x) => { const q = x.getBoundingClientRect(); if (q.width && q.right > r.right + 1) k++; }); return k; });
      check(`${th} ${vw}: "${title}" · scenes ${scenes} · panels ${panels.join('')} · evidence ${ev} · over ${over}`, scenes === 6 && panels.every((n) => n === 1) && ev > 0 && over === 0, { scenes, panels, ev, over });
      if (OUT) { await p.setViewportSize({ width: vw, height: 2400 }); await p.waitForTimeout(1200); await shot(c, { path: `${OUT}/S7c_d1_${TAG}_${th}_${vw}.png` }); await p.setViewportSize({ width: vw, height: 1200 }); }
      if (th === 'dark') { await c.getByTestId('d1-old').click(); await p.waitForTimeout(800); check(`[자세히 ▸] → the old panel (${await p.getByTestId('diag-panel').count()})`, (await p.getByTestId('diag-panel').count()) === 1, {}); }
      await p.context().close();
    }
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
