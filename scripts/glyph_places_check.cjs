// U-186 ① (걸음 0 §5 ④): the picture letters in their four places — ① map A's column heads (a canvas: the picture) · ② the cause
// analysis' '찾은 것' rows (a letter on each family of the map's seven) · ③ the field card's head (the x16 scratch — SCX16's
// direction card: cam_flip) · ④ the shape-index window: the indices as 3D letters with level · gauge (the largest dark) · page
// errors 0 · the pictures (1920 · VIEW=1366x768 for the narrow one).
// Usage: [VIEW=1366x768] node scripts/glyph_places_check.cjs <big base> <x16 base> [outDir]
const { chromium } = require('playwright');
const { plateOff } = require('./lib/plateOff.cjs');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const BIG = process.argv[2], X16 = process.argv[3], OUT = process.argv[4];
const [VW, VH] = (process.env.VIEW || '1920x1065').split('x').map(Number);
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const start = async (p, base) => {
  await p.goto(`${base}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  await W.closeAll(p);
};
const pickEq = async (p, eq) => { await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800); await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400); };
const causeOn = async (p) => { await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click(); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: VW, height: VH } })).newPage(); await plateOff(p); // (the old cards' head icons)
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    // ① map A — the column heads (canvas): its picture
    await start(p, BIG);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
    const cols = p.getByTestId('eqgrid-cols').first(); await cols.waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
    check('① map A: the column heads drawn (the letters on the canvas — see the picture)', (await cols.count()) === 1, {});
    if (OUT) await shot(cols, { path: `${OUT}/U186_map_heads_d${VW}.png` });
    // ② the cause analysis' found rows — the x16 scratch's SCX16 (a family found: the camera flip) · else the big copy's FOUND
    await start(p, X16 || BIG); await pickEq(p, process.env.FOUND || (X16 ? 'SCX16' : 'EQ008')); await causeOn(p);
    await p.locator('[data-testid^=cause-fam-]').first().waitFor({ timeout: 180000 }); await p.waitForTimeout(1500);
    const fams = await p.locator('button[data-testid^=cause-fam-]').evaluateAll((es) => es.map((e) => ({ k: e.getAttribute('data-testid').slice(10), g: e.querySelector('[data-testid=glyph]')?.getAttribute('data-k') ?? null })));
    const nr = await p.locator('[data-testid^=cause-not-raised-]:not([data-testid*=go])').evaluateAll((es) => es.map((e) => e.querySelector('[data-testid=glyph]')?.getAttribute('data-k') ?? null));
    const seven = ['settle', 'radius', 'sway', 'cam_noise', 'jig', 'cam_flip', 'cam_step'];
    check(`② '찾은 것' ${JSON.stringify(fams)} · '올리지 않은 것' ${JSON.stringify(nr)} — a letter on each of the seven`, fams.every((f) => (seven.includes(f.k) ? f.g === f.k : f.g == null)) && (fams.length + nr.length) > 0, { fams, nr });
    if (OUT) await shot(p.locator('aside').filter({ has: p.locator('[data-testid^=cause-fam-]') }).first(), { path: `${OUT}/U186_cause_found_d${VW}.png` });
    // ③ the field card's head (x16 · SCX16 — the direction card)
    if (X16) {
      await start(p, X16); await pickEq(p, 'SCX16'); await causeOn(p);
      await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
      const ic = await p.getByTestId('cause-card-icon').first().locator('[data-testid=glyph]').getAttribute('data-k').catch(() => null);
      check(`③ the direction card's head: letter '${ic}'`, ic === 'cam_flip', { ic });
      if (OUT) { await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await shot(p.getByTestId('cause-card-flip').first(), { path: `${OUT}/U186_card_head_d${VW}.png` }); }
    }
    // ④ the shape-index window on one bar (EQ077 · CM03's first roll's bar)
    await start(p, BIG);
    await p.getByPlaceholder('이름으로 거르기').fill('EQ077'); await p.waitForTimeout(800);
    for (const lv of [2, 3]) { const r = p.locator(`[role=treeitem][aria-level="${lv}"]`).first(); if ((await r.getAttribute('aria-expanded')) === 'false') { await r.locator('.core-fold').click(); await p.waitForTimeout(600); } }
    await p.locator('[role=treeitem][aria-level="4"]').first().click(); await p.waitForTimeout(400);
    await rollToBars(p); // (the Bar windows take bars — the roll's bars through 넘기기, as barindex_check)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.barindex"]').first().click();
    const row = p.getByTestId('barindex-glyphs').first(); await row.waitFor({ timeout: 120000 }); await p.waitForTimeout(1000);
    const gl = await row.locator(':scope > span[data-k]').evaluateAll((es) => es.map((e) => ({ k: e.getAttribute('data-k'), pct: e.getAttribute('data-pct'), strong: e.getAttribute('data-strong'), gauge: e.querySelectorAll('[data-testid=glyph-gauge]').length })));
    check(`④ the shape indices: ${gl.map((x) => `${x.k}${x.strong === '1' ? '*' : ''}(${x.pct})`).join(' · ')} — gauges ${gl.map((x) => x.gauge).join('')}`, gl.length > 0 && gl.filter((x) => x.strong === '1').length >= 1, { gl });
    if (OUT) await shot(row, { path: `${OUT}/U186_barindex_d${VW}.png` });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === (X16 ? 4 : 3) && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
