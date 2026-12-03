// rc5 #6 ① (S9f 1 · rc8 CompareGrid): 설비 × 모델 비교's order — ① 설비 효과 순 → the rows in rc8's /compare effects' order (those
// drawn) ② 제품 모델끼리 묶기 → another order than 이름순 · each first row runs the first column's model ③ 이름순 back · page errors 0.
// Usage: node scripts/eqgrid_order_check.cjs <base>   (the big data)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const pick = async (word) => { await p.locator('section.core-win[data-kind=eqcompare] [data-cmd="opt.eqcompare.order"]').first().click(); await p.waitForTimeout(400);
    await p.locator('[role=menuitem], [role=menuitemradio], [role=option]').filter({ hasText: word }).first().click(); await p.waitForTimeout(2500); };
  const first = async () => ((await p.locator('section.core-win[data-kind=eqcompare] [data-testid=eqgrid]').first().getAttribute('data-first')) ?? '').split(',').filter(Boolean);
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
    await p.locator('.core-ribbon [data-cmd="open.eqcompare"]').first().click();
    await p.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 120000 }); await p.waitForTimeout(800);
    const byName = await first();
    const eff = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id; const r = await (await fetch(`/api/compare?cut=C&dataset=${ds}`)).json(); return r.effects.map((e) => e.equip); });
    await pick('설비 효과 순');
    const byEff = await first(), want = eff.filter((e) => byEff.length && true).slice(0, 40);
    const okEff = byEff.length === 5 && byEff.every((e, i) => i === 0 || want.indexOf(byEff[i - 1]) < want.indexOf(e));
    check(`① 설비 효과 순 → rows in rc8's effects' order (${byEff.join(' · ')} — effects ${eff.slice(0, 5).join(' · ')} …)`, okEff, { byEff, eff: eff.slice(0, 10) });
    await pick('제품 모델끼리');
    const byModel = await first();
    check(`② 제품 모델끼리 묶기 → another order (${byModel.join(' · ')} ≠ 이름순 ${byName.join(' · ')})`, byModel.length === 5 && byModel.join() !== byName.join(), { byModel, byName });
    await pick('이름');
    const back = await first();
    check(`③ 이름순 back (${back.join(' · ')})`, back.join() === byName.join(), { back, byName });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
