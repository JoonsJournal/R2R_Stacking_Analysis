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
        seen.push({ bar: uid?.split('|')[3], dummy: bd.dummy, tx, want, ok: tx.endsWith(want) });
        if (seen.some((x) => x.dummy > 0) && seen.some((x) => x.dummy === 0)) break;
        await p.locator(`.core-win:has([data-testid=${kind}-body]) .core-win-head`).click();
        await p.keyboard.press('PageDown');
        await p.waitForFunction(([k, u]) => document.querySelector(`[data-testid=${k}-body]`)?.getAttribute('data-uid') !== u, [kind, uid], { timeout: 30000 }).catch(() => {});
      }
      const d = seen.find((x) => x.dummy > 0);
      check(`${kind}: every band note = the bar's own (${seen.map((x) => `${x.bar} 더미 ${x.dummy} "${x.tx.replace(/^.*= /, '')}"`).join(' · ')})`, seen.length > 0 && seen.every((x) => x.ok), seen);
      check(`${kind}: a bar with dummies met — its band in the machine's numbers (${d ? `${d.bar}: "${d.want}"` : 'none'})`, !!d && d.ok && !/Datum 층 1~/.test(d.tx), d ?? null);
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
