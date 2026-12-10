// U-201 ① (검토 S7-163a §2-①): the labels' progress line over the map — on a data set whose labels are not made (a scratch copy
// with its label file moved aside): the map opened → the line runs (bar · '고른 대상의 롤 a / b · 전체 A / B 롤' · '지금: …' ·
// [멈춤]) → [멈춤] → 'held' + [이어 하기] → [이어 하기] → runs again → the window's own rolls all done (a = b).
// Usage: [EQ=<a filter>] node scripts/calcline_check.cjs <base> [out dir — pictures (dark 1920): running · held]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const OUT = process.argv[3] || null, { shot } = OUT ? require('./shot_guard.cjs') : { shot: null };
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, ...(OUT ? { colorScheme: 'dark' } : {}) })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${process.argv[2]}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.locator('[role=treeitem][aria-level="2"]').nth(0).click(); await p.locator('[role=treeitem][aria-level="2"]').nth(1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(500); // (two equipments — the window's own rolls; one alone: the map is off)
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
    const line = p.getByTestId('eqmap-calc').first();
    await line.waitFor({ timeout: 60000 });
    await p.waitForFunction(() => document.querySelector('[data-testid=eqmap-calc]')?.getAttribute('data-state') === 'running', null, { timeout: 60000 });
    const txt = (await p.getByTestId('eqmap-calc-text').innerText()).replace(/\s+/g, ' '), now = (await p.getByTestId('eqmap-calc-now').innerText().catch(() => '')).trim();
    const own = await line.getAttribute('data-own'), all = await line.getAttribute('data-all');
    check(`① running: "${txt.slice(0, 90)}" · "${now.slice(0, 50)}" · own ${own} · all ${all} · [멈춤] ${await p.getByTestId('eqmap-calc-stop').count()}`,
      /고른 대상의 롤 [\d,]+ \/ [\d,]+ · 전체 [\d,]+ \/ [\d,]+ 롤/.test(txt) && /지금:/.test(now) && (await p.getByTestId('eqmap-calc-stop').count()) === 1 && own !== all, { txt, now, own, all });
    if (OUT) await shot(p, { path: `${OUT}/U201_calcline_running_d1920.png` });
    await p.getByTestId('eqmap-calc-stop').click();
    await p.waitForFunction(() => document.querySelector('[data-testid=eqmap-calc]')?.getAttribute('data-state') === 'held', null, { timeout: 60000 }).catch(() => {});
    const held = await line.getAttribute('data-state');
    check(`② [멈춤] → "${held}" · [이어 하기] ${await p.getByTestId('eqmap-calc-go').count()}`, held === 'held' && (await p.getByTestId('eqmap-calc-go').count()) === 1, { held });
    if (OUT) await shot(p, { path: `${OUT}/U201_calcline_held_d1920.png` });
    await p.getByTestId('eqmap-calc-go').click();
    await p.waitForFunction(() => document.querySelector('[data-testid=eqmap-calc]')?.getAttribute('data-state') === 'running', null, { timeout: 60000 }).catch(() => {});
    check(`③ [이어 하기] → "${await line.getAttribute('data-state')}"`, (await line.getAttribute('data-state')) === 'running', null);
    await p.waitForFunction(() => { const o = document.querySelector('[data-testid=eqmap-calc]')?.getAttribute('data-own') ?? ''; const [a, b] = o.split('/'); return a && a === b; }, null, { timeout: 600000 }).catch(() => {});
    const own2 = await line.getAttribute('data-own').catch(() => '(gone)');
    check(`④ the window's own rolls all done: ${own2}`, !!own2 && own2.split('/')[0] === own2.split('/')[1], { own2 });
  } catch (e) { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }).catch(() => {}); errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length === 5 && res.every((r) => r.ok) ? 0 : 1);
})();
