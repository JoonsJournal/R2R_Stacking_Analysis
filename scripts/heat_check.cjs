// 5단계 차례 7 · 층 히트맵 걸음 4 ~ 6 (rc4): the 2판 window — rc8's LayerHeatmaps given the window's options. The roll
// ribbon opens it (a work build: the window — not the old frame's tab) · it draws a panel · the tool row's 값 → the question
// asks that value (roll_layers?param=…) and the body says it · the group's parity (the FP run chart's very option) reaches it.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/heat_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = [];
    p.on('request', (r) => { if (/\/roll_layers\?/.test(r.url())) asked.push(new URL(r.url()).searchParams.get('param')); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await lv(4).nth(0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const open = p.locator('.core-ribbon [data-cmd="open.rollheat"]');
    check(`the roll ribbon offers 층 히트맵 as a window (${await open.count()}) — not the old row (${await p.locator('.core-ribbon [data-cmd="baro.roll.layers"]').count()})`,
      (await open.count()) === 1 && (await p.locator('.core-ribbon [data-cmd="baro.roll.layers"]').count()) === 0, null);
    await open.click();
    const body = p.getByTestId('heat-body').first(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(6000);
    const panels = await body.getByTestId('lh-panel').count();
    check(`it draws (${panels} panel · asked ${asked.join(',')})`, panels >= 1 && asked.includes('tx'), { panels, asked });
    const w = p.locator('.core-win').first();
    await w.locator('.core-win-tools [data-cmd="opt.rollheat.param"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-list="opt.rollheat.param"] [data-cmd="opt.rollheat.param.rot"]').click(); await p.waitForTimeout(5000);
    check(`값 → 회전 변위: asked param=rot (${asked.slice(-1)}) · the body says it (${await body.getAttribute('data-param')})`,
      asked.includes('rot') && (await body.getAttribute('data-param')) === 'rot', asked);
    { // 걸음 7: the window's tool row · options have them — rc8's own controls are not drawn in the window; the group's parity reaches it
      const dup = await body.evaluate((e) => ['hm-tx', 'hm-y', 'lh-colour', 'parity-select', 'heatmap-tools', 'lh-fit', 'lh-hint'].filter((id) => e.querySelector(`[data-testid=${id}]`)));
      check(`rc8's own controls not drawn in the window (${dup.join(' ') || 'none'})`, dup.length === 0, dup);
      await w.locator('.core-win-tools [data-cmd="opt.rollheat.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.rollheat.parity"] [data-cmd="opt.rollheat.parity.odd"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(2500);
      const par = await body.getByTestId('layer-heatmaps').getAttribute('data-parity');
      check(`홀 on the tool row (the group's parity) → the heat map draws odd layers (${par})`, par === 'odd', par);
      await w.locator('.core-win-tools [data-cmd="opt.rollheat.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.rollheat.parity"] [data-cmd="opt.rollheat.parity.all"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(1500);
    }
    { // 걸음 9 ~ 11: the frame's tooltip (no balloon of its own) · the frame's quick menu · a double click → the detail pane
      const cv = body.locator('canvas[data-bar-x]').first(); const bx = await cv.boundingBox();
      const x = bx.x + bx.width * 0.3, y = bx.y + bx.height * 0.5;
      await p.mouse.move(x, y, { steps: 2 }); await p.waitForTimeout(900);
      const tipT = ((await p.locator('.core-tip').first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
      await p.mouse.click(x, y, { button: 'right' }); await p.waitForTimeout(400);
      const menuN = await p.locator('[data-testid=quick-menu]').count();
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      await p.mouse.dblclick(x, y); await p.waitForTimeout(1500);
      const dp = ((await p.locator('[data-testid=detail]').textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
      check(`steps 9 ~ 11: the frame's tooltip ("${tipT.slice(0, 40)}") · the quick menu (${menuN}) · a double click → the detail pane (${/Bar/.test(dp)}) · the page stays`,
        /Bar/.test(tipT) && menuN === 1 && /Bar/.test(dp) && !/\/bar/.test(new URL(p.url()).pathname), { tipT: tipT.slice(0, 80), menuN, dp: dp.slice(0, 80) });
      await p.keyboard.press('Escape'); await p.mouse.move(2, 2);
    }
    { // S5-31 §3: the picture's three — rc8's description · badge · range select not in the window (the reference stays) ·
      // the colour range a window option · rolls by name (no server key) · dark: an empty column is not a bright band
      const gone = await body.evaluate((e) => ({ title: [...e.querySelectorAll('.panel-title')].some((x) => /선택 롤 층 히트맵/.test(x.textContent ?? '')),
        badge: !!e.querySelector('[data-testid=ab-datum]'), select: !!e.querySelector('select#lhr'), ref: (e.querySelector('[data-testid=heatmap-ref]')?.textContent ?? '').trim() }));
      check(`rc8's title · badge · range select not drawn (${JSON.stringify(gone)}) — the reference stays`, !gone.title && !gone.badge && !gone.select && /Datum/.test(gone.ref), gone);
      const heads = await body.locator('.lh-head b').allTextContents();
      check(`the roll heads say names (${heads.join(' / ')}) — no server key`, heads.length > 0 && heads.every((x) => !x.includes('@')), heads);
      const rng = body.getByTestId('lh-range');
      const before = await rng.getAttribute('data-hi');
      { // (the window's quick menu: 색 범위 ▸ 고정 — the option's place: menu)
        const c0 = body.locator('canvas[data-bar-x]').first(), b0 = await c0.boundingBox();
        await p.mouse.click(b0.x + b0.width * 0.3, b0.y + b0.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
        await (await menuLine(p, 'opt.rollheat.range')).hover(); await p.waitForTimeout(300);
        await (await menuLine(p, 'opt.rollheat.range.fixed')).click();
      }
      await p.waitForTimeout(1500);
      const after = await rng.getAttribute('data-hi');
      check(`색 범위 → 고정 as the window's option: the scale's end ${before} → ${after}`, !!before && !!after && before !== after, { before, after });
      const themeNow = () => p.evaluate(() => document.documentElement.dataset.theme);
      const toTheme = async (t) => { if ((await themeNow()) !== t) { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(1500); } };
      const t0 = await themeNow();
      const cvs = body.locator('canvas[data-bar-x]').first();
      const read = (at) => cvs.evaluate((c, at) => { // (a near-white pixel in light — rc8's empty colour · its scale's middle: the same spot in dark)
        const r = window.devicePixelRatio || 1, g = c.getContext('2d'), xs = JSON.parse(c.getAttribute('data-bar-x') ?? '[]');
        const px = (i, y) => { const x = Math.round(((xs[i][1] + xs[i + 1][1]) / 2) * r); const d = g.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2]]; };
        if (at != null) return px(at[0], at[1]);
        for (let i = 0; i < xs.length - 1; i++) for (let k = 1; k < 20; k++) { const y = Math.round((c.height * k) / 20); const q = px(i, y); if (q[0] + q[1] + q[2] > 3 * 220) return [i, y]; }
        return null;
      }, at);
      await toTheme('light');
      const col = await read(null);
      if (process.env.DEBUG) console.log('light samples', await cvs.evaluate((c) => { const g = c.getContext('2d'); return [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => [...g.getImageData(Math.round(c.width * f), Math.round(c.height / 2), 1, 1).data].join(',')).join(' | ') + ` · ${c.width}x${c.height}`; }), await themeNow(), await body.getAttribute('data-param'));
      await toTheme('dark');
      const px = col ? await read(col) : null;
      check(`dark: a near-white spot of light (${JSON.stringify(col)}) is ${JSON.stringify(px)} — dark, not a bright band`, !!col && !!px && px[0] + px[1] + px[2] < 3 * 120, { col, px });
      await toTheme(t0);
    }
    { // S5-28 §3: another data set with the same model (twin data sets — the same equipment · model · rolls): asked again with it
      const dsAsked = [];
      p.on('request', (r) => { if (/\/roll_layers\?/.test(r.url())) dsAsked.push(new URL(r.url()).searchParams.get('dataset')); });
      // (the explorer opens one data set at a time — a root row clicked opens it at the top; its equipments come a moment later)
      const ids = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).filter((d) => d.name === '집-비교-1h').map((d) => d.id));
      if (ids.length >= 2) {
        const pickModel = async (id) => {
          const top = p.locator('[role=treeitem][aria-level="1"]').first(); // (the open data set folded: the others come into view)
          if ((await top.getAttribute('aria-expanded')) === 'true') { await top.locator('.core-fold').first().click(); await p.waitForTimeout(800); }
          await p.locator(`[role=treeitem][data-key="${id}/dataset:${id}"]`).click(); await p.waitForTimeout(3000);
          const eqRow = p.locator('[role=treeitem][aria-level="2"]').first();
          if ((await eqRow.getAttribute('aria-expanded')) !== 'true') { await eqRow.locator('.core-fold').click(); await p.waitForTimeout(800); }
          await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(6000);
        };
        await pickModel(ids[0]); const first = dsAsked.slice(-1)[0];
        await pickModel(ids[1]); const second = dsAsked.slice(-1)[0];
        check(`the same model in its twin data set → asked again with it (${first} → ${second})`, first === ids[0] && second === ids[1], dsAsked);
      } else check('two twin data sets on this server', false, ids);
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
