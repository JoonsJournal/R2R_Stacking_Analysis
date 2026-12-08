// 검토 S7-144a: the pointer (mouse position) through the group's ptr — FP 연속 차트 ↔ 층 히트맵 (이어 붙이기) ↔ 위치 정보 줄.
// ① mouse over the FP chart → the heat map's mark canvas data-pointer = that bar (and layer) · ② mouse over the heat map →
// the FP chart's marks point at that bar · layer and the heat map's position line names it · ③ mouse away → the mark goes · page errors 0.
// Usage: NODE_PATH=frontend/node_modules node scripts/ptr_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, got) => { res.push(!!ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(got).slice(0, 300)}`}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollheat"]');
    const heat = p.getByTestId('heat-body').first(); await heat.getByTestId('lh-panel').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(3000);
    await p.click('.core-ribbon [data-cmd="open.fprun"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(3000); // (the two side by side)
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 120000 }); await heat.locator('canvas[data-pointer]').first().waitFor({ state: 'attached', timeout: 60000 }); await p.waitForTimeout(3000);
    const marks = heat.locator('canvas[data-pointer]').first();
    // ① FP → heat map
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    let got = '';
    for (const f of [0.35, 0.5, 0.65]) {
      await p.mouse.move(cv.x + cv.width * f, cv.y + cv.height * 0.5, { steps: 3 }); await p.waitForTimeout(700);
      got = (await marks.getAttribute('data-pointer')) ?? ''; if (got) break;
    }
    check(`① FP 위 마우스 → 히트맵 표지 data-pointer "${got}"`, /^\d+\|\d+$/.test(got), got);
    if (OUT && got) await shot(p, { path: `${OUT}/S7_144a_ptr_d1920.png` });
    // ② heat map → the FP chart's position line
    const hb = await heat.locator('[data-testid=lh-panel] canvas[data-bar-x]').first().boundingBox();
    const xs = JSON.parse((await heat.locator('[data-testid=lh-panel] canvas[data-bar-x]').first().getAttribute('data-bar-x')) ?? '[]'), pos = Number(got.split('|')[0]);
    const hx = pos >= 0 && pos < xs.length - 1 ? (xs[pos][1] + xs[pos + 1][1]) / 2 : hb.width * 0.5; // (the bar ① pointed at — one the FP chart has)
    await p.mouse.move(2, 1070); await p.waitForTimeout(300);
    await p.mouse.move(hb.x + hx, hb.y + hb.height * 0.5, { steps: 3 }); await p.waitForTimeout(900);
    const lp = await heat.getByTestId('lh-position').first().getAttribute('data-uid').catch(() => null), hp = (await marks.getAttribute('data-pointer')) ?? '';
    const fpm = (await fp.getByTestId('fprun-marks').first().getAttribute('data-pointer')) ?? '';
    check(`② 히트맵 위 마우스 → FP 표지 "${fpm.slice(0, 60)}" · 히트맵 위치 줄 "${lp}" · 히트맵 표지 "${hp}"`, !!lp && fpm.startsWith(`${lp}|`), { fpm, lp, hp });
    // ③ away → gone
    await p.mouse.move(3, 1070); await p.waitForTimeout(900);
    const gone = (await marks.getAttribute('data-pointer')) ?? '';
    check(`③ 마우스를 떼면 표지 지워짐 ("${gone}")`, gone === '', gone);
    // ④ 📌 (검토 S7-148 §2-1): a pinned window keeps its target — another model picked moves the heat map, not the FP chart
    //   (the mouse position it still follows — rc8's 📌 held the target only)
    const head = (sel) => p.locator(`.core-win:has([data-testid=${sel}]) .core-win-head`).first().innerText().then((x) => x.replace(/\s+/g, ' '));
    await p.locator('.core-win:has([data-testid=fprun-body]) .core-win-head').first().click({ button: 'right' }); await p.waitForTimeout(500);
    const pin = p.locator('[data-cmd="win.pin"]').first();
    if (!(await pin.count())) throw new Error('no 📌 in the window head menu');
    await pin.click(); await p.waitForTimeout(800);
    const fp0 = await head('fprun-body');
    const other = p.locator('[role=treeitem][aria-level="2"]').nth(1); // (another equipment)
    if (await other.count()) {
      await other.click(); await p.waitForTimeout(4000);
      const fp1 = await head('fprun-body'), ht1 = await head('heat-body');
      const m = (x) => (x.match(/CM\d+/) ?? [''])[0];
      check(`④ 📌 고정한 FP 는 대상 그대로 (FP "${m(fp1)}" · 히트맵 "${m(ht1)}")`, m(fp1) === m(fp0) && m(ht1) !== m(fp0), { fp0, fp1, ht1 });
    } else check('④ another equipment to pick', false, 'none');
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})();
