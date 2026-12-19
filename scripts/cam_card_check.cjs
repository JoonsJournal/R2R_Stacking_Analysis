// U-183 D (검토 S7-94a · NOTE_1204 §10) → U-196 · rc7 ② (검토 S7-160 §4-1): the camera tab's field card on the scene copy
// (scripts/gen_scene_files.py — scenes X16 · X17 · X20 · X21 · X22 as equipments SCX16 …): a camera turned 180° (SCX16) and 90°
// (SCX21) — the turn card first, its head '{EQ} · {camera} · {turn}° 돌아가 설치' + '확인 필요', the axes' map, its band (every
// roll turned) and when; a mirror (SCX20) — no turn card, the line '회전 설치로는 나올 수 없음'; X alone readable (SCX22) — no
// turn card, the line '가를 수 없음'; the shake card (SCX17) · page errors 0.
// Usage: [EQ=SCX16 CAM=FP3 SHAKE=SCX17] node scripts/cam_card_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { plateOff } = require('./lib/plateOff.cjs');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'SCX16', CAM = process.env.CAM || 'FP3';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage(); await plateOff(p); // (the old form's ids)
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const camTab = async (eq) => { // (the cause analysis of one equipment · its camera tab)
      await W.closeAll(p);
      await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
      await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
      await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
      await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 180000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(2500);
    };
    const txt = async (t) => (await p.getByTestId(t).first().innerText({ timeout: 3000 }).catch(() => '')).replace(/\s+/g, ' ').trim();
    const order = () => p.locator('[data-testid=cause-camera] > *').evaluateAll((es) => es.map((e) => e.getAttribute('data-testid')));
    // (① ~ ③ the 180° turn · ⑤ the 90° turn — the card's head · map · band · when)
    for (const [eq, turn, map, tag] of [[EQ, 180, 'X ← −X · Y ← −Y', '①'], [process.env.EQ90 || 'SCX21', 90, 'X ← Y · Y ← −X', '⑤']]) {
      await camTab(eq);
      const card = p.getByTestId('cause-card-turn').first(), kids = await order();
      const title = await txt('cause-card-turn-title'), chip = await p.locator('[data-testid=cause-card-turn] [data-testid=cause-card-check]').count();
      const first = kids.indexOf('cause-card-turn'), table = Math.max(kids.indexOf('cause-cam-table'), kids.indexOf('cause-cam-more')); // (rc10 #36: the table behind '자세히')
      check(`${tag} the turn card on ${eq}: "${title}" · '확인 필요' (${chip}) · above the table (${first} < ${table})`, (await card.count()) === 1 && title === `${eq} · ${CAM} · ${turn}° 돌아가 설치` && chip === 1 && first >= 0 && first < table && (await card.getAttribute('data-cam')) === CAM, { title, chip, first, table });
      const m = await txt('cause-card-turn-map'), cells = await p.getByTestId('cause-card-turn-cell').evaluateAll((es) => es.map((e) => e.getAttribute('data-state')));
      check(`${tag}b its map "${m}" · band ${cells.join(' ')}`, m.includes(map) && cells.length === 3 && cells.every((c) => c && c !== 'ok'), { m, cells });
      const when = await txt('cause-card-turn-when');
      check(`${tag}c when: "${when}"`, /롤 3 개/.test(when), { when });
      if (OUT && turn === 180) {
        await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
        await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
        await card.scrollIntoViewIfNeeded(); await shot(p, { path: `${OUT}/U183D_card_turn_d1920.png` });
        await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600); // (the explorer back)
      }
    }
    // (⑥ a mirror — no turn card, said as no turn · ⑦ X alone readable — no turn card, '가를 수 없음')
    for (const [eq, word, tag] of [[process.env.EQMIRROR || 'SCX20', '회전 설치로는 나올 수 없음', '⑥'], [process.env.EQUNSURE || 'SCX22', '가를 수 없음', '⑦']]) {
      await camTab(eq);
      const lines = await txt('cause-cam-turn-lines'), n = await p.getByTestId('cause-card-turn').count();
      check(`${tag} ${eq}: no turn card (${n}) · "${lines.slice(0, 80)}"`, n === 0 && lines.includes(CAM) && lines.includes(word), { n, lines });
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
  process.exit(res.length === 10 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
