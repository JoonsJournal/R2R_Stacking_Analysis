// 7단계 차례 3 걸음 2 (S7_차례3_걸음0_타임라인 §3 · 검토 S7-33 §2): 설비 타임라인 in a 2판 window (a work build):
//   ① nothing picked → the data set whole, by name — the first drawing (the ribbon click → the rows drawn) ≤ 1 s at 1920
//   ② the colour (S7-34 §2 · S7-35a — rc8's way): zoomed out one roll = one colour (its C-or-worse share on the grade colours):
//      a 0 % roll = the legend's A · A : the paper ≥ 3 : 1; zoomed in each bar its grade stripe — A = the legend's A
//   ③ the window is its frame: no shell of the old screen · no '타임라인 | 설비 비교' switch · no rc8 side panel · no notice pill
//   ④ the explorer's pick narrows it: two equipment picked → '설비 2대'
//   ⑤ picks are the window's own (S7-33 §2): a click outlines one roll, Ctrl adds — the equipment stay (the app's pick not moved) ·
//      a right click = the roll's quick menu (거르기 · 롤 분석) · the window's height: the body does not scroll, the rolls' box does
//   ⑦ on Windows the wheel hint says Ctrl · no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/timeline_check.cjs <base url> [img dir]
const { chromium } = require('playwright');

