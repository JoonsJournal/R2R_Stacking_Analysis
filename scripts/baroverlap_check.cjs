// 6단계 상면 겹침 — first light: baroverlap opens on the group's bar, drawn open (rc8 folded it) · asked of the window's data
// set (dataset= · 200) · an edge pressed → the group's layer is that edge's own layer NUMBER (the host: place → number) · then
// the edge drawn thick is exactly that layer's (number → place → rc8's z[sel]) · PageDown: the next bar.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/baroverlap_check.cjs <base url>
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [], asked = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    p.on('response', (r) => { if (/\/overlap/.test(r.url())) asked.push({ url: r.url(), status: r.status() }); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.baroverlap"]');
    const body = p.getByTestId('baroverlap-body').first(); await body.getByTestId('overlap-body').waitFor({ timeout: 60000 }); await p.waitForTimeout(300);
    const ds = await body.getAttribute('data-ds'), edges = await body.getByTestId('overlap-edge').count();
    check(`opens on the roll's first bar (${(await body.getAttribute('data-uid'))?.split('|')[3]}) · drawn open · ${edges} edges · asked of the window's data set (${asked.length} · ${[...new Set(asked.map((a) => a.status))]})`,
      /Bar1\|/.test((await body.getAttribute('data-uid')) ?? '') && edges > 0 && asked.length > 0 && asked.every((a) => a.url.includes(`dataset=${ds}`) && a.status === 200), asked.slice(0, 2));
    { // 6단계 걸음 12 (review S6-5 §4 ① ②): the drawing fits the window's short side · the deviation never shrunk (×1 at least)
      const sv = await body.getByTestId('overlap-body').locator('svg').first().boundingBox(), wb = await body.boundingBox();
      const kk = Number(await body.getByTestId('overlap-body').getAttribute('data-k')), line = (await body.getByTestId('overlap-body').innerText()).match(/편차 ×([\d.]+)/)?.[1];
      check(`the drawing ${Math.round(sv.width)} × ${Math.round(sv.height)} px in a window ${Math.round(wb.width)} × ${Math.round(wb.height)} (rc8: 220) · 편차 ×${line} (k ${kk.toFixed(2)} ≥ 1)`,
        Math.min(sv.width, sv.height) > 0.6 * Math.min(wb.width, wb.height) && kk >= 1 && Number(line) >= 1, { sv, wb, kk, line });
    }
    const before = await body.getAttribute('data-layer');
    const e = body.getByTestId('overlap-edge').nth(Math.min(1, edges - 1)); const E = await e.getAttribute('data-layer');
    await e.dispatchEvent('click'); await p.waitForTimeout(800);
    const L = await body.getAttribute('data-layer');
    const thick = await body.getByTestId('overlap-edge').evaluateAll((l) => l.filter((x) => x.getAttribute('stroke-width') === '4').map((x) => x.dataset.layer));
    check(`an edge pressed (layer ${E}) → the group's layer ${before ?? 'none'} → ${L} · drawn thick: ${[...new Set(thick)].join(', ') || 'none'}`, L === E && L !== before && thick.length > 0 && thick.every((x) => x === E), { E, L, thick });
    { // 걸음 12 (S6-5 §4): a layer number of the line presses as an edge — the group's layer · that edge thick
      const nb = body.getByTestId('overlap-layer').last(); const N = await nb.getAttribute('data-layer');
      await nb.click(); await p.waitForTimeout(700);
      const L2 = await body.getAttribute('data-layer'), thick = await body.getByTestId('overlap-edge').evaluateAll((l) => l.filter((x) => x.getAttribute('stroke-width') === '4').map((x) => x.dataset.layer));
      check(`the line's number ${N} pressed → the group's layer ${L2} · its edge thick (${[...new Set(thick)]})`, N != null && L2 === N && thick.length > 0 && thick.every((x) => x === N), { N, L2, thick });
    }
    await p.locator('.core-win:has([data-testid=baroverlap-body]) .core-win-head').click(); await p.keyboard.press('PageDown');
    await p.waitForFunction(() => /Bar2\|/.test(document.querySelector('[data-testid=baroverlap-body]')?.getAttribute('data-uid') ?? ''), null, { timeout: 30000 }).catch(() => {});
    check(`PageDown → the next bar (${(await body.getAttribute('data-uid'))?.split('|')[3]})`, /Bar2\|/.test((await body.getAttribute('data-uid')) ?? ''), null);
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
