// 검토 S7-75 §2 (관리도 '모델마다' 인데 모델마다 롤이 적을 때): the first equipment with 8 rolls or more and two models · 한계 ▸
// 모델마다 ① every model under 8 rolls → the equipment's limits drawn (ucl · lcl) and the head says '모델마다: … 설비 전체 한계로'
// ② '결과' counts the rolls outside as the body ③ back to 자동 → the line is gone · page errors 0.  Usage: node scripts/eqcontrol_each_check.cjs <base>   (the big data)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const pick = async (word) => { await p.locator('section.core-win[data-kind=eqcontrol] [data-cmd="opt.eqcontrol.limits"]').first().click(); await p.waitForTimeout(400);
    await p.locator('[role=menuitem], [role=menuitemradio], [role=option]').filter({ hasText: word }).first().click(); await p.waitForTimeout(2500); };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    let eq = null;
    for (let i = 0; i < Math.min(60, await rows.count()); i++) {
      if (Number(((await rows.nth(i).innerText()) ?? '').match(/롤\s*(\d+)/)?.[1] ?? 0) < 8) continue;
      await rows.nth(i).click(); await p.waitForTimeout(300);
      if (!(await p.locator('section.core-win[data-kind=eqcontrol]').count())) await p.locator('.core-ribbon [data-cmd="open.eqcontrol"]').first().click();
      await p.getByTestId('eqcontrol-pt').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(800);
      if (Number(await p.getByTestId('eqcontrol-body').getAttribute('data-models')) >= 2) { eq = await p.getByTestId('eqcontrol-body').getAttribute('data-eq'); break; }
    }
    if (!eq) throw new Error('no equipment with 8 rolls and two models in the first 60');
    await pick('모델마다');
    const lim = await p.getByTestId('eqcontrol-body').getAttribute('data-limits'), say = await p.getByTestId('eqcontrol-each-few').innerText().catch(() => ''), ucl = await p.getByTestId('eqcontrol-ucl').count();
    check(`① ${eq} · 모델마다 → limits ${lim} · the equipment's ucl drawn (${ucl}) · head "${say.trim()}"`, lim === 'eq-few' && ucl === 1 && /설비 전체 한계로/.test(say), { lim, ucl, say });
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(1200);
    const outB = await p.getByTestId('eqcontrol-body').getAttribute('data-out'), outR = await p.getByTestId('eqcontrol-result').getAttribute('data-out');
    check(`③ '결과' counts the rolls outside as the body does (${outR} = ${outB})`, outR === outB, { outR, outB });
    await pick('자동');
    const gone = await p.getByTestId('eqcontrol-each-few').count(), lim2 = await p.getByTestId('eqcontrol-body').getAttribute('data-limits');
    check(`② back to 자동 → the line gone (${gone}) · limits ${lim2}`, gone === 0 && lim2 === 'eq', { gone, lim2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
