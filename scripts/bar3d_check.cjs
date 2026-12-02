// 6단계 걸음 3 · 4 — the 3D view's first light (PRECHECK_6 §3 — measured, the door by values not pixels): bar3d opens on the
// group's bar (a WebGL canvas · its 600 layers · ms to the first canvas) · PageDown to the next bar of the group (ms) · the
// group's layer chosen elsewhere (a click on the FP run chart's bar) reaches the 3D's selected layer (the host — barStore.MOVED)
// · WebGL contexts: six 3D windows opened and closed ten times — no lost context, no "too many contexts" · the theme switched:
// the 3D's paper follows (a corner pixel dark ↔ light).
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/bar3d_check.cjs <base url>
const { chromium } = require('playwright');
const { rollToBars, openDetail } = require('./lib/pickBars.cjs');
const W = require('./lib/win.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [], warns = [], released = { n: 0 };
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/status of 409/.test(t)) errors.push(t.slice(0, 160)); /* (a bar without layers paged through: 409 — the frame says so) */ if (/Too many active WebGL contexts|Oldest context will be lost/i.test(t)) warns.push(t.slice(0, 160)); if (/THREE\.WebGLRenderer: Context Lost/.test(t)) released.n++; /* (the browser's eviction is the fault; three.js's own line is a closed window giving its context back) */ });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    const closeStart = async () => { if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); } };
    await closeStart();
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(500); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); // (a roll: its bars paged one at a time)
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    const body = p.getByTestId('bar3d-body').first();
    const drawn = () => p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 });
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
    const t0 = Date.now(); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click(); await drawn(); const first = Date.now() - t0;
    await p.waitForTimeout(1500);
    const info = () => body.evaluate((e) => ({ uid: e.dataset.uid, layers: Number(e.dataset.layers), layer: e.dataset.layer ?? null, k: e.dataset.k ?? null, gl: [...e.querySelectorAll('canvas')].map((c) => { const g = c.getContext('webgl2') || c.getContext('webgl'); return !!g && !g.isContextLost(); }) }));
    const i0 = await info();
    check(`opens on the roll's first bar (${i0.uid?.split('|')[3]}) · ${i0.layers} layers · a live WebGL canvas (${i0.gl}) · first canvas ${first} ms`, /Bar1\|/.test(i0.uid ?? '') && i0.layers > 100 && i0.gl.length === 1 && i0.gl[0] && first < 5000, { i0, first });
    { // 6단계 3D 의 나머지 ① ② ⑧ (review S6-2 §3): what the colours mean (rc8's legend) · the factor always in view (rc8's badge) · the
      // factor fitted to each bar itself when 자동 (rc8's Bar screen wrote its own bar's fit into the old store)
      const leg = (await body.getByTestId('legend').innerText().catch(() => '')) ?? '';
      const seen = [];
      await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').click(); await p.waitForTimeout(150);
      for (let j = 0; j < 4; j++) {
        const x = await body.getAttribute('data-exag'), badge = (await body.getByTestId('scale-badge').textContent().catch(() => '')) ?? '';
        seen.push({ bar: (await body.getAttribute('data-uid'))?.split('|')[3], x, badge });
        const u = await body.getAttribute('data-uid'); await p.keyboard.press('PageDown');
        await p.waitForFunction((v) => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-uid') !== v, u, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(600);
      }
      for (let j = 0; j < 4; j++) { const u = await body.getAttribute('data-uid'); await p.keyboard.press('PageUp'); await p.waitForFunction((v) => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-uid') !== v, u, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(300); }
      const xs = new Set(seen.map((v) => v.x));
      check(`the legend ("${leg.slice(0, 30)}…") · the badge names the factor drawn (${seen.map((v) => `${v.bar} ×${v.x}`).join(' · ')}) · fitted per bar (${xs.size} factors over ${seen.length} bars)`,
        leg.length > 2 && seen.every((v) => v.x && v.badge.includes(`×${v.x}`)) && xs.size >= 2, seen);
    }
    { // 6단계 걸음 7 part 1 (S6_걸음0 §2): the colour · the factor — this window's options (rc8 read them from the old store) · kept
      const W = '.core-win:has([data-testid=bar3d-body])';
      await p.locator(`${W} [data-cmd="opt.bar3d.color"]`).first().click(); await p.waitForTimeout(250); await p.locator('[data-cmd="opt.bar3d.color.grade"]').last().click(); await p.waitForTimeout(800);
      const grade = await body.getByTestId('legend-grade').count();
      await openDetail(p); // (the detail pane — its option tab: the focused window's options)
      await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(400);
      const auto = p.locator('[data-testid=detail-options] input[data-opt="auto"]').first(); if (await auto.isChecked()) await auto.click(); await p.waitForTimeout(300);
      const f = p.locator('[data-testid=detail-options] input[data-opt="factor"]').first(); await f.fill('50'); await f.press('Enter'); await p.waitForTimeout(800);
      const badge = (await body.getByTestId('scale-badge').textContent()) ?? '';
      check(`층 색 → 층 등급: rc8's grade legend (${grade}) · 자동 off, ×50 by hand → the badge "${badge}"`, grade === 1 && /×50 · Z/.test(badge) && !/자동/.test(badge), { grade, badge });
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      await p.waitForFunction(() => Number(document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-layers') ?? 0) > 0, null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800);
      const kept = { grade: await body.getByTestId('legend-grade').count(), badge: (await body.getByTestId('scale-badge').textContent().catch(() => '')) ?? '' };
      check(`kept by the frame — after a reload: the grade legend (${kept.grade}) · "${kept.badge}"`, kept.grade === 1 && /×50 · Z/.test(kept.badge), kept);
      // (back to the first values for the steps after)
      await p.locator(`${W} [data-cmd="opt.bar3d.color"]`).first().click(); await p.waitForTimeout(250); await p.locator('[data-cmd="opt.bar3d.color.s"]').last().click(); await p.waitForTimeout(300);
      await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(200);
      if (await p.locator('[role=tab][data-tab=option]').count()) { await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(300); const a2 = p.locator('[data-testid=detail-options] input[data-opt="auto"]').first(); if ((await a2.count()) && !(await a2.isChecked())) await a2.click(); await p.waitForTimeout(500); }
    }
    { // 6단계 걸음 7 part 2: rc8's Bar3D inside — the preset · the camera lines · the parity (the group's) — this window's options
      const W = '.core-win:has([data-testid=bar3d-body])';
      const pick = async (key, id) => { const one = p.locator(`${W} [data-cmd="opt.bar3d.${key}.${id}"]`); if (await one.count()) { await one.first().click(); return; }
        await p.locator(`${W} [data-cmd="opt.bar3d.${key}"]`).first().click(); await p.waitForTimeout(250); await p.locator(`[data-cmd="opt.bar3d.${key}.${id}"]`).last().click(); };
      const crypto = require('crypto'); const cvb = await body.locator('canvas').first().boundingBox();
      const pix = async () => crypto.createHash('md5').update(await p.screenshot({ clip: cvb })).digest('hex').slice(0, 8); // (the drawing itself — the preset's view)
      await p.mouse.move(5, 5); await p.waitForTimeout(400); const face0 = await pix();
      await pick('preset', 'side'); await p.mouse.move(5, 5); await p.waitForTimeout(1500); const face1 = await pix();
      await pick('parity', 'odd'); await p.waitForTimeout(800); const par = { p: await body.getAttribute('data-parity'), n: Number(await body.getAttribute('data-shown')), all: Number(await body.getAttribute('data-layers')) };
      await openDetail(p); await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(400);
      const fm = p.locator('[data-testid=detail-options] [data-opt="fpMode.none"]').first();
      if (await fm.count()) await fm.click(); else { const sel = p.locator('[data-testid=detail-options] select[data-opt="fpMode"]').first(); if (await sel.count()) await sel.selectOption('none'); }
      await p.waitForTimeout(1000); const drawnNone = await body.getAttribute('data-drawn');
      const fa = p.locator('[data-testid=detail-options] [data-opt="fpMode.all"]').first();
      if (await fa.count()) await fa.click(); else { const sel = p.locator('[data-testid=detail-options] select[data-opt="fpMode"]').first(); if (await sel.count()) await sel.selectOption('all'); }
      await p.waitForTimeout(1000); const drawnAll = await body.getAttribute('data-drawn');
      check(`보기 → 옆: the drawing ${face0} → ${face1} · 홀짝 → 홀: ${par.n} of ${par.all} layers shown · 카메라 선 → 없음 "${drawnNone}" · 모두 "${drawnAll}"`,
        face1 && face1 !== face0 && par.p === 'odd' && par.n > 0 && par.n < par.all && drawnNone === '' && (drawnAll ?? '').split(',').filter(Boolean).length > 0, { face0, face1, par, drawnNone, drawnAll });
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      await p.waitForFunction(() => Number(document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-layers') ?? 0) > 0, null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
      const kept = { face: String((await p.locator(`${W} [data-cmd^="opt.bar3d.preset"]`).first().textContent({ timeout: 5000 }).catch(() => '')) ?? '').includes('옆') ? 'true' : 'false', p: await body.getAttribute('data-parity') }; // (S7-56b: the view is one button with its list now — its words say the chosen view)
      check(`kept by the frame — after a reload: 옆 pressed (${kept.face}) · parity ${kept.p}`, kept.face === 'true' && kept.p === 'odd', kept); // (not null = null — review of my own weak door)
      await pick('parity', 'all').catch(() => {}); await pick('preset', 'iso').catch(() => {}); await p.waitForTimeout(800);
    }
    { const rl = (await body.getByTestId('ruler').first().textContent().catch(() => '')) ?? '';
      check(`걸음 12 (S6-7 §3): the scale bar says it measures the deviation ("${rl}")`, /µm 편차$/.test(rl.trim()), rl); }
    { // 걸음 12 (S6-7 §3): 'CD' off the stack — the label hidden, its box (grown 4 px) shows only the floor's background
      const lab = body.getByTestId('axis-cd').first(); const r = await lab.boundingBox();
      await lab.evaluate((e) => { e.style.visibility = 'hidden'; }); await p.waitForTimeout(150);
      const png = (await p.screenshot({ clip: { x: r.x - 4, y: r.y - 4, width: r.width + 8, height: r.height + 8 } })).toString('base64');
      await lab.evaluate((e) => { e.style.visibility = ''; });
      const busy = await p.evaluate(async (b64) => { const im = new Image(); im.src = `data:image/png;base64,${b64}`; await im.decode();
        const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; const bg = [d[0], d[1], d[2]]; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60) n++;
        return { n, of: d.length / 4 }; }, png);
      check(`'CD' off the stack (under its box: ${busy.n} of ${busy.of} px not the background)`, busy.n / busy.of < 0.02, busy);
    }
    // PageDown: the next bar of the group
    await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').click(); await p.waitForTimeout(150);
    const t1 = Date.now(); await p.keyboard.press('PageDown');
    await p.waitForFunction((u) => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-uid') !== u, i0.uid, { timeout: 30000 }); await p.waitForFunction(() => Number(document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-layers') ?? 0) > 0, null, { timeout: 30000 });
    const paged = Date.now() - t1; const i1 = await info();
    check(`PageDown → the next bar (${i1.uid?.split('|')[3]}) · ${paged} ms`, /Bar2\|/.test(i1.uid ?? '') && paged < 5000, { i1, paged });
    // the group's layer: chosen on the FP run chart (its click picks a bar · layer — the group's selection)
    await W.arrange(p, 'side'); // (rc5 #1: the 3D stays drawn beside the FP run chart — a new tab would hide it)
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(cv.x + cv.width * 0.02, cv.y + cv.height / 2); await p.waitForTimeout(1500);
    const i2 = await info();
    const ds3 = await body.getAttribute('data-ds');
    const idx = await p.evaluate(async ([u, d]) => (await (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all&dataset=${d}`)).json()).layers.layer_idx, [i2.uid, ds3]);
    const wantK = idx.indexOf(Number(i2.layer));
    check(`a bar · layer chosen on the FP run chart → the 3D's selected layer: number ${i2.layer} → its place in this bar ${i2.k} (the bar's own list: ${wantK})`, i2.layer != null && wantK >= 0 && Number(i2.k) === wantK, { i2, wantK });
    { // PRECHECK_6 §3 ② · ④ (measured — numbers, loose doors): the canvas while a split is dragged · frames while the 3D is turned
      // (rc5 #1: a cut is between two cells — a second window beside the 3D, arranged 좌우)
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barindex"]').first().click().catch(() => {}); await p.waitForTimeout(800);
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]').catch(() => {}); await p.waitForTimeout(800);
      const sp = p.getByTestId('arr-cut-x').first();
      if (await sp.count()) {
        await p.evaluate(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); window.__rs = 0; window.__ro = new ResizeObserver(() => { window.__rs++; }); if (c) window.__ro.observe(c); });
        const sb = await sp.boundingBox(); const bb = await p.locator('.core-board').first().boundingBox();
        await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.mouse.down();
        for (let k = 1; k <= 10; k++) await p.mouse.move(bb.x + bb.width * (0.5 - k * 0.02), sb.y + sb.height / 2);
        await p.mouse.up(); await p.waitForTimeout(800);
        const fit = await p.evaluate(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); const b = c?.closest('[data-testid=bar3d-body]'); return c && b ? [Math.round(c.getBoundingClientRect().width), Math.round(b.getBoundingClientRect().width)] : null; });
        const resized = await p.evaluate(() => window.__rs);
        check(`② a split dragged (10 moves): the 3D canvas resized ${resized} times · after: canvas ${fit?.[0]} px = window ${fit?.[1]} px`, !!fit && Math.abs(fit[0] - fit[1]) <= 2, { resized, fit });
      }
      const c3 = await p.locator('[data-testid=bar3d-body] canvas').first().boundingBox();
      const frames = await p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }).then((x) => x));
      const turning = p.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
      await p.mouse.move(c3.x + c3.width / 2, c3.y + c3.height / 2); await p.mouse.down();
      for (let k = 0; k < 40; k++) { await p.mouse.move(c3.x + c3.width / 2 + Math.sin(k / 4) * 200, c3.y + c3.height / 2 + Math.cos(k / 5) * 80); await p.waitForTimeout(40); }
      await p.mouse.up();
      const fps = await turning;
      check(`④ frames per second — still ${frames} · while turned ${fps} (headless software drawing: a floor, not the field's)`, fps > 5, { frames, fps });
    }
    // WebGL contexts: six 3D windows (rc5 #1: the ribbon brings the open one forward — U-172 ② — so the copies come from its
    // tab's 새 창으로 복제, then 바둑판: the frame draws four at once — S9a §5-2), opened and closed ten times
    let lost = 0, resting = 0;
    for (let r = 0; r < 10; r++) {
      await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click(); await p.waitForTimeout(300);
      const id3 = (await W.wins(p)).find((x) => x.kind === 'bar3d')?.id;
      for (let k = 1; k < 6 && id3; k++) { await p.locator(`[data-area=tabs] [data-tab-win="${id3}"]`).click({ button: 'right' }); await p.waitForTimeout(120); await p.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click(); await p.waitForTimeout(150); }
      await W.arrange(p, 'tile');
      await p.waitForTimeout(1200);
      lost += await p.evaluate(() => [...document.querySelectorAll('[data-testid=bar3d-body] canvas')].filter((c) => { const g = c.getContext('webgl2') || c.getContext('webgl'); return !g || g.isContextLost(); }).length);
      resting = Math.max(resting, await p.locator('section.core-win[data-kind=bar3d] .core-say').count());
    }
    const shown = await p.locator('[data-testid=bar3d-body] canvas').count();
    check(`six 3D windows opened and closed ten times: lost live contexts ${lost} · the browser's 'too many contexts' ${warns.length} · contexts given back on close ${released.n} · canvases drawn ${shown} (four at once — S9a §5-2) · two resting with their words (${resting})`, lost === 0 && warns.length === 0 && released.n > 0 && shown === 4 && resting === 2, { lost, warns: warns.slice(0, 3), released: released.n, shown, resting });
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
