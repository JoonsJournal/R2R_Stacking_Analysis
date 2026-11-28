// Review S4-43 (stage 4 차례 4 걸음 8 의 문): "rc8 과 같은 숫자" — the 2판 window's FP 연속 차트 drawn with the same choice
// (rolls · value kind · options) as the old frame's: the drawing area of the first row (its value canvas and its marks
// canvas — the inner tool rows and the frame left out) compared pixel by pixel in three scenes: first · a point chosen
// (the same place) · zoomed (the same wheel steps). Light theme (the old frame's look); the 2판 page is sized so the
// chart's canvas is the old one's width. A pixel differs when a channel differs by more than 2.
// Usage: NODE_PATH=frontend/node_modules node scripts/fprun_same_check.cjs <base url> [out dir]
const { chromium } = require('playwright');
const fs = require('fs');

const [BASE, OUT] = process.argv.slice(2);
const DS = '5888e29e79', EQ = 'EQ097', P = 'CM27', ROLLS = ['R09701000@20261109T0747', 'R09701001@20261110T1224'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    // the old frame's roll screen with the FP 연속 차트
    const old = await ctx.newPage();
    old.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    await old.addInitScript(() => { try { sessionStorage.setItem('r2r.vs.roll.side.stack', JSON.stringify(['fprun'])); } catch { /* */ } });
    await old.goto(`${BASE}/roll/${EQ}?product=${P}&dataset=${DS}&rolls=${encodeURIComponent(ROLLS.join(','))}&shell=old`, { waitUntil: 'networkidle' });
    const oChart = old.locator('[data-testid=fprun-chart]').first();
    await oChart.waitFor({ timeout: 60000 }); await old.waitForTimeout(2500);
    await oChart.scrollIntoViewIfNeeded(); await old.waitForTimeout(300);
    const cw = (pg, chart) => chart.locator('canvas').first().evaluate((c) => c.width);
    const oW = await cw(old, oChart);
    // the 2판 frame: light · the same rolls · one window of the kind
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(`v07: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&look=rc8`, { waitUntil: 'networkidle' }); // (S4-24 §2: rc8's look — the test's path; the values' path is what is compared)
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    if ((await p.locator('.core-frame').getAttribute('class')).includes('dark') || (await p.evaluate(() => document.documentElement.dataset.theme)) !== 'light') {
      await p.click('.core-merged-right [data-cmd="theme"]'); await p.waitForTimeout(300);
    }
    // (the tree draws only the rows in view: the filter opens the path to the two rolls — UI_07 E-26)
    await p.fill('[data-testid=explorer-filter]', ROLLS[0].split('@')[0].slice(0, -1)); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="4"]', { hasText: ROLLS[0].split('@')[0] }).first().click();
    await p.locator('[role=treeitem][aria-level="4"]', { hasText: ROLLS[1].split('@')[0] }).first().click({ modifiers: ['Meta'] });
    await p.waitForTimeout(300);
    await p.fill('[data-testid=explorer-filter]', ''); await p.waitForTimeout(300);
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const nChart = p.locator('[data-testid=fprun-body] [data-testid=fprun-chart]').first();
    await nChart.waitFor({ timeout: 30000 }); await p.waitForTimeout(2500);
    // (U-141 ② — the Y grid is the 2판 window's own, on at first; the old frame has none → the same choice = off: its line
    // in the quick menu. Since 95eab3f the comparison failed on the grid lines alone)
    // (through the detail pane's option tab — a right click on the chart leaves its menu target marked, which the marks canvas
    // would count)
    { await p.locator('.core-win:has([data-testid=fprun-body]) .core-win-head').first().click(); await p.waitForTimeout(200);
      if (!(await p.locator('[data-testid=detail]').count())) { await p.keyboard.press('Control+.'); /* (cmd.detail — the detail pane) */ await p.waitForTimeout(500); }
      await p.locator('.core-win:has([data-testid=fprun-body]) .core-win-head').first().click(); await p.waitForTimeout(200);
      await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(300);
      const g = p.locator('[data-testid=detail-options] input[data-opt="grid"]').first(); if (await g.isChecked()) await g.click();
      await p.waitForFunction(() => [...document.querySelectorAll('[data-testid=fprun-body] [data-grid-n]')].every((e) => e.getAttribute('data-grid-n') === '0'), null, { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(800); }
    // the same canvas width: size the 2판 page by the difference
    let nW = await cw(p, nChart);
    for (let i = 0; i < 3 && nW !== oW; i++) {
      const v = p.viewportSize();
      await p.setViewportSize({ width: v.width + (oW - nW), height: v.height }); await p.waitForTimeout(2500);
      nW = await cw(p, nChart);
    }
    check(`the same canvas width (old ${oW} · 2판 ${nW})`, nW === oW, { oW, nW });
    const grab = (chart) => chart.evaluate((el) => [...el.querySelectorAll('canvas')].slice(0, 2).map((c) => ({ w: c.width, h: c.height, url: c.toDataURL('image/png') })));
    const compare = async (a, bb) => old.evaluate(async ([x, y]) => {
      const load = (u) => new Promise((f) => { const im = new Image(); im.onload = () => f(im); im.src = u; });
      const g = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const t = c.getContext('2d'); t.drawImage(im, 0, 0); return t.getImageData(0, 0, im.width, im.height).data; };
      const out = [];
      for (let i = 0; i < Math.min(x.length, y.length); i++) {
        if (x[i].w !== y[i].w || x[i].h !== y[i].h) { out.push({ size: [x[i].w, x[i].h, y[i].w, y[i].h] }); continue; }
        const da = g(await load(x[i].url)), db = g(await load(y[i].url));
        let diff = 0, most = 0;
        for (let k = 0; k < da.length; k += 4) { const m = Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2]), Math.abs(da[k + 3] - db[k + 3])); if (m > 2) { diff++; most = Math.max(most, m); } }
        out.push({ diff, most, px: x[i].w * x[i].h });
      }
      return out;
    }, [a, bb]);
    const scene = async (name) => {
      const a = await grab(oChart), bb = await grab(nChart);
      const r = await compare(a, bb);
      if (OUT) { fs.mkdirSync(OUT, { recursive: true }); for (const [k, v] of [['old', a], ['v07', bb]]) fs.writeFileSync(`${OUT}/S4_43_${name}_${k}.png`, Buffer.from(v[0].url.split(',')[1], 'base64')); }
      check(`${name}: value canvas ${JSON.stringify(r[0])} · marks canvas ${JSON.stringify(r[1])}`, r.length === 2 && r.every((x) => x.diff === 0), r);
    };
    await scene('first');
    // a point chosen at the same place
    const ob = await oChart.locator('canvas').first().boundingBox(), nb = await nChart.locator('canvas').first().boundingBox();
    await old.bringToFront(); await old.mouse.click(ob.x + ob.width * 0.42, ob.y + ob.height * 0.5); await old.waitForTimeout(1200);
    await p.bringToFront(); await p.mouse.click(nb.x + nb.width * 0.42, nb.y + nb.height * 0.5); await p.waitForTimeout(1200);
    await old.mouse.move(5, 5); await p.mouse.move(5, 5); await p.waitForTimeout(300);
    await scene('point');
    // zoomed: the same wheel steps over the same place
    const zk = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
    for (const [pg, bx] of [[old, ob], [p, nb]]) {
      await pg.bringToFront(); await pg.mouse.move(bx.x + bx.width * 0.5, bx.y + bx.height * 0.5);
      await pg.keyboard.down(zk); for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, -60); await pg.waitForTimeout(60); } await pg.keyboard.up(zk);
      await pg.waitForTimeout(2500); await pg.mouse.move(5, 5);
    }
    await scene('zoom');
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
