// U-133 ADDITIONAL_DATUM (review S5-5 §3 — the layer-name function before the receiving code): no bar carries dummy layers
// yet, so the bar's answer is given `dummy: 2` on the way (the page's request answered with the server's body + that field)
// and the FP chart's layer labels (the y axis' numbers) are read with and without it: a 2판 window labels every layer k as
// k + 2 · the old frame (rc8's FP window) labels them as they were (S5-5 Q7). Without the field both read the same as
// before (the same checks of the four windows say the rest).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/layer_name_check.cjs <base url>
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
const N = 2;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const ctxOf = async (dummy) => {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('r2r.ui.barFp', '1'); } catch { /* none */ } });
    if (dummy) await ctx.route(/\/api\/bar\?/, async (route) => { const r = await route.fetch(); const j = await r.json(); await route.fulfill({ response: r, json: { ...j, dummy } }); });
    return ctx;
  };
  // the integer labels of the layer axis (the y axis' tick texts) of a chart
  const labels = (chart) => chart.locator('svg').first().evaluate((e) => [...e.querySelectorAll('text[text-anchor="end"]')].map((t) => t.textContent ?? '').filter((x) => /^\d+$/.test(x)).map(Number));
  const fresh = async (dummy) => { // 2판: the first roll's first bar's FP 차트
    const p = await (await ctxOf(dummy)).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p); /* (걸음 2-4: the FP 차트 takes bars — the roll's bars through 넘기기) */ await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-rbtn[data-cmd="open.fpchart"]');
    const body = p.locator('[data-testid=fpchart-body]').first();
    await body.locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const out = { uid: await body.getAttribute('data-uid'), ds: await body.getAttribute('data-ds'), labels: await labels(body.locator('[data-testid=fp-chart-x]')) };
    await p.context().close();
    return out;
  };
  const old = async (dummy, uid, ds) => { // the old frame: the same bar's FP1 window
    const q = await (await ctxOf(dummy)).newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    await q.goto(`${BASE}/bar/u/${encodeURIComponent(uid)}?dataset=${ds}&shell=old`, { waitUntil: 'networkidle' });
    await q.getByTestId('bar-pos').waitFor({ timeout: 60000 });
    if ((await q.getByTestId('cam-panel').getAttribute('data-open')) !== '1') await q.getByTestId('cam-toggle').click();
    await q.getByTestId('cam-fp').first().click();
    const win = q.getByTestId('fp-window').first();
    await win.getByTestId('fp-chart-x').waitFor({ timeout: 30000 }); await q.waitForTimeout(1500);
    const out = await labels(win.getByTestId('fp-chart-x'));
    await q.context().close();
    return out;
  };
  try {
    const a0 = await fresh(0), a2 = await fresh(N);
    // (review S7-3 §2: the ticks are round in the numbers shown — the same round ones, not each shifted by the dummies; the
    //  top label is the bar's last layer as the machine counts: + N. Without the machine's numbers the top would stay as it was.)
    const top0 = a0.labels[a0.labels.length - 1], top2 = a2.labels[a2.labels.length - 1];
    check(`2판: the layer axis in the machine's numbers with the bar's dummy ${N} — round ticks as shown · the top = the last layer + ${N} (${a0.labels.join(' ')} → ${a2.labels.join(' ')})`,
      a0.labels.length >= 3 && top2 === top0 + N && a2.labels.slice(0, -1).every((k) => k % 5 === 0 && a0.labels.includes(k)), { a0: a0.labels, a2: a2.labels });
    const o0 = await old(0, a0.uid, a0.ds), o2 = await old(N, a0.uid, a0.ds);
    check(`the old frame: its labels as they were with the dummy (${o0.join(' ')} · ${o2.join(' ')})`, o0.length >= 3 && JSON.stringify(o0) === JSON.stringify(o2), { o0, o2 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
