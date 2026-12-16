// 걸음 0 영향보기 ② ④ §4 (검토 S8-15b §1): ② 평면 · ④ 차이 폭포 — the fixture `?cardsheet=impact` (the tests' six groups · Twist +3)
// dark 1920 · light 1366: ② points 4 (G1 · G2 ● big up · G3 · G4 ○) · the bands (판단 불가 1 · 셈 전 1) · G1 ringed · a tooltip ·
// ④ the parts add up to the total · and the window (`?shell=v07` on a big copy, BASE2): ① 's cell pressed → ② · ④ follow it.
// Usage: node scripts/impact_check.cjs <base> [base of a window — optional] [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], BASE2 = process.argv[3] && !process.argv[3].startsWith('/') ? process.argv[3] : null, OUT = process.argv[BASE2 ? 4 : 3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  for (const [th, w, h] of [['dark', 1920, 1100], ['light', 1366, 900]]) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme: th })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&cardsheet=impact&theme=${th}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    const pl = p.getByTestId('g6-plane').first();
    const v = await pl.evaluate((e) => ({ pts: Number(e.dataset.points), cannot: Number(e.dataset.cannot), waiting: Number(e.dataset.waiting),
      states: [...e.querySelectorAll('[data-testid=g6-plane-point]')].map((x) => `${x.getAttribute('data-eq')}:${x.getAttribute('data-state')}`).sort(),
      me: [...e.querySelectorAll('[data-testid=g6-plane-point][data-me="1"]')].map((x) => x.getAttribute('data-eq')), tips: e.querySelectorAll('[data-testid=g6-plane-point] title').length,
      xt: e.querySelectorAll('[data-testid=g6-plane-xtick]').length }));
    check(`${th} ${w}: ② points ${v.pts} (${v.states.join(' ')}) · 판단 불가 ${v.cannot} · 셈 전 ${v.waiting} · 고리 ${v.me} · 툴팁 ${v.tips} · 가로 눈금 ${v.xt}`,
      v.pts === 4 && v.cannot === 1 && v.waiting === 1 && v.states.join(' ') === 'G1:big G2:big G3:none G4:none' && v.me.join() === 'G1' && v.tips === 4 && v.xt >= 3, v);  // (G6-3: three across)
    const f = await p.getByTestId('g6-fall-body').first().evaluate((e) => ({ total: Number(e.dataset.total), sum: Number(e.dataset.sum), line: e.querySelector('[data-testid=g6-fall-line]')?.textContent ?? '',
      tot: e.querySelector('[data-testid=g6-fall-total] text')?.textContent ?? '', first: e.querySelector('[data-testid=g6-fall-first]')?.textContent ?? '' }));
    check(`${th}: ④ 합 ${f.sum} = 총 −(${f.total}) · 끝 줄 '${f.tot}' · '${f.first.slice(0, 50)}'`, Math.abs(f.sum + f.total) < 1e-3 && /가름/.test(f.line) && /더 쓴 마진/.test(f.tot) && /20 %/.test(f.first), f);  // (G6-1 · G6-2)
    const over = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    check(`${th} ${w}: 옆 스크롤 없음`, !over, {});
    if (OUT) await shot(p.getByTestId('cardsheet'), { path: `${OUT}/CMP_G6_Impact24_${th}_${w}.png` });
    await p.context().close();
  }
  if (BASE2) { // (the window: ① 's cell → ② · ④ follow)
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1200 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE2}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).click(); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.impact"]').first().click();
    await p.getByTestId('impact-body').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(15000);
    await p.locator('[data-testid=impact-cell][data-ph=sway][data-y=Bow]').first().click(); await p.waitForTimeout(3000);
    const a = await p.getByTestId('g6-plane').first().evaluate((e) => `${e.dataset.ph}×${e.dataset.y}`).catch(() => 'none');
    const nf = await p.getByTestId('g6-fall-not').count();
    check(`window: ① 사행 × Bow → ② ${a} · ④ '요인으로 가르지 않음' ${nf}`, a === 'sway×Bow' && nf === 1, { a, nf });
    await p.context().close();
  }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length === (BASE2 ? 8 : 7) && res.every((r) => r.ok) ? 0 : 1);
})();
