// 12/14 S8-4e (현장 · rc8 에 있던 것 되살림): the 3D window's 편차 배율 · 층 높이 배율 sliders beside the layer slider. The slider moved
// → the 3D's data-exag · 자동 off (the button · the detail pane's box) · the number (Enter · left by a press on the 3D · on the
// explorer) · [자동] back (the slider shows the fitted factor) · 층 높이 배율 slider and number (the badge's Z) · the detail pane's
// value moves the slider · the same in a floating window · 1366 light: one row with the layer slider or the scales above — no
// overflow · page errors 0 · pictures (OUT: 1920 dark · 1366 light).
// Usage: node scripts/bar3d_scale_slider_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { rollToBars, openDetail } = require('./lib/pickBars.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 300)}`); };
const shotOf = async (p, name) => { if (!OUT) return; const { shot } = require('./shot_guard.cjs'); if (process.env.RAW) await p.screenshot({ path: `${OUT}/${name}.png` }); else await shot(p, { path: `${OUT}/${name}.png` }); }; // (RAW=1: a look only, never committed)
async function open(b, w, h, scheme) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  for (let i = 0; i < 2 && (await p.evaluate(() => document.documentElement.dataset.theme)) !== scheme; i++) { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(500); } // (the app's own theme)
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
  await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p);
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
  await p.getByTestId('bar3d-body').first().waitFor({ timeout: 60000 }); await p.getByTestId('b3-scale').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
  return p;
}
const rowOf = (p) => p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), l = r('[data-testid=layer-ctl]'), c = r('[data-testid=b3-scale]'), w = r('[data-testid=bar3d-body]');
  return { one: Math.abs((l.top + l.height / 2) - (c.top + c.height / 2)) < 12, win: Math.round(w.width) }; }); // (S8-5 §2: one row over 1400 px)
