// Stage 4 차례 4 걸음 4 (ARCH_05 6.9 ① ② · UI_05 1장 · 2장): the FP 연속 차트 window of the 2판 frame draws rc8's chart
// with what it is given from outside — two rolls picked in the explorer → a window with the real chart (its canvases
// drawn, its data set's rolls) · S4-34: the server's settings not read → said with why and [다시 읽기] → read → the
// chart · S4-35: the chart uses the window's width and follows it (하나 · 좌우 · 2 × 2 · the explorer closed) · S4-36: the
// zoom while the wheel turns is live (the group's window follows · kept once) · S4-39: no request of the window fails
// (4xx · 5xx — but the one made to fail) · two windows of the kind: the value kind (the window's option) changes one, the parity
// (the sync group's) both · the old frame's store is not written by the window (its parity stays) · no page error.
// Photos (dark): the window at 1920 and 1366. Headless Chrome against a built app (`?shell=v07`).
// Usage: NODE_PATH=frontend/node_modules node scripts/fprun_window_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const [BASE, SHOTS] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    // S4-39: every request the window makes that fails (4xx · 5xx) is a failure of this check — but the one made to fail
    const failed = [];
    const asked = []; // (step 7: the big question's requests — the whole run, not a zoom's part)
    p.on('request', (r) => { const u = r.url(); if (/\/fp-run\?/.test(u) && !/[?&]x0=/.test(u)) asked.push(u); });
    let allowSettings = true;
    p.on('response', (r) => { const u = r.url(); if (u.includes('/api/') && r.status() >= 400 && !(allowSettings && u.includes('/api/settings'))) failed.push(`${r.status()} ${u.replace(/^https?:\/\/[^/]+/, '')}`); });
    await ctx.route('**/api/settings', (r) => r.fulfill({ status: 500, body: 'down' })); // (S4-34: the settings fail first)
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (level, n) => p.locator(`[role=treeitem][aria-level="${level}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    const oldParity = await p.evaluate(() => sessionStorage.getItem('r2r.parity') ?? localStorage.getItem('r2r.parity'));
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const say = p.locator('[data-testid=fprun-settings][data-state=failed]');
    await say.waitFor({ timeout: 15000 });
    const sayText = await say.textContent();
    check('S4-34: the settings not read — said with why and [다시 읽기] (not an empty window)', sayText.includes('분석 설정을 읽지 못함 — 500') && sayText.includes('다시 읽기'), sayText);
    await ctx.unroute('**/api/settings');
    allowSettings = false;
    await say.locator('button').click();
    const body = p.locator('[data-testid=fprun-body]').first();
    await body.waitFor({ timeout: 15000 });
    // the chart drawn: its value canvases carry ink (not an empty box) — the largest canvas, pixels that are not clear
    const t0 = Date.now();
    let ink = 0;
    while (Date.now() - t0 < 30000 && ink < 500) {
      ink = await body.evaluate((el) => {
        const cs = [...el.querySelectorAll('canvas')].filter((c) => c.width * c.height > 20000);
        let n = 0;
        for (const c of cs) { const d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data; if (!d) continue; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++; }
        return n;
      });
      if (ink < 500) await p.waitForTimeout(300);
    }
    check(`the window draws rc8's chart with its rolls (ink ${ink} px sampled · ${((Date.now() - t0) / 1000).toFixed(1)} s)`, ink >= 500, ink);
    const rows = await body.locator('canvas').count();
    check(`its rows (canvases ${rows})`, rows >= 4, rows);
    // S4-35: the chart's width = the window's (less its name column and edge) — and it follows the window
    const widths = () => p.evaluate(() => [...document.querySelectorAll('.core-win')].filter((w) => w.querySelector('[data-testid=fprun-body]')).map((w) => {
      const body = w.querySelector('.core-win-body').getBoundingClientRect().width;
      const c = [...w.querySelectorAll('[data-testid=fprun-body] canvas')].map((x) => x.getBoundingClientRect().width).sort((a, b) => b - a)[0] ?? 0;
      return { body: Math.round(body), canvas: Math.round(c), used: +(c / body).toFixed(2) };
    }));
    const fills = (ws) => ws.length > 0 && ws.every((x) => x.used >= 0.85);
    const w1 = await widths();
    check(`S4-35: one window — the chart uses its width (${JSON.stringify(w1)})`, fills(w1), w1);
    if (SHOTS) {
      await p.mouse.move(960, 10); await p.waitForTimeout(300);
      await shot(p, { path: `${SHOTS}/S4_4_d1920_fprun.png` });
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(800);
      await shot(p, { path: `${SHOTS}/S4_4_d1366_fprun.png` });
      await p.setViewportSize({ width: 1920, height: 1065 }); await p.waitForTimeout(500);
    }
    // a second window of the kind (the same picked rolls)
    await p.waitForTimeout(800);
    const n0 = asked.length;
    // (rc5 #1: the ribbon brings the open one forward — U-172 ②; the second is 새 창으로 복제, drawn beside it)
    await p.locator('section.core-win .core-win-name').first().click({ button: 'right' }); await p.waitForTimeout(150); await p.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(300);
    await p.locator('[data-testid=fprun-body]').nth(1).waitFor({ timeout: 15000 });
    await p.waitForTimeout(1500);
    const n1 = asked.length;
    const lay = async (id) => { await p.click(`[data-cmd="${id}"]`); await p.waitForTimeout(1500); return widths(); };
    const w2 = await lay('arrange.side');
    if (SHOTS) { await p.mouse.move(960, 10); await shot(p, { path: `${SHOTS}/S4_35_d1920_lr.png` }); }
    const w4 = await lay('arrange.tile');
    if (SHOTS) { await p.mouse.move(960, 10); await shot(p, { path: `${SHOTS}/S4_35_d1920_22.png` }); }
    const w2b = await lay('arrange.side');
    await p.click('[data-cmd="explorer.close"]'); await p.waitForTimeout(1500);
    const wx = await widths();
    check(`S4-35: it follows the window — 좌우 ${JSON.stringify(w2)} · 2 × 2 ${JSON.stringify(w4)} · the explorer closed ${JSON.stringify(wx)}`,
      fills(w2) && fills(w4) && fills(wx) && wx[0].canvas > w2b[0].canvas, { w2, w4, w2b, wx });
    const w = (i) => p.locator('[data-testid=fprun-body]').nth(i);
    const wf = (i) => p.locator('.core-win', { has: p.locator('[data-testid=fprun-body]') }).nth(i); // (step 11: the window's frame — its tool row · notes)
    const PAR = { 'parity.odd': /^홀(수층)?▾?$/, 'parity.even': /^짝(수층)?▾?$/, 'parity.all': /^홀짝 전체▾?$/ }; // (S7-57b: 홀짝 is one button showing its value's short word)
    const on = async (i, id) => (PAR[id] ? PAR[id].test(((await wf(i).locator('.core-win-tools [data-cmd="opt.fprun.parity"]').first().textContent()) ?? '').trim())
      : (await wf(i).locator(`.core-win-tools [data-cmd="opt.fprun.${id}"]`).first().getAttribute('aria-pressed')) === 'true');
    const valueOf = (i) => wf(i).locator('.core-win-tools [data-cmd="opt.fprun.value"] .t-body').first().textContent(); // (S4-51: the value in use + ▾)
    // (both windows the same now: a group option changes both questions alike — asked once for the two)
    const np0 = asked.length;
    await wf(0).locator('.core-win-tools [data-cmd="opt.fprun.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.fprun.parity"] [data-cmd="opt.fprun.parity.even"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(1500);
    const np1 = asked.length;
    check(`step 7: both windows' new question (짝수층 — the group's) asked once for the two: +${np1 - np0}`, np1 - np0 === 1, { np0, np1 });
    await wf(0).locator('.core-win-tools [data-cmd="opt.fprun.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.fprun.parity"] [data-cmd="opt.fprun.parity.all"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(1500);
    const sameQ = asked.length;
    await wf(0).locator('.core-win-tools [data-cmd="opt.fprun.value"]').first().click(); await p.waitForTimeout(200); // (S4-51: ▾ opens the values)
    const listed = await wf(0).locator('[data-list="opt.fprun.value"] [role=menuitemradio]').evaluateAll((e) => e.map((x) => `${x.textContent.trim()}${x.getAttribute('aria-checked') === 'true' ? '*' : ''}`));
    check(`S4-51: 값 종류 ▾ lists its values, the one in use marked (${listed.join(' · ')})`, listed.length === 3 && listed.some((x) => x.endsWith('보정값*')), listed);
    await wf(0).locator('[data-list="opt.fprun.value"] [data-cmd="opt.fprun.value.rel"]').click(); await p.waitForTimeout(1500);
    check(`step 7: one question asked once — the second window (the same rolls · options · width): +${n1 - n0} request · another value kind in window 1: +${asked.length - sameQ}`,
      n1 - n0 <= 1 && asked.length - sameQ === 1, { n0, n1, sameQ, after: asked.length, asked: asked.map((u) => u.replace(/^.*fp-run/, '').replace(/product.*?&value/, 'value')) });
    const v = [await valueOf(0), await valueOf(1)];
    check('the value kind is the window\'s: window 1 → Datum 상대값, window 2 stays 보정값', v[0] === 'Datum 상대값' && v[1] === '보정값', v);
    await wf(0).locator('.core-win-tools [data-cmd="opt.fprun.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.fprun.parity"] [data-cmd="opt.fprun.parity.odd"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(500);
    const par = [await on(0, 'parity.odd'), await on(1, 'parity.odd')];
    check('the parity is the sync group\'s: both windows → 홀', par[0] && par[1], par);

    const after = await p.evaluate(() => sessionStorage.getItem('r2r.parity') ?? localStorage.getItem('r2r.parity'));
    check('the old frame\'s store is not written by the window (its parity as it was)', after === oldParity, { oldParity, after });
    // S4-36 · step 5: the zoom while the wheel turns is a live value — the group's other window follows at once, the bus
    // carries live signals, and the model (kept and sent) changes once when the wheel rests
    const ear = await ctx.newPage();
    await ear.goto(`${BASE}/api/health`);
    await ear.evaluate(() => { window.__bus = []; const ch = new BroadcastChannel('anda.baro.bus'); ch.onmessage = (e) => window.__bus.push(e.data?.t); });
    await p.bringToFront();
    const plot = await w(0).locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
    const zk = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
    await p.keyboard.down(zk);
    for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(30); }
    await p.keyboard.up(zk);
    const during = [await w(0).locator('[data-testid=fprun]').getAttribute('data-zoom'), await w(1).locator('[data-testid=fprun]').getAttribute('data-zoom')];
    await p.waitForTimeout(800);
    const bus = await ear.evaluate(() => window.__bus);
    const n = (k) => bus.filter((x) => x === k).length;
    check(`S4-36: while the wheel turns the group's other window follows (${during[0] || '—'}) · the bus: live ${n('live')} · kept ${n('grp')}`,
      during[0] && during[0] === during[1] && n('live') >= 10 && n('grp') === 1, { during, live: n('live'), grp: n('grp') });
    // S4-44: the jobs list is read once a period (the result store's poll — the status line takes it), not twice
    let lists = 0;
    const count = (r) => { if (/\/api\/q\/jobs(\?|$)/.test(r.url())) lists++; };
    p.on('request', count); await p.waitForTimeout(8000); p.off('request', count);
    check(`S4-44: the jobs list read once a period — ${lists} reads in 8 s`, lists >= 3 && lists <= 5, lists);
    check(`S4-39: no request of the window failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
