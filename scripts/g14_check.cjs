// 판 14 — 요인 폭포 한 장 (검토 S8-10 §3 · rc9): the switch barcause on (this PC) → the 요인 폭포 window on a bar whose grade
// changes ① the head's four (grade · branch · main factor · decisive point) ② a waterfall row's check = ② 만약's chip (one value) ·
// the grade boxes · ○ → ● ③ ① 결정 카메라: the decisive corner = the head's decisive point · the rates smallest first (eight) ④ ③ Datum:
// three dots · one line ⑤ [자세히 ▸] → the panel's own form · [◂ 한 장으로] back ⑥ 1366: the three panels fold (two rows) · no side
// scroll · switch off → the panel as before. Pictures (OUT): CMP_G14 dark 1920 · light 1366.
// Usage: node scripts/g14_check.cjs <base> [out]   (the big copy)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
async function open(b, w, h, scheme, on = true) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme });
  await ctx.addInitScript((v) => { if (v) localStorage.setItem('anda.baro.cardPlate.barcause', '1'); else localStorage.removeItem('anda.baro.cardPlate.barcause'); }, on);
  const p = await ctx.newPage(); p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  for (let i = 0; i < 2 && (await p.evaluate(() => document.documentElement.dataset.theme)) !== scheme; i++) { await p.click('[data-cmd="theme"]').catch(() => {}); await p.waitForTimeout(400); }
  if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
  await W.closeAll(p);
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
  await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(600); await row(5, 5).click(); await p.waitForTimeout(400); // (Bar6 of the big copy's first roll — its grade changes)
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barcause"]').first().click();
  await p.getByTestId(on ? 'g14' : 'cause-waterfall').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2000);
  return p;
}
const shot = async (target, name) => { if (!OUT) return; const p = target.page(), vs = p.viewportSize(); await p.setViewportSize({ width: vs.width, height: 2000 }); await p.waitForTimeout(1200); // (the whole plate — not cut by the window's height)
  const { shot: s } = require('./shot_guard.cjs'); await s(target, { path: `${OUT}/${name}.png` }); await p.setViewportSize(vs); await p.waitForTimeout(800); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const p = await open(b, 1920, 1200, 'dark'), g = p.getByTestId('g14').first();
    const head = await g.evaluate((el) => ['g14-grade', 'g14-branch', 'g14-main', 'g14-point'].map((k) => (el.querySelector(`[data-testid=${k}]`)?.textContent ?? '').replace(/\s+/g, ' ').trim()));
    check(`① 머리 넷: ${head.join(' | ')}`, head.every((x) => x.length > 0) && /→|[A-E]/.test(head[0]), head);
    const wc = g.locator('[data-testid=g14-wf] [data-testid=wf-check]').first(); await wc.click(); await p.waitForTimeout(4000);
    const wi = { chips: await g.getByTestId('g14-wi-chip').count(), on: await wc.getAttribute('data-on'), from: await g.getByTestId('g14-wi-from').count(), to: await g.getByTestId('g14-wi-to').count(), scale: await g.getByTestId('g14-wi-scale').count() };
    check(`② 폭포 줄 체크 → 만약의 칩 ${wi.chips} · 등급 상자 ${wi.from + wi.to} · 눈금 ${wi.scale}`, wi.on === '1' && wi.chips === 1 && wi.from === 1 && wi.to === 1 && wi.scale === 1, wi);
    await shot(g, 'CMP_G14_BarCause_dark_1920');
    const cam = await g.evaluate((el) => ({ dec: el.querySelector('[data-testid=g14-cam-corner][data-dec="1"]')?.getAttribute('data-ch') ?? null, n: Number(el.querySelector('[data-testid=g14-cam-rates]')?.getAttribute('data-n') ?? 0),
      head: (el.querySelector('[data-testid=g14-point]')?.textContent ?? '').trim() }));
    check(`③ 결정 카메라 ${cam.dec} = 머리 '${cam.head.slice(0, 12)}' · 마진율 ${cam.n} 개`, !!cam.dec && cam.head.startsWith(cam.dec) && cam.n >= 4, cam);
    const dt = { dots: await g.getByTestId('g14-base-dot').count(), line: (await g.getByTestId('g14-datum-line').first().innerText().catch(() => '')).trim() };
    check(`④ Datum 점 ${dt.dots} · '${dt.line}'`, dt.dots === 3 && dt.line.length > 0, dt);
    await g.getByTestId('g14-more').click(); await p.waitForTimeout(1200);
    const old = { wf: await p.getByTestId('cause-waterfall').count(), back: await p.getByTestId('g14-back').count() };
    await p.getByTestId('g14-back').first().click().catch(() => {}); await p.waitForTimeout(1200);
    check(`⑤ [자세히 ▸] → 지금 꼴(폭포 ${old.wf}) · [◂ 한 장으로] → 판 14 ${await p.getByTestId('g14').count()}`, old.wf >= 1 && old.back === 1 && (await p.getByTestId('g14').count()) === 1, old);
    await p.context().close();
    const q = await open(b, 1366, 900, 'light'), qg = q.getByTestId('g14').first();
    const geo = await qg.evaluate((el) => { const ps = [...el.querySelectorAll('[data-testid=g14-cam], [data-testid=g14-whatif], [data-testid=g14-datum]')].map((x) => Math.round(x.getBoundingClientRect().top)); const body = el.closest('.core-win-body') ?? el.parentElement;
      return { rows: new Set(ps).size, scroll: body ? body.scrollWidth > body.clientWidth + 1 : false }; });
    check(`⑥ 1366 — 아래 세 패널 ${geo.rows} 줄 · 옆 스크롤 ${geo.scroll}`, geo.rows === 2 && !geo.scroll, geo);
    await shot(qg, 'CMP_G14_BarCause_light_1366');
    await q.context().close();
    const o = await open(b, 1920, 1200, 'dark', false);
    check(`⑦ 스위치 꺼짐 → 지금 꼴(판 14 ${await o.getByTestId('g14').count()} · 폭포 ${await o.getByTestId('cause-waterfall').count()})`, (await o.getByTestId('g14').count()) === 0 && (await o.getByTestId('cause-waterfall').count()) >= 1, {});
    await o.context().close();
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 7 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
