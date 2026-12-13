// S7-193a B · 판 9 (switch '현장 카드를 판 대로' › 원인 분석 한 장 — off at first): 원인 분석 one page on an equipment of the scene copy —
// off: the old body (찾은 것 · tabs) · on ('1'): the head · where (sides) · grade ('없음') · tiles (one a finding) · the picked tile's field
// card whole · check first · more → [증거의 표] opens the old body on that tab · page errors 0 · a picture per run (OUT).
// Usage: [EQ=SCX16] [CARD=cause-card-turn] node scripts/c1_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const ALL = !!process.env.PLATES_ALL; // (pictures: the settle plate on too)
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'SCX16', CARD = process.env.CARD || 'cause-card-turn';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
async function open(b, on, th = 'dark', vw = 1920) {
  const p = await (await b.newContext({ viewport: { width: vw, height: 1200 }, colorScheme: th })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await p.addInitScript(([v, all]) => { try { localStorage.setItem('anda.baro.cardPlate.cause', v); if (all) localStorage.setItem('anda.baro.cardPlate.settle', '1'); } catch { /* */ } }, [on ? '1' : '0', ALL]);
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  if (th === 'light') { await p.locator('[data-cmd=theme]').first().click(); await p.waitForTimeout(600); } // (the frame's own theme — its toggle at the right of the head)
  await W.closeAll(p);
  await p.locator('input.core-input').first().fill(EQ); await p.waitForTimeout(800);
  await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
  await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
  return p;
}
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    { const p = await open(b, false); await p.getByTestId('cause-found').first().waitFor({ timeout: 180000 });
      check(`off: the old body (찾은 것 ${await p.getByTestId('cause-found').count()} · one page ${await p.getByTestId('c1').count()})`, (await p.getByTestId('c1').count()) === 0, {}); await p.context().close(); }
    for (const [th, vw] of [['dark', 1920], ['light', 1366]]) {
      const p = await open(b, true, th, vw); const c = p.getByTestId('c1').first(); await c.waitFor({ timeout: 180000 }); await p.waitForTimeout(2500);
      const tiles = await c.getByTestId('c1-tile').count(), segs = await c.getByTestId('c1-side-seg').count(), card = await c.getByTestId('c1-picked').locator(`[data-testid=${CARD}]`).count();
      const grade = await c.getByTestId('c1-grade').count(), hatch = await c.getByTestId('c1-where-hatch').count(), cannot = await c.getByTestId('c1-cannot').count(), checks = await c.getByTestId('c1-check').count(), title = (await c.getByTestId('c1-title').innerText()).trim();
      check(`${th} ${vw}: "${title}" · tiles ${tiles} · sides ${segs} · card ${CARD} ${card} · grade panel ${grade} (S7-197 B-11: none) · cannot ${cannot} · hatch ${hatch} · checks ${checks}`, tiles >= 1 && card === 1 && grade === 0 && cannot === hatch && new RegExp(EQ).test(title), { tiles, segs, card, grade, checks, title });
      if (OUT) { await p.setViewportSize({ width: vw, height: 3000 }); await p.waitForTimeout(1500); await shot(c, { path: `${OUT}/S7c_c1_${EQ}_${th}_${vw}.png` }); await p.setViewportSize({ width: vw, height: 1200 }); }
      if (th === 'dark' && (await c.locator('[data-testid^=cause-not-raised-go-]').count())) { // (S7-197 B-9: one roll → the verdict leads · the band hatched)
        await c.locator('[data-testid^=cause-not-raised-go-]').first().click(); await p.waitForTimeout(800);
        await p.waitForFunction(() => !!document.querySelector('[data-testid=c1-cannot]') || !!document.querySelector('[data-testid=c1-side]'), null, { timeout: 300000 }); await p.waitForTimeout(1500);
        const c2 = p.getByTestId('c1').first(), cannot1 = await c2.getByTestId('c1-cannot').count(), segs1 = await c2.getByTestId('c1-side-seg').count(), hatch1 = await c2.getByTestId('c1-where-hatch').count(), big = await c2.getByTestId('c1-side').count();
        check(`one roll (그 롤만으로 보기): the verdict leads ${cannot1} · big side word ${big} · hatched band ${hatch1} (segments ${segs1})`, cannot1 === 0 || (big === 0 && hatch1 === (segs1 ? 1 : 0)), { cannot1, big, hatch1, segs1 });
        if (OUT) { await p.setViewportSize({ width: vw, height: 3000 }); await p.waitForTimeout(1200); await shot(c2, { path: `${OUT}/S7c_c1_${EQ}_oneroll_${th}_${vw}.png` }); await p.setViewportSize({ width: vw, height: 1200 }); }
        await p.context().close(); continue; }
      if (th === 'light' && await c.getByTestId('c1-tile-roll').count()) { // (rc8 K6: a tile's roll square → that roll only)
        const id = await c.getByTestId('c1-tile-roll').first().getAttribute('data-roll'); await c.getByTestId('c1-tile-roll').first().click();
        const ok = await p.waitForFunction(() => /롤 1 ·/.test(document.querySelector('[data-testid=c1-chip]')?.textContent ?? ''), null, { timeout: 300000 }).then(() => true, () => false);
        check(`K6: the tile's first roll square (${id}) → the page over that roll (chip "${(await p.getByTestId('c1-chip').first().innerText().catch(() => '')).trim()}")`, ok, { id }); }
      if (th === 'dark') { await c.getByTestId('c1-more-evidence').click(); await p.waitForTimeout(1500);
        const old = await p.getByTestId('cause-found').count(), pane = await p.getByTestId('cause-tabpane-evidence').count();
        check(`[더 보기 › 증거의 표] → the old body (찾은 것 ${old}) on that tab (${pane})`, old === 1 && pane === 1, { old, pane }); }
      await p.context().close();
    }
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
