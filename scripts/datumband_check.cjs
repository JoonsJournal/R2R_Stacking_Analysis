// 6단계 걸음 12 (review S6-13 §2): the grey band's name in 층 성분 · FP 모두 is the bar's own Datum range in the machine's
// numbers — "Datum 층 6~25" on a bar with 5 dummy layers (U-133), "1~20" on one without. On a server whose data set is the
// dummy test data ('더미 시험(U-133)' — as dummy3d_check): each window pages bars until it has met one with dummies and one
// without; every note read = the app's own answer (datum.n · dummy of /api/bar).
// Headless Chrome against a built app on that server. Usage: NODE_PATH=frontend/node_modules node scripts/datumband_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    for (const kind of ['barprof', 'barfpall']) {
      const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
      await row(4, 0).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click(`.core-ribbon [data-cmd="open.${kind}"]`);
      const body = p.getByTestId(`${kind}-body`).first();
      const seen = [];
      for (let i = 0; i < 8; i++) {
        await body.getByTestId('datum-band-note').first().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(400);
        const uid = await body.getAttribute('data-uid'), ds = await body.getAttribute('data-ds');
        const tx = ((await body.getByTestId('datum-band-note').first().textContent().catch(() => '')) ?? '').trim();
        const bd = await p.evaluate(async ([u, d]) => { const r = await (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all${d ? `&dataset=${d}` : ''}`)).json(); return { n: r.datum?.n ?? null, dummy: r.dummy ?? 0 }; }, [uid, ds]);
        const want = bd.n ? `Datum 층 ${1 + bd.dummy}~${bd.n + bd.dummy}` : 'Datum 층';
        // (rc4 · review S7-1 §2) 층 성분's layer axis in the machine's numbers too: its first tick = 1 + the bar's dummies
        const ticks = kind === 'barprof' ? (await body.getByTestId('lp-tick').allTextContents()).map(Number)
          // (FP 모두: its first column's layer axis — the numbers at its left; the top one = the bar's last layer as the machine counts)
          : (await body.getByTestId('fp-all-col').first().locator('svg text[text-anchor=end]').allTextContents()).map((x) => Number(x.trim())).filter((x) => Number.isInteger(x)).sort((x, y) => x - y);
        const last = await p.evaluate(async ([u, d]) => { const r = await (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all${d ? `&dataset=${d}` : ''}`)).json(); return r.layers.layer_idx[r.layers.layer_idx.length - 1]; }, [uid, ds]);
        seen.push({ bar: uid?.split('|')[3], dummy: bd.dummy, tx, want, ok: tx.endsWith(want), ticks, last });
        if (seen.some((x) => x.dummy > 0) && seen.some((x) => x.dummy === 0)) break;
        await p.locator(`.core-win:has([data-testid=${kind}-body]) .core-win-head`).click();
        await p.keyboard.press('PageDown');
        await p.waitForFunction(([k, u]) => document.querySelector(`[data-testid=${k}-body]`)?.getAttribute('data-uid') !== u, [kind, uid], { timeout: 30000 }).catch(() => {});
      }
      const d = seen.find((x) => x.dummy > 0);
      check(`${kind}: every band note = the bar's own (${seen.map((x) => `${x.bar} 더미 ${x.dummy} "${x.tx.replace(/^.*= /, '')}"`).join(' · ')})`, seen.length > 0 && seen.every((x) => x.ok), seen);
      check(`${kind}: a bar with dummies met — its band in the machine's numbers (${d ? `${d.bar}: "${d.want}"` : 'none'})`, !!d && d.ok && !/Datum 층 1~/.test(d.tx), d ?? null);
      if (kind === 'barprof') check(`barprof: the layer axis begins at the bar's first machine number · its middle ticks round as shown (${seen.map((x) => `${x.bar} 더미 ${x.dummy}: ${x.ticks?.join(' · ')}`).join(' · ')})`,
        seen.length > 0 && seen.every((x) => x.ticks?.length >= 3 && x.ticks[0] === 1 + x.dummy && x.ticks.slice(1, -1).every((v) => v % 5 === 0)), seen.map((x) => ({ bar: x.bar, dummy: x.dummy, ticks: x.ticks })));
      if (kind === 'barfpall') check(`barfpall: the layer axis in the machine's numbers — its top = the last layer + dummies · the others round (${seen.map((x) => `${x.bar} 더미 ${x.dummy}: ${x.ticks?.join(' · ')}`).join(' · ')})`,
        seen.length > 0 && seen.every((x) => x.ticks?.length >= 3 && x.ticks[x.ticks.length - 1] === x.last + x.dummy && x.ticks.slice(0, -1).every((v) => v % 5 === 0)), seen.map((x) => ({ bar: x.bar, dummy: x.dummy, last: x.last, ticks: x.ticks })));
      await p.context().close();
    }
    { // (S6-4 §3 ③) 층 상세's title on a bar with dummies: the machine's number, as the conclusion's words — a layer picked in a
      // 3D window of the same group
      const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
      await row(4, 0).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barlayer"]');
      const body = p.getByTestId('barlayer-body').first(); await body.getByTestId('layer-detail').first().waitFor({ timeout: 60000 }).catch(() => {});
      const dummyOf = async () => p.evaluate(async ([u, d]) => (await (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all${d ? `&dataset=${d}` : ''}`)).json()).dummy ?? 0,
        [await body.getAttribute('data-uid'), await body.getAttribute('data-ds')]);
      let dm = await dummyOf();
      for (let i = 0; i < 8 && !(dm > 0); i++) {
        const u = await body.getAttribute('data-uid');
        await p.locator('.core-win:has([data-testid=barlayer-body]) .core-win-head').click(); await p.keyboard.press('PageDown');
        await p.waitForFunction((x) => document.querySelector('[data-testid=barlayer-body]')?.getAttribute('data-uid') !== x, u, { timeout: 30000 }).catch(() => {});
        await p.waitForTimeout(600); dm = await dummyOf();
      }
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
      const d3 = p.getByTestId('bar3d-body').first(); await p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 }); await p.waitForTimeout(2000);
      const cv = await d3.locator('canvas').first().boundingBox();
      for (const fy of [0.5, 0.45, 0.55, 0.4, 0.6]) { await p.mouse.click(cv.x + cv.width / 2, cv.y + cv.height * fy); await p.waitForTimeout(600); if (await body.getAttribute('data-layer')) break; }
      const layer = await body.getAttribute('data-layer'), title = ((await body.locator('[data-testid=layer-detail] .panel-title').first().textContent().catch(() => '')) ?? '').trim();
      const want = layer ? `층 ${Number(layer) + dm} 상세` : '?';
      check(`층 상세 on ${(await body.getAttribute('data-uid'))?.split('|')[3]} (dummies ${dm}) · layer ${layer} picked in the 3D → "${title}" (want "${want}" — the machine's number)`, dm > 0 && layer != null && title === want, { dm, layer, title });
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
