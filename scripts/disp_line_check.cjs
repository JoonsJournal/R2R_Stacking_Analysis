// 검토 S7-165c 라 · 마: a data set whose equipments have layer values but no computed displacement table — the map says it above
// the grid ('셈한 층 값이 없는 설비 n / N …', the names in its tooltip) instead of empty cells with no word; none: no line.
// 검토 S8-13b §2 (rc9): NOUSE=n — the equipments with no usable bar said apart (scene X27), no button for them.
// Usage: [N=3 OF=149 | N=0 NOUSE=1] node scripts/disp_line_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${process.argv[2]}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
    await p.getByTestId('eqmap-body').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(3000);
    const line = p.getByTestId('disp-missing').first();
    const n = await line.getAttribute('data-n').catch(() => null), of = await line.getAttribute('data-of').catch(() => null);
    const txt = (await line.innerText().catch(() => '')).replace(/\s+/g, ' '), tip = await line.getAttribute('title').catch(() => '');
    const want = process.env.N || '3', wantOf = process.env.OF || '149';
    if (process.env.NOUSE) { // (검토 S8-13b §2: an equipment with no usable bar — said, no [다시 셈])
      const nu = p.getByTestId('disp-nousable').first(), nt = (await nu.innerText().catch(() => '')).replace(/\s+/g, ' ');
      check(`no usable bar: "${nt.slice(0, 80)}" · n ${await nu.getAttribute('data-n').catch(() => null)} · lost ${n} · button ${await p.getByTestId('dispfix-ask').count()}`,
        (await nu.getAttribute('data-n').catch(() => null)) === process.env.NOUSE && /쓸 수 있는 bar 가 없는 설비/.test(nt) && /층 수 모자람 \d+/.test(nt) && n === want && (await p.getByTestId('dispfix-ask').count()) === (want === '0' ? 0 : 1), { nt, n });
    } else
    check(`the line: "${txt.slice(0, 60)}" · n ${n} / ${of} · tip "${(tip || '').slice(0, 30)}"`, n === want && of === wantOf && /셈한 층 값이 없는 설비/.test(txt) && (tip || '').length > 0, { n, of, txt, tip });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length === 2 && res.every((r) => r.ok) ? 0 : 1);
})();