const setRange = (loc, v) => loc.evaluate((el, x) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, String(x)); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const p = await open(b, 1920, 1080, 'dark');
    const body = p.getByTestId('bar3d-body').first(), W = '.core-win:has([data-testid=bar3d-body])';
    const exag = async () => Number(await body.getAttribute('data-exag'));
    const badge = async () => (await body.locator('.badge', { hasText: /편차 확대/ }).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const autoOn = async () => (await p.getByTestId('b3-auto').first().getAttribute('aria-pressed')) === 'true';
    const lc = await p.getByTestId('layer-ctl').first().boundingBox(), sc = await p.getByTestId('b3-scale').first().boundingBox();
    check(`1920: the scales beside the layer slider — one row (layer ${Math.round(lc.y + lc.height / 2)} · scales ${Math.round(sc.y + sc.height / 2)})`, Math.abs((lc.y + lc.height / 2) - (sc.y + sc.height / 2)) < 12 && sc.x > lc.x + lc.width - 2, { lc, sc });
    const a0 = await autoOn(), x0 = await exag(), n0 = Number(await p.getByTestId('b3-factor-num').first().inputValue());
    check(`at first 자동 on · the slider's number = the fitted factor (${n0} · drawn ×${x0})`, a0 && n0 === Math.round(x0), { a0, n0, x0 });
    await setRange(p.getByTestId('b3-factor-slider').first(), 500); await p.waitForTimeout(900);
    const x1 = await exag();
    check(`the factor slider moved (half way) → drawn ×${x1} (≈ √500 = 22) · 자동 off`, x1 === 22 && !(await autoOn()), { x1 });
    await openDetail(p); await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(400);
    { const g = await rowOf(p); check(`1920 · the detail pane open: window ${g.win} px → ${g.one ? 'one row' : 'the scales above'} (one row whenever over 1400 px)`, g.one || g.win <= 1400, g); }
    const dAuto = p.locator('[data-testid=detail-options] input[data-opt="auto"]').first(), dF = p.locator('[data-testid=detail-options] input[data-opt="factor"]').first();
    check(`the detail pane moves with it (자동 ${await dAuto.isChecked() ? '켬' : '끔'} · 편차 배율 ${await dF.inputValue()})`, !(await dAuto.isChecked()) && (await dF.inputValue()) === '22', {});
    const num = p.getByTestId('b3-factor-num').first();
    await num.click(); await num.fill('80'); await num.press('Enter'); await p.waitForTimeout(800);
    check(`the number 80 + Enter → drawn ×${await exag()}`, (await exag()) === 80, {});
    await num.click(); await num.fill('120'); const cb = await body.locator('canvas').first().boundingBox(); await p.mouse.click(cb.x + cb.width * 0.85, cb.y + cb.height * 0.15); await p.waitForTimeout(900);
    check(`the number 120, left by a press on the 3D → drawn ×${await exag()}`, (await exag()) === 120, {});
    await num.click(); await num.fill('45'); await p.getByTestId('explorer-filter').click(); await p.waitForTimeout(900);
    check(`the number 45, left by a press on the explorer → drawn ×${await exag()}`, (await exag()) === 45, {});
    await num.click(); await num.fill('46'); await num.press('ArrowUp'); await num.press('Enter'); await p.waitForTimeout(600);
    check(`keys in the number stay there (↑ does not move the layer · 47 drawn ×${await exag()})`, (await exag()) === 47, {});
    await p.getByTestId('b3-auto').first().click(); await p.waitForTimeout(900);
    const x2 = await exag(), n2 = Number(await num.inputValue());
    check(`[자동] → on again · drawn ×${x2} (fitted) · the slider's number ${n2} · badge "${await badge()}"`, (await autoOn()) && x2 === x0 && n2 === Math.round(x2) && (await badge()).includes('자동'), { x2, n2 });
    await setRange(p.getByTestId('b3-z-slider').first(), 1000); await p.waitForTimeout(800);
    check(`the 층 높이 slider to its end → badge "${await badge()}" (Z ×20)`, (await badge()).includes('Z ×20'), {});
    const zn = p.getByTestId('b3-z-num').first(); await zn.click(); await zn.fill('2.5'); await p.mouse.click(cb.x + cb.width * 0.85, cb.y + cb.height * 0.15); await p.waitForTimeout(800);
    check(`the 층 높이 number 2.5, left on the 3D → badge "${await badge()}"`, (await badge()).includes('Z ×2.5'), {});
    await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(300);
    if (await dAuto.isChecked()) { await dAuto.click(); await p.waitForTimeout(400); }
    await dF.click(); await dF.fill('150'); await dF.press('Enter'); await p.waitForTimeout(800);
    check(`the detail pane's 150 → the slider's number ${await num.inputValue()} · drawn ×${await exag()}`, (await num.inputValue()) === '150' && (await exag()) === 150, {});
    { // (S8-6a §1: d743ce90 kept — 자동 must stay as set when the factor did not change by hand · ⓒ ⓓ as 0.6.0)
      const au = p.getByTestId('b3-auto').first(), dAttr = async () => body.getByTestId('b3-scale').getAttribute('data-auto');
      await au.click(); await p.waitForTimeout(1500);
      check(`ⓐ [자동] on → stays on (data-auto ${await dAttr()} after 1.5 s)`, (await dAttr()) === 'true', {});
      const xa = await exag(); await au.click(); await p.waitForTimeout(900); const xb = await exag();
      check(`ⓒ [자동] off → no jump (×${xa} → ×${xb}) · 자동 ${await dAttr()}`, xa === xb && (await dAttr()) === 'false', { xa, xb });
      await au.click(); await p.waitForTimeout(900); const shownN = await num.inputValue();
      await num.click(); await num.fill(''); await num.pressSequentially(shownN); await num.press('Enter'); // (typed as a person would — fill() of the same text changes nothing) await p.waitForTimeout(900);
      check(`ⓓ the shown number ${shownN} typed again + Enter (자동 on) → 자동 off · ×${await exag()}`, (await dAttr()) === 'false' && String(await exag()) === shownN, {});
      await au.click(); await p.waitForTimeout(900); // (자동 on · the stored factor ${shownN} — not 200)
      await p.reload({ waitUntil: 'networkidle' }); await p.getByTestId('b3-scale').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
      check(`ⓑ-1 F5 with 자동 on and a stored factor ≠ 200 → 자동 still on (${await p.getByTestId('b3-scale').first().getAttribute('data-auto')})`, (await p.getByTestId('b3-scale').first().getAttribute('data-auto')) === 'true', {});
    }
    await shotOf(p, 'S8e_b3scale_dark_1920');
    const id = await p.locator(W).first().getAttribute('data-win');
    await p.locator(`section.core-win[data-win="${id}"] [data-cmd="win.float"]`).click(); await p.waitForTimeout(1500);
    check(`ⓑ-2 floated → 자동 still on (${await p.locator(`section.core-win[data-win="${id}"] [data-testid=b3-scale]`).first().getAttribute('data-auto')})`, (await p.locator(`section.core-win[data-win="${id}"] [data-testid=b3-scale]`).first().getAttribute('data-auto')) === 'true', {});
    const fs = p.locator(`section.core-win[data-win="${id}"] [data-testid=b3-factor-slider]`).first();
    if (await fs.count()) { await setRange(fs, 250); await p.waitForTimeout(900); const xf = Number(await p.locator(`section.core-win[data-win="${id}"] [data-testid=bar3d-body]`).getAttribute('data-exag'));
      check(`a floating window: the slider there → drawn ×${xf} (≈ 500^¼ = 5)`, xf === 5, { xf }); }
    else check('a floating window: the slider there', false, { none: true });
    await p.context().close();
    { const m = await open(b, 1680, 1050, 'dark'); const g = await rowOf(m); check(`1680: window ${g.win} px → ${g.one ? 'one row' : 'the scales above'}`, g.one && g.win > 1400, g);
      // (S8-6a ⓑ-4: two 3D windows — the kind's option: one slider moves both, 자동 off in both)
      const w1 = await m.locator('section.core-win:has([data-testid=bar3d-body])').first().getAttribute('data-win');
      await m.locator(`section.core-win[data-win="${w1}"] .core-win-name`).click({ button: 'right' }); await m.waitForTimeout(200); await m.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click(); // (the window's quick menu)
      await m.waitForTimeout(1500); await m.click('.core-ribbon-tabs [data-tab="tab.home"]'); await m.click('[data-cmd="arrange.tile"]'); // (both shown — a tab's body is mounted only when shown)
      await m.waitForTimeout(3000); const bodies = m.locator('[data-testid=bar3d-body]');
      if ((await bodies.count()) >= 2) { await setRange(m.locator(`section.core-win[data-win="${w1}"] [data-testid=b3-factor-slider]`).first(), 750); await m.waitForTimeout(1200);
        const st = await m.evaluate(() => [...document.querySelectorAll('[data-testid=bar3d-body]')].map((x) => [x.getAttribute('data-exag'), x.querySelector('[data-testid=b3-scale]')?.getAttribute('data-auto')]));
        check(`ⓑ-4 two 3D windows: one slider → both ${JSON.stringify(st)} (same factor · 자동 off)`, st.length >= 2 && st.every((x) => x[0] === st[0][0] && x[1] === 'false'), st); }
      else check('ⓑ-4 two 3D windows (a clone)', false, { bodies: await bodies.count() });
      await m.context().close(); }
    const q = await open(b, 1366, 768, 'light');
    const geo = await q.evaluate(() => { const bd = document.querySelector('[data-testid=bar3d-body]').getBoundingClientRect(), r = (s) => document.querySelector(s)?.getBoundingClientRect();
      const bt = r('[data-testid=b3-bottom]'), sc2 = r('[data-testid=b3-scale]'), lc2 = r('[data-testid=layer-ctl]');
      const leg = [...document.querySelectorAll('[data-testid=bar3d-body] .badge')].find((x) => /이동평균|간격 변화|legend/.test(x.textContent || '') && x.getBoundingClientRect().left < bd.left + 40)?.getBoundingClientRect();
      const hit = (a, c) => a && c && a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
      return { inside: bt.left >= bd.left && bt.right <= bd.right && bt.bottom <= bd.bottom, overLegend: !!hit(sc2, leg) || !!hit(lc2, leg), sc: [sc2.left, sc2.top, sc2.width], lc: [lc2.left, lc2.top, lc2.width], bodyW: bd.width, scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth }; });
    check(`1366 light: the row inside the window · over nothing on the left · no page scroll (window ${Math.round(geo.bodyW)} px · scales ${geo.sc.map(Math.round)} · layer ${geo.lc.map(Math.round)})`, geo.inside && !geo.overLegend && !geo.scroll, geo);
    await shotOf(q, 'S8e_b3scale_light_1366');
    await q.context().close();
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 22 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
