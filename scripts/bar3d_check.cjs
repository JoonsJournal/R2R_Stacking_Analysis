// 6단계 걸음 3 · 4 — the 3D view's first light (PRECHECK_6 §3 — measured, the door by values not pixels): bar3d opens on the
// group's bar (a WebGL canvas · its 600 layers · ms to the first canvas) · PageDown to the next bar of the group (ms) · the
// group's layer chosen elsewhere (a click on the FP run chart's bar) reaches the 3D's selected layer (the host — barStore.MOVED)
// · WebGL contexts: six 3D windows opened and closed ten times — no lost context, no "too many contexts" · the theme switched:
// the 3D's paper follows (a corner pixel dark ↔ light).
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/bar3d_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [], warns = [], released = { n: 0 };
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errors.push(t.slice(0, 160)); if (/Too many active WebGL contexts|Oldest context will be lost/i.test(t)) warns.push(t.slice(0, 160)); if (/THREE\.WebGLRenderer: Context Lost/.test(t)) released.n++; /* (the browser's eviction is the fault; three.js's own line is a closed window giving its context back) */ });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    const closeStart = async () => { if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); } };
    await closeStart();
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(500); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); // (a roll: its bars paged one at a time)
    const body = p.getByTestId('bar3d-body').first();
    const drawn = () => p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 });
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
    const t0 = Date.now(); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click(); await drawn(); const first = Date.now() - t0;
    await p.waitForTimeout(1500);
    const info = () => body.evaluate((e) => ({ uid: e.dataset.uid, layers: Number(e.dataset.layers), layer: e.dataset.layer ?? null, gl: [...e.querySelectorAll('canvas')].map((c) => { const g = c.getContext('webgl2') || c.getContext('webgl'); return !!g && !g.isContextLost(); }) }));
    const i0 = await info();
    check(`opens on the roll's first bar (${i0.uid?.split('|')[3]}) · ${i0.layers} layers · a live WebGL canvas (${i0.gl}) · first canvas ${first} ms`, /Bar1\|/.test(i0.uid ?? '') && i0.layers > 100 && i0.gl.length === 1 && i0.gl[0] && first < 5000, { i0, first });
    // PageDown: the next bar of the group
    await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').click(); await p.waitForTimeout(150);
    const t1 = Date.now(); await p.keyboard.press('PageDown');
    await p.waitForFunction((u) => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-uid') !== u, i0.uid, { timeout: 30000 }); await p.waitForFunction(() => Number(document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-layers') ?? 0) > 0, null, { timeout: 30000 });
    const paged = Date.now() - t1; const i1 = await info();
    check(`PageDown → the next bar (${i1.uid?.split('|')[3]}) · ${paged} ms`, /Bar2\|/.test(i1.uid ?? '') && paged < 5000, { i1, paged });
    // the group's layer: chosen on the FP run chart (its click picks a bar · layer — the group's selection)
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(cv.x + cv.width * 0.02, cv.y + cv.height / 2); await p.waitForTimeout(1500);
    const i2 = await info();
    check(`a bar · layer chosen on the FP run chart → the 3D's selected layer (${i2.uid?.split('|')[3]} · layer ${i2.layer})`, i2.layer != null && Number(i2.layer) > 0, i2);
    // WebGL contexts: six 3D windows, opened and closed ten times
    let lost = 0;
    for (let r = 0; r < 10; r++) {
      while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(80); }
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
      for (let k = 0; k < 6; k++) { await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click(); await p.waitForTimeout(150); }
      await p.waitForTimeout(1200);
      lost += await p.evaluate(() => [...document.querySelectorAll('[data-testid=bar3d-body] canvas')].filter((c) => { const g = c.getContext('webgl2') || c.getContext('webgl'); return !g || g.isContextLost(); }).length);
    }
    const shown = await p.locator('[data-testid=bar3d-body] canvas').count();
    check(`six 3D windows opened and closed ten times: lost live contexts ${lost} · the browser's 'too many contexts' ${warns.length} · contexts given back on close ${released.n} · canvases on the board shown ${shown} (the other four on the next board)`, lost === 0 && warns.length === 0 && released.n > 0 && shown >= 2, { lost, warns: warns.slice(0, 3), released: released.n, shown });
    // the theme: the 3D's paper follows (a corner pixel of the canvas)
    const corner = async () => { const c = p.locator('[data-testid=bar3d-body] canvas').first(); const bx = await c.boundingBox(); const shot = await p.screenshot({ clip: { x: bx.x + 4, y: bx.y + 4, width: 4, height: 4 } }); return p.evaluate(async (src) => { const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode(); const cv = document.createElement('canvas'); cv.width = 4; cv.height = 4; const g = cv.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(1, 1, 1, 1).data; return d[0] + d[1] + d[2]; }, shot.toString('base64')); };
    const dark = await corner();
    await p.click('[data-cmd="theme"]'); await p.waitForTimeout(1500); const light = await corner();
    await p.click('[data-cmd="theme"]'); await p.waitForTimeout(1500); const back = await corner();
    check(`the theme switched: the 3D's paper dark ${dark} → light ${light} → dark ${back} (channel sums)`, dark < 200 && light > 600 && back < 200, { dark, light, back });
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
