// 6단계 층 상세 — first light: barlayer opens on the group's bar · no layer chosen: it says how to choose one · a bar · layer
// chosen on the FP run chart (the group's selection — a layer number) → the detail's title says that very number (rc8's
// LayerDetail took the number's place in this bar — the host: number → place, PRECHECK_6 §2 ①) · PageDown: the next bar.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barlayer_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barlayer"]');
    const body = p.getByTestId('barlayer-body').first(); await body.getByTestId('layer-detail').waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
    const title0 = (await body.locator('[data-testid=layer-detail] .panel-title').first().textContent()) ?? '';
    check(`opens on the roll's first bar (${(await body.getAttribute('data-uid'))?.split('|')[3]}) · no layer chosen: says how ("${(await body.getByTestId('barlayer-pick').textContent().catch(() => ''))?.slice(0, 24)}…") · title "${title0}"`,
      /Bar1\|/.test((await body.getAttribute('data-uid')) ?? '') && (await body.getByTestId('barlayer-pick').count()) === 1 && title0 === '층 상세', null);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]'); await W.arrange(p, 'side'); // (rc5 탭 = 창: a window put behind as a tab is not drawn — the two side by side, as a person reads both)
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(cv.x + cv.width * 0.02, cv.y + cv.height / 2); await p.waitForTimeout(1500);
    const layer = await body.getAttribute('data-layer'), k = await body.getAttribute('data-k');
    const title = (await body.locator('[data-testid=layer-detail] .panel-title').first().textContent()) ?? '';
    check(`a layer chosen on the FP run chart (number ${layer} → place ${k}) → the detail says "층 ${layer} 상세" ("${title}")`, layer != null && title === `층 ${layer} 상세` && (await body.getByTestId('barlayer-pick').count()) === 0, { layer, k, title });
    { // 걸음 12 (S6-3 §5): the drawing's words all inside it (none cut) · no two over each other (the legend under the labels)
      const g = await body.getByTestId('ld-drawing').evaluate((svg) => { const b = svg.getBoundingClientRect();
        // (a word's box is its line box — ascent and descent; the ink is about its middle 60 %: two lines may share blank edges)
        const ink = (r) => ({ left: r.left, right: r.right, top: r.top + r.height * 0.2, bottom: r.bottom - r.height * 0.2 });
        const ts = [...svg.querySelectorAll('text')].map((t) => ({ s: t.textContent.slice(0, 14), r: ink(t.getBoundingClientRect()) })).filter((x) => x.r.right > x.r.left);
        const out = ts.filter((x) => x.r.left < b.left - 1 || x.r.right > b.right + 1 || x.r.top < b.top - 1 || x.r.bottom > b.bottom + 1).map((x) => x.s);
        const hit = []; for (let a = 0; a < ts.length; a++) for (let c = a + 1; c < ts.length; c++) { const p = ts[a].r, q = ts[c].r;
          if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) hit.push(`${ts[a].s} × ${ts[c].s}`); }
        return { n: ts.length, out, hit }; });
      check(`the layer drawing's ${g.n} words: none cut (${g.out.join(' · ') || 'none'}) · none over another (${g.hit.join(' · ') || 'none'})`, g.n > 4 && g.out.length === 0 && g.hit.length === 0, g);
    }
    { // 6단계 걸음 7 (S6_걸음0 §2): box / split · the coordinates — this window's options in the frame's tool row (rc8's own
      // buttons gone in a 2판 window) · kept after a reload
      const W = '.core-win:has([data-testid=barlayer-body])';
      const own = await body.getByTestId('ld-box').count();
      const hl = async () => ((await body.locator('table.cam-tbl th.hl').first().textContent().catch(() => '')) ?? '').trim();
      const h0 = await hl();
      await p.locator(`${W} [data-cmd="opt.barlayer.view.split"]`).first().click(); await p.waitForTimeout(600);
      const split = await body.getByTestId('layer-split').count();
      await p.locator(`${W} [data-cmd="opt.barlayer.view.box"]`).first().click(); await p.waitForTimeout(400);
      await p.locator(`${W} [data-cmd="opt.barlayer.coord"]`).first().click(); await p.waitForTimeout(250); await p.locator('[data-cmd="opt.barlayer.coord.abs"]').last().click(); await p.waitForTimeout(600);
      const h1 = await hl();
      check(`rc8's own box/split gone (${own}) · 분해 → the split drawing (${split}) · 좌표 → 보정값: the camera table's strong column "${h0}" → "${h1}"`, own === 0 && split === 1 && /^d /.test(h0) && /(보정값|측정값)/.test(h1), { own, split, h0, h1 });
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      await body.getByTestId('layer-detail').waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800);
      const h2 = await hl();
      check(`kept by the frame — after a reload the strong column "${h2}"`, /(보정값|측정값)/.test(h2), h2);
      await p.locator(`${W} [data-cmd="opt.barlayer.coord"]`).first().click(); await p.waitForTimeout(250); await p.locator('[data-cmd="opt.barlayer.coord.rel"]').last().click(); await p.waitForTimeout(400);
    }
    await p.locator('.core-win:has([data-testid=barlayer-body]) .core-win-head').click(); await p.keyboard.press('PageDown');
    await p.waitForFunction(() => /Bar2\|/.test(document.querySelector('[data-testid=barlayer-body]')?.getAttribute('data-uid') ?? ''), null, { timeout: 30000 }).catch(() => {});
    check(`PageDown → the next bar (${(await body.getAttribute('data-uid'))?.split('|')[3]})`, /Bar2\|/.test((await body.getAttribute('data-uid')) ?? ''), null);
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
