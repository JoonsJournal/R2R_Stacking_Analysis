// 5단계 차례 1 걸음 14 (START_S5 §3 ② — "rc8 과 같은 숫자"): ④ FP 차트 in the 2판 window ↔ the old frame's FP window of the
// same bar and camera (value kind Datum 상대값 · 홀짝 전체): the tooltip's line at the layers both point at (layer · value ·
// time · grade · flag — the same words since step 13) and the value axis' two ends (the value fit — 80 %). The drawing's
// sizes differ (the window's · the dock's), so each is swept and the layers both saw are compared.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fpchart_same_check.cjs <base url>
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    // the 2판 window: the first roll's first bar, camera FP1
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p); /* (걸음 2-4: the FP 차트 takes bars — the roll's bars through 넘기기) */ await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-rbtn[data-cmd="open.fpchart"]');
    const body = p.locator('[data-testid=fpchart-body]').first();
    await body.locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const uid = await body.getAttribute('data-uid'), ds = await body.getAttribute('data-ds');
    const ends = async (chart) => chart.locator('svg').first().evaluate((e) => [...e.querySelectorAll('text')].map((t) => t.textContent ?? '').filter((x) => /^-?\d+\.\d( µm)?$/.test(x)).map((x) => x.replace(' µm', '')).join(' … '));
    // (the drawings' heights differ — a pixel is about a layer, so a pointer at the "same" place lands ± 1 apart: each chart
    //  is swept every 3 px and the layers both saw are compared — hundreds)
    const sample = async (page, chart, tipSel, step = 3) => {
      const g = await chart.locator('svg').first().boundingBox(), out = new Map();
      for (let y = g.y + 20; y < g.y + g.height - 24; y += step) {
        await page.mouse.move(g.x + g.width * 0.5, y); await page.waitForTimeout(25);
        const tx = ((await page.locator(tipSel).first().textContent().catch(() => '')) ?? '').trim();
        const m = /^(\d+)층/.exec(tx); if (m) out.set(m[1], tx);
      }
      return out;
    };
    const newX = body.locator('[data-testid=fp-chart-x]');
    const a = await sample(p, newX, '.core-tip'), aEnds = await ends(newX);
    // the old frame: the same bar's FP1 window (rc8's floating window)
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('r2r.ui.barFp', '1'); } catch { /* none */ } });
    const q = await ctx.newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    await q.goto(`${BASE}/bar/u/${encodeURIComponent(uid)}?dataset=${ds}&shell=old`, { waitUntil: 'networkidle' });
    await q.getByTestId('bar-pos').waitFor({ timeout: 60000 });
    if ((await q.getByTestId('cam-panel').getAttribute('data-open')) !== '1') await q.getByTestId('cam-toggle').click();
    await q.getByTestId('cam-fp').first().click();
    const win = q.getByTestId('fp-window').first();
    await win.getByTestId('fp-chart-x').waitFor({ timeout: 30000 }); await q.waitForTimeout(1500);
    const oldX = win.getByTestId('fp-chart-x');
    const camOld = await win.getAttribute('data-cam');
    const o = await sample(q, oldX, '[data-testid=fp-tip]', 1), oEnds = await ends(oldX);
    const both = [...a.keys()].filter((k) => o.has(k));
    const differ = both.filter((k) => a.get(k) !== o.get(k)).map((k) => ({ layer: k, new: a.get(k), old: o.get(k) }));
    check(`the bar (${uid}) · FP1 in both (old: ${camOld})`, !!uid && !!ds && camOld === 'FP1', { uid, ds, camOld });
    check(`the tooltip at the layers both pointed at — ${both.length} layers, ${differ.length} differ (e.g. "${a.get(both[0]) ?? ''}")`, both.length >= 50 && differ.length === 0, { differ: differ.slice(0, 4), a: a.size, o: o.size });
    check(`the value axis' ends — 2판 ${aEnds} · old ${oEnds}`, !!aEnds && aEnds === oEnds, { aEnds, oEnds });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
