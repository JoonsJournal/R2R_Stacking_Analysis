// rc5 #4 ③ (S9d 걸음 0 §4 · 검토 S7-81): 겹쳐 보기 — ① a model picked → its bars on the layer axis (bars = the server's
// /fp-layers bars · rows of the cameras) · the time to draw ② a click on a row → that bar is the group's current one ③ rolls of
// two equipment → two groups · two colours ④ the FP 연속 차트's 겹쳐 보기 command opens it · page errors 0.
// Usage: node scripts/overlay_check.cjs <base>   (the big data)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const fpl = []; p.on('response', async (r) => { if (r.url().includes('/fp-layers')) { try { fpl.push((await r.json()).bars.length); } catch { /* */ } } });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    const eqs = p.locator('[role=treeitem][aria-level="2"]');
    const open = async (row) => { if ((await row.getAttribute('aria-expanded')) !== 'true') { await row.locator('.core-fold').click(); await p.waitForTimeout(400); } };
    const modelOf = async (i) => { const e = eqs.nth(i); await open(e); return e.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]'); };
    await (await modelOf(0)).click(); await p.waitForTimeout(300);
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.rolloverlay"]').first().click();
    await p.getByTestId('overlay-canvas').first().waitFor({ timeout: 90000 }); const ms = Date.now() - t0; await p.waitForTimeout(800);
    if (!fpl.length) fpl.push(...await p.evaluate(async () => { // (the reply is large — asked again here from the very address the page used)
      const urls = [...new Set(performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.includes('/fp-layers')))];
      return Promise.all(urls.map(async (u) => (await (await fetch(u)).json()).bars.length)); }));
    const body = p.getByTestId('rolloverlay-body'), bars = Number(await body.getAttribute('data-bars')), rows = Number(await body.getAttribute('data-rows'));
    check(`① a model → bars ${bars} = the server's ${fpl.join('+')} · rows ${rows} · drawn in ${ms} ms`, bars > 0 && bars === fpl.reduce((a, x) => a + x, 0) && rows >= 2, { bars, fpl, rows, ms });
    const cv = p.getByTestId('overlay-canvas').first(), bb = await cv.boundingBox();
    let sel = '';
    for (let dy = 0.2; dy <= 0.8 && !sel; dy += 0.05) { await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * dy); await p.waitForTimeout(250); sel = (await body.getAttribute('data-sel')) ?? ''; }
    check(`② a click on a row → the group's current bar (${sel.slice(0, 40)})`, !!sel, { sel });
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(800);
    const pk = p.getByTestId('overlay-picked'), pu = await pk.getAttribute('data-uid'), ptxt = (await pk.innerText()).replace(/\s+/g, ' ');
    check(`⑥ '선택 항목' — the current bar (${(pu ?? '').slice(0, 30)}) · "${ptxt.slice(0, 90)}"`, pu === sel && /가운데 선과의 거리/.test(ptxt), { pu, sel, ptxt });
    await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(800);
    const rr = p.getByTestId('overlay-result'), far = await rr.getAttribute('data-far'), rtxt = (await rr.innerText()).replace(/\s+/g, ' ');
    check(`⑦ '결과' — the five farthest bars (${far}) · the repeat layers · "${rtxt.slice(0, 100)}"`, far === '5' && /반복 층/.test(rtxt), { far, rtxt });
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    await p.locator('section.core-win[data-kind=rolloverlay] [data-cmd="opt.rolloverlay.xby"]').first().click(); await p.waitForTimeout(400);
    await p.locator('[role=menuitem], [role=menuitemradio], [role=option]').filter({ hasText: '같은 길이' }).first().click(); await p.waitForTimeout(800);
    check(`⑤ 가로축 → 같은 길이(%) (${await body.getAttribute('data-xby')})`, (await body.getAttribute('data-xby')) === 'xpct', null);
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    const r1 = (await modelOf(0)).locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'); await open(await modelOf(0)); await r1.click(); await p.waitForTimeout(200);
    const m2 = await modelOf(1); await open(m2); const r2 = m2.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'); await r2.click({ modifiers: [MOD] }); await p.waitForTimeout(1500);
    await p.waitForFunction(() => document.querySelector('[data-testid=rolloverlay-body]')?.getAttribute('data-groups') === '2', null, { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(3000);
    const cols = await p.getByTestId('overlay-group').evaluateAll((l) => l.map((e) => e.getAttribute('data-color')));
    check(`③ rolls of two equipment → groups ${await body.getAttribute('data-groups')} · colours ${cols.join(' · ')}`, cols.length === 2 && new Set(cols).size === 2, { cols });
    await W.closeAll(p);
    await (await modelOf(0)).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await p.waitForTimeout(3000);
    await p.locator('section.core-win[data-kind=fprun] .core-win-head').first().click(); await p.waitForTimeout(300);
    const tab = p.locator('.core-ribbon-tabs [data-tab="win.fprun"]'); if (await tab.count()) { await tab.click(); await p.waitForTimeout(300); }
    await p.locator('.core-ribbon [data-cmd="fprun.overlay"]').first().click(); await p.waitForTimeout(1500);
    const opened = await p.locator('section.core-win[data-kind=rolloverlay]').count();
    check(`④ the FP 연속 차트's 겹쳐 보기 → the window opens (${opened})`, opened === 1, { opened });
    // ⑧ 이 구간 겹쳐 보기: a span dragged on the FP 연속 차트 → the overlay draws the span's bars only · 구간만 off → all
    await W.closeAll(p);
    await (await modelOf(0)).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click();
    const ch = p.locator('[data-testid=fprun-body] [data-testid=fprun-chart] canvas').first(); await ch.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const cb = await ch.boundingBox(), at = (f) => ({ x: cb.x + cb.width * f, y: cb.y + cb.height / 2 });
    await p.mouse.move(at(0.3).x, at(0.3).y); await p.mouse.down(); await p.mouse.move(at(0.45).x, at(0.45).y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(1200);
    await p.locator('section.core-win[data-kind=fprun] .core-win-head').first().click(); await p.waitForTimeout(300);
    const tab2 = p.locator('.core-ribbon-tabs [data-tab="win.fprun"]'); if (await tab2.count()) { await tab2.click(); await p.waitForTimeout(300); }
    await p.locator('.core-ribbon [data-cmd="fprun.overlay"]').first().click();
    await p.getByTestId('overlay-canvas').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(1500);
    const ob = p.getByTestId('rolloverlay-body'), spanN = await ob.getAttribute('data-span'), barsS = Number(await ob.getAttribute('data-bars'));
    await p.locator('section.core-win[data-kind=rolloverlay] [data-cmd="opt.rolloverlay.spanOnly"]').first().click(); await p.waitForTimeout(1500);
    const barsAll = Number(await ob.getAttribute('data-bars')), span2 = await ob.getAttribute('data-span');
    check(`⑧ a span on the FP 연속 차트 → 겹쳐 보기 draws its bars only (${spanN} · ${barsS}) · 구간만 off → all (${barsAll} · span "${span2}")`,
      !!spanN && Number(spanN) > 0 && barsS === Number(spanN) && barsAll > barsS && span2 === '', { spanN, barsS, barsAll, span2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 8 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