const BASE = process.argv[2], OUT = process.argv[3];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const body = '[data-testid=eqtimeline-body]';
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
    await p.waitForSelector(`${body} [data-testid=tl-roll-fill]`, { timeout: 30000 });
    const first = (Date.now() - t0) / 1000;
    const count = async () => (await p.locator(`${body} [data-testid=tl-count]`).innerText().catch(() => '')).trim();
    const sort = await p.locator(`${body} select`).first().inputValue().catch(() => '');
    check(`① nothing picked: the data set whole ("${await count()}") · by name (${sort}) · drawn in ${first.toFixed(2)} s (≤ 1 s)`, /설비 \d+대/.test(await count()) && sort === 'name' && first <= 1, first);
    const measure = (mode) => p.evaluate(([sel, mode]) => {
      const rgb = (x) => (x.startsWith('#') ? [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)) : x.match(/[\d.]+/g).slice(0, 3).map(Number));
      const lum = (v) => { const f = (u) => { u /= 255; return u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]); };
      const sw = document.querySelector(`${sel} [data-testid=grade-legend] .sw`);
      let A, n;
      if (mode === 'dist') { const r = document.querySelector(`${sel} [data-testid=tl-dist] rect[data-g="A"]`); A = r && rgb(r.getAttribute('fill')); n = document.querySelectorAll(`${sel} [data-testid=tl-dist] rect`).length; }
      else { const fills = [...document.querySelectorAll(`${sel} [data-testid=tl-roll-fill]`)].map((r) => rgb(r.getAttribute('fill')).join(','));
        const k = {}; for (const f of fills) k[f] = (k[f] ?? 0) + 1; const top = Object.entries(k).sort((a, b) => b[1] - a[1])[0]; A = top && top[0].split(',').map(Number); n = fills.length; }
      if (!A) return { n, band: '(none)', legend: '', ratio: 0 };
      let el = document.querySelector(`${sel} [data-testid=tl-roll-fill]`), bg = 'rgba(0, 0, 0, 0)'; while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { el = el.parentElement; bg = el ? getComputedStyle(el).backgroundColor : bg; }
      const L = rgb(getComputedStyle(sw).backgroundColor), B = rgb(bg);
      const [x, y] = [lum(A), lum(B)].sort((m, q) => q - m);
      return { n, band: A.join(','), legend: L.join(','), ratio: (x + 0.05) / (y + 0.05), dist: document.querySelectorAll(`${sel} [data-testid=tl-dist]`).length };
    }, [body, mode]);
    const q = await measure('quality');
    check(`② zoomed out: ${q.n} rolls one colour each (tl-dist ${q.dist}) · the most rolls' colour ${q.band} = legend A ${q.legend} · : the paper ${q.ratio.toFixed(2)} (≥ 3)`, q.n > 0 && q.dist === 0 && q.band === q.legend && q.ratio >= 3, q);
    if (OUT) await p.screenshot({ path: `${OUT}/S7_3_2_timeline_quality_d1920.png` });
    // (S7-35a: rc8's way — zoomed in, each bar its grade stripe; the stripes' A = the legend's A · the hint says it)
    const say = await p.locator(`${body} [data-testid=tl-zoom-say]`).innerText().catch(() => '');
    for (let k = 0; k < 8 && !(await p.locator(`${body} [data-testid=tl-stripes] rect[data-grade="A"]`).count()); k++) { await p.locator(`${body} button[aria-label="확대"]`).click(); await p.waitForTimeout(300); }
    const st = await p.evaluate((sel) => { const r = document.querySelector(`${sel} [data-testid=tl-stripes] rect[data-grade="A"]`), sw = document.querySelector(`${sel} [data-testid=grade-legend] .sw`);
      const rgb = (x) => (x.startsWith('#') ? [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)) : x.match(/[\d.]+/g).slice(0, 3).map(Number));
      return r ? { stripe: rgb(r.getAttribute('fill')).join(','), legend: rgb(getComputedStyle(sw).backgroundColor).join(','), n: document.querySelectorAll(`${sel} [data-testid=tl-stripes]`).length } : null; }, body);
    const wide = await p.evaluate((sel) => { const bd = document.querySelector(sel); return bd.scrollWidth - bd.clientWidth; }, body);
    check(`② zoomed in (rc8's way): ${st?.n ?? 0} rolls in bar stripes · stripe A ${st?.stripe} = legend A ${st?.legend} · the hint "${say}" · the window not widened (${wide} px)`, !!st && st.stripe === st.legend && /확대하면 bar 마다의 등급/.test(say) && wide <= 1, { st, wide });
    if (OUT) await p.screenshot({ path: `${OUT}/S7_3_2_timeline_zoomed_d1920.png` });
    await p.locator(`${body} button:has-text("맞춤")`).click(); await p.waitForTimeout(300);
    const frame = await p.evaluate((sel) => ({ shell: document.querySelectorAll(`${sel} .shell, ${sel} header`).length, view: !!document.querySelector(`${sel} [data-testid=tl-view]`),
      side: !!document.querySelector(`${sel} .tl-side`), notice: !!document.querySelector(`${sel} [data-testid=grade-notice]`) }), body);
    const rowsN = await p.evaluate((sel) => ({ tools: document.querySelector('.core-win')?.querySelectorAll('.core-win-tools').length ?? 0, heat: /히트맵/.test(document.querySelector(sel)?.textContent ?? '') }), body);
    check(`③ the window is its frame — shell ${frame.shell} · switch ${frame.view} · side panel ${frame.side} · notice ${frame.notice} · one tool row (the frame's ${rowsN.tools}) · 히트맵 ${rowsN.heat}`,
      frame.shell === 0 && !frame.view && !frame.side && !frame.notice && rowsN.tools === 0 && !rowsN.heat, { frame, rowsN });
    { const rolls = p.locator(`${body} [data-testid=tl-roll]`), before = await count();
      const picked = () => p.evaluate((sel) => [...document.querySelectorAll(`${sel} [data-testid=tl-roll]`)].filter((r) => Number(r.getAttribute('stroke-width')) === 3).length, body);
      await rolls.nth(0).click(); await p.waitForTimeout(400); const one = await picked(), after1 = await count();
      await rolls.nth(3).click({ modifiers: [MOD] }); await p.waitForTimeout(400); const two = await picked();
      await rolls.nth(3).click({ button: 'right' }); await p.waitForTimeout(400);
      const menu = await p.locator('[data-testid=quick-menu]').innerText().catch(() => ''); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      const fit = await p.evaluate((sel) => { const bd = document.querySelector(sel), sc = bd.querySelector('.tl-scroll'); return { body: bd.scrollHeight - bd.clientHeight, box: sc.scrollHeight - sc.clientHeight }; }, body);
      check(`⑤ picks in the window: click → ${one} outlined · Ctrl → ${two} · equipment "${before}" → "${after1}" · menu 거르기 ${/거르기/.test(menu)} · 롤 분석 ${/롤 분석/.test(menu)} · body overflow ${fit.body} px · the rolls' box scrolls ${fit.box} px`,
        one === 1 && two === 2 && before === after1 && /거르기/.test(menu) && /롤 분석/.test(menu) && fit.body <= 1 && fit.box > 0, { one, two, before, after1, menu: menu.slice(0, 120), fit }); }
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    await p.waitForFunction((sel) => /설비 2대/.test(document.querySelector(`${sel} [data-testid=tl-count]`)?.textContent ?? ''), body, { timeout: 15000 }).catch(() => {});
    check(`④ two equipment picked in the explorer → "${await count()}"`, /설비 2대/.test(await count()));
    // ⑦ on Windows the wheel hint says Ctrl (S7-35 §3 — the key name helper)
    { const w = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
      await w.addInitScript(() => { Object.defineProperty(navigator, 'platform', { get: () => 'Win32' }); Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: 'Windows', brands: [], mobile: false }) }); Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0' }); });
      w.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await w.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await w.waitForTimeout(1200);
      if (await w.locator('[data-testid=start]').count()) { await w.click('[data-testid=start] [data-cmd="dialog.close"]'); await w.waitForTimeout(200); }
      await w.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await w.waitForTimeout(200);
      await w.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
      await w.waitForSelector(`${body} [data-testid=tl-hint]`, { timeout: 30000 });
      const hint = (await w.locator(`${body} [data-testid=tl-hint]`).textContent()) ?? '';
      check(`⑦ on Windows the hint says Ctrl ("${hint}")`, /Ctrl\+휠/.test(hint) && !hint.includes('⌘'), hint);
      await w.context().close(); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 7 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
