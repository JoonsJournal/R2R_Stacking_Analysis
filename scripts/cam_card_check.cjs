// U-183 D (검토 S7-94a · NOTE_1204 §10): the camera tab's field card — on an equipment whose camera is opposite (cam_flip): the
// card first, its head '{EQ} · {camera} · X(MD) 방향 반대' + '확인 필요', the four corners with that camera's corner red and
// the others not, the row of the band and when it was so · page errors 0. The x16 scratch (scenes X16 · X17): EQ=SCX16.
// Usage: [EQ=SCX16 CAM=FP3 SHAKE=SCX17] node scripts/cam_card_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'SCX16', CAM = process.env.CAM || 'FP3';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    const card = p.getByTestId('cause-card-flip').first();
    const title = (await p.getByTestId('cause-card-flip-title').first().innerText().catch(() => '')).trim(), chip = await p.getByTestId('cause-card-check').count();
    const corners = await p.getByTestId('cause-card-corner').evaluateAll((es) => es.map((e) => `${e.getAttribute('data-cam')}:${e.getAttribute('data-bad')}`));
    const first = await p.locator('[data-testid=cause-camera] > *').evaluateAll((es) => es.findIndex((e) => e.getAttribute('data-testid') === 'cause-card-flip')), table = await p.locator('[data-testid=cause-camera] > *').evaluateAll((es) => es.findIndex((e) => e.getAttribute('data-testid') === 'cause-cam-table'));
    check(`① the card on ${EQ}: "${title}" · '확인 필요' (${chip}) · above the table (${first} < ${table})`, (await card.count()) === 1 && title === `${EQ} · ${CAM} · X(MD) 방향 반대` && chip === 1 && first >= 0 && first < table, { title, chip, first, table });
    check(`② the corners: ${corners.join(' · ')} — ${CAM} only red`, corners.length === 4 && corners.filter((c) => c.endsWith(':1')).map((c) => c.split(':')[0]).join() === CAM, { corners });
    const period = (await p.getByTestId('cause-card-flip-period').first().innerText().catch(() => '')).trim();
    check(`③ its band row and when: "${period}"`, /반대/.test(period) && (await p.getByTestId('cause-card-flip-band').count()) === 1, { period });
    if (OUT) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
      await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      await card.scrollIntoViewIfNeeded(); await shot(p, { path: `${OUT}/U183D_card_flip_d1920.png` });
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600); // (the explorer back)
    }
    // (the shake card — SHAKE=SCX17: a noisy camera · its σ per axis beside its other three and the whole · its place)
    const SH = process.env.SHAKE || 'SCX17';
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(SH); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(2500);
    const st = (await p.getByTestId('cause-card-shake-title').first().innerText().catch(() => '')).trim();
    const axes = await p.getByTestId('cause-card-shake-axis').count(), barsN = await p.locator('[data-testid=cause-card-shake-axis] svg rect').count();
    const rank = (await p.getByTestId('cause-card-shake-rank').first().innerText().catch(() => '')).trim();
    if (OUT) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
      await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      await p.getByTestId('cause-card-shake').first().scrollIntoViewIfNeeded(); await shot(p, { path: `${OUT}/U183D_card_shake_d1920.png` });
    }
    check(`④ the shake card on ${SH}: "${st}" · axes ${axes} · bars ${barsN} · "${rank}"`, /흔들림 큼/.test(st) && axes === 2 && /위에서 \d+ 번째\([XY] 방향\)/.test(rank), { st, axes, barsN, rank });
    // (검토 S7-96 §2-2: drawn from the rolls the judgement saw loud — SCX17 one roll of three · that roll red in the rolls' row)
    const some = await p.getByTestId('cause-card-shake').first().getAttribute('data-some'), loudN = await p.getByTestId('cause-card-shake-rolls').evaluateAll((es) => es.map((e) => Number(e.getAttribute('data-loud'))));
    check(`④b the loud rolls: ${some} · the rows' red rolls ${loudN.join(' · ')} · '롤 k / n' in the head`, /^\d+\/\d+$/.test(some ?? '') && /롤 \d+ \/ \d+ 에서/.test(st) && loudN.length === 2 && loudN.every((x) => x === Number(some.split('/')[0])), { some, loudN, st });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 5 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
