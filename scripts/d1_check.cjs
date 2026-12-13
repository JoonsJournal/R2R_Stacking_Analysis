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
      { const w = await c.evaluate((el) => el.clientWidth), cols = Number(await c.getByTestId('d1-evidence').locator('[data-cols]').getAttribute('data-cols'));
        check(`S8-1 D-10: evidence columns ${cols} at the page's width ${w} px (under 1400 → 4 · else 6)`, cols === (w < 1400 ? 4 : 6), { w, cols }); }
      check(`${th} ${vw}: "${title}" · scenes ${scenes} · panels ${panels.join('')} · evidence ${ev} · over ${over}`, scenes === 6 && panels.every((n) => n === 1) && ev > 0 && over === 0, { scenes, panels, ev, over });
      if (OUT) { await p.setViewportSize({ width: vw, height: 2400 }); await p.waitForTimeout(1200); await shot(c, { path: `${OUT}/S7c_d1_${TAG}_${th}_${vw}.png` }); await p.setViewportSize({ width: vw, height: 1200 }); }
      if (th === 'dark') { const dots = await c.getByTestId('d1-dots').getAttribute('data-n').catch(() => null), none = await c.getByTestId('d1-dots-none').count();
        check(`rc8 MARGIN × growth: dots ${dots} · none ${none}`, !!dots || none === 1, { dots, none }); }
      if (th === 'dark') { const band = await c.getByTestId('d1-margin-band').getAttribute('data-pcts').catch(() => null), line = await c.getByTestId('d1-margin-line').innerText().catch(() => '');
        const srv = [...line.matchAll(/\)\s*(\d+)\s*%/g)].map((m) => m[1]).join(','); // (the server's sentence — for the comparison only)
        check(`margin counted ${band} · the server's line ${srv} (S7-197 D-1: the same)`, !band || !srv || band === srv, { band, srv }); }
      if (th === 'dark') { await c.getByTestId('d1-old').click(); await p.waitForTimeout(800); check(`[자세히 ▸] → the old panel (${await p.getByTestId('diag-panel').count()})`, (await p.getByTestId('diag-panel').count()) === 1, {}); }
      if (th === 'light' && await c.getByTestId('d1-cause').count()) { await c.getByTestId('d1-cause').click(); // (시안 13:55: the cause analysis window over this equipment)
        const ok = await p.getByTestId('cause-body').first().waitFor({ timeout: 120000 }).then(() => true, () => false);
        check(`[이 설비의 다른 롤과 함께 원인 분석 ▸] → the cause window (${ok ? 1 : 0})`, ok, {}); }
      await p.context().close();
    }
    { // (S7-197 D-5: three rolls — a tile each · pressed → the page follows that roll)
      const p = await open(b, true, 'dark', 1920); await p.getByTestId('d1').first().waitFor({ timeout: 300000 });
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
      await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click(); await p.waitForTimeout(300);
      await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await row(4, 2).click({ modifiers: ['Meta'] }); await p.waitForTimeout(800);
      await p.waitForFunction(() => (document.querySelector('[data-testid=diag-body]')?.getAttribute('data-rolls') ?? '').split(',').length === 3, null, { timeout: 120000 });
      await p.waitForFunction(() => document.querySelectorAll('[data-testid=d1-roll]').length === 3, null, { timeout: 300000 }); await p.waitForTimeout(1500);
      const c = p.getByTestId('d1').first(), r0 = await c.getAttribute('data-roll'); await c.getByTestId('d1-roll').nth(1).click(); await p.waitForTimeout(800); const r1 = await c.getAttribute('data-roll');
      const over = await c.evaluate((el) => { const r = el.getBoundingClientRect(); let k = 0; el.querySelectorAll('svg, [data-plate-box], b, span, button').forEach((x) => { const q = x.getBoundingClientRect(); if (q.width && q.right > r.right + 1) k++; }); return k; });
      { const flat = await c.getByTestId('d1-inside').innerText(), third = await c.getByTestId('d1-head-margin').count();
        if (/경향 없음/.test(flat)) check(`S8-1 D-9: a roll with no trend — no third head number (${third})`, third === 0, { third }); }
      check(`three rolls: tiles ${await c.getByTestId('d1-roll').count()} · the second pressed → ${r0} → ${r1} · over ${over}`, r0 && r1 && r0 !== r1 && over === 0, { r0, r1, over });
      if (OUT) { await p.setViewportSize({ width: 1920, height: 2400 }); await p.waitForTimeout(1200); await shot(c, { path: `${OUT}/S7c_d1_three_dark_1920.png` }); }
      await p.context().close(); }
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 6 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
