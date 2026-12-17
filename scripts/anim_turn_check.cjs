// U-200 · U-202 (검토 S7-163f §1-3 · §2-3): the animation's '돌려 보기' — from the cause analysis' turn card [▶ 애니메이션 ▸] the
// animation opens on those rolls with the group's value on that camera · turn ('넘어옴' line), its head '돌려 보기 — {cam} {θ}° ·
// 보이기만…', no shadow at first; '돌리기 전 자리 보임' on → one shadow; the FP chart in the same group (the card's [FP ▸]) and the
// animation share the value both ways; [끄기] → the picture as without the turn (the turned camera back on its shadow's place). The scene copy (scripts/gen_scene_files.py): SCX16 =
// FP3 turned 180° · SCX21 = 90°. U-212 (검토 S8-19a): each camera its own buttons (turn-deg-FP3-90) · ⑥ a mixed value (FP1 180° with
// the camera at 90°) shared both ways — the chart's rows each at its angle · the animation's mark 'FP1:r180,FP3:r90'. Usage: [EQ=SCX16 CAM=FP3 DEG=180] node scripts/anim_turn_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'SCX16', CAM = process.env.CAM || 'FP3', DEG = process.env.DEG || '180';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 180000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(2500);
    const go = p.getByTestId('cause-card-turn-anim').first();
    const rolls = ((await go.getAttribute('data-rolls').catch(() => '')) ?? '').split(',').filter(Boolean);
    check(`① the turn card's button: ${rolls.length} rolls`, (await go.count()) === 1 && rolls.length > 0, { rolls });
    await go.click();
    const body = p.getByTestId('anim-body').last(); await body.waitFor({ timeout: 120000 });
    const cv = body.locator('canvas[data-pts]').first(); await cv.waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
    const turn = await body.getAttribute('data-turn'), head = (await p.getByTestId('anim-turn-head').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const carried = (await p.getByTestId('anim-carried').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(`② the window: turn "${turn}" · head "${head}" · "${carried.slice(0, 50)}"`, turn === `${CAM}:r${DEG}` && head.includes(`돌려 보기 — ${CAM} ${DEG}°`) && /보이기만/.test(head) && /넘어옴/.test(carried), { turn, head, carried });
    const cams = await cv.evaluate((c) => c.closest('[data-testid=anim-body]')?.querySelector('[data-cam-names]')?.getAttribute('data-cam-names') ?? '');
    const read = async () => cv.evaluate((c) => ({ pts: JSON.parse(c.dataset.pts || '[]'), ghost: JSON.parse(c.dataset.ghost || '[]'), turn: c.dataset.turn || '' }));
    const on = await read();
    check(`③a no shadow at first (U-202 — an option, off)`, on.ghost.every((q) => q[0] <= -1e5), on);
    await p.getByTestId('anim-turn-ghost').first().check(); await p.waitForTimeout(2000);
    Object.assign(on, await read());
    const gi = on.ghost.findIndex((q) => q[0] > -1e5), far = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]);
    check(`③ '돌리기 전 자리 보임' on: one shadow (camera ${gi}) · the turned point away from it (${gi >= 0 ? Math.round(far(on.pts[gi], on.ghost[gi])) : '—'} px) · canvas "${on.turn}" ${cams}`,
      on.ghost.filter((q) => q[0] > -1e5).length === 1 && gi >= 0 && far(on.pts[gi], on.ghost[gi]) > 1 && on.turn === `${CAM}:r${DEG}`, on);
    if (OUT) { await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await shot(body, { path: `${OUT}/U200_turn_${DEG}_d1920.png` }); }
    // ⑤ the group's one value (U-202 §2-3 나): the FP chart from the card · its 90° → the animation 90° · the animation's FP1 → the chart's FP1 rows
    await W.winOf(p, 'causean'); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1000);
    await p.getByTestId('cause-card-turn-fp').first().click();
    await p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 120000 });
    await W.arrange(p, 'tile'); await p.waitForTimeout(2500); // (the animation and the chart side by side — both drawn)
    const fp = p.getByTestId('fprun-body').last(); await fp.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 120000 });
    await fp.getByTestId(`turn-deg-${CAM}-90`).first().click(); await p.waitForTimeout(2000);
    const a90 = await body.getAttribute('data-turn'), c90 = (await read()).turn;
    check(`⑤ the FP chart's 90° → the animation "${a90}" · canvas "${c90}"`, a90 === `${CAM}:r90` && c90 === `${CAM}:r90`, { a90, c90 });
    await body.getByTestId('turn-deg-FP1-180').first().click(); await p.waitForTimeout(2000); // (U-212: FP1 at its own angle — the camera stays at 90°)
    const fpT = await fp.locator('[data-testid=fprun-chart]').evaluateAll((es) => es.filter((e) => Number(e.getAttribute('data-turned') || 0) > 0).map((e) => `${e.getAttribute('data-key')}:${e.getAttribute('data-turned')}`));
    const want6 = [...new Set(['FP1x:180', 'FP1y:180', `${CAM}x:90`, `${CAM}y:90`])].sort().join(','), tag6 = [['FP1', 180], [CAM, 90]].sort((a, c) => (a[0] < c[0] ? -1 : 1)).map(([c, g]) => `${c}:r${g}`).join(',');
    const a6 = await body.getAttribute('data-turn'), c6 = (await read()).turn;
    check(`⑥ the animation's FP1 180° (${CAM} 90°) → the FP chart's turned rows ${[...new Set(fpT)].join(',')} · the animation "${a6}" · canvas "${c6}"`,
      [...new Set(fpT)].sort().join(',') === want6 && a6 === tag6 && c6 === tag6, { fpT, a6, c6 });
    await body.getByTestId('turn-deg-FP1-0').first().click(); await body.getByTestId(`turn-deg-${CAM}-${DEG}`).first().click(); await p.waitForTimeout(2000);
    Object.assign(on, await read()); // (tiled: the canvas has another size — the turned picture read again here)
    await body.getByTestId('turn-off').first().click(); await p.waitForTimeout(2500);
    const off = await read(), turnOff = await body.getAttribute('data-turn');
    check(`④ [끄기]: no head · no shadow · the camera back on its shadow (${Math.round(far(off.pts[gi], on.ghost[gi]))} px) · the others unmoved`,
      turnOff === '' && (await p.getByTestId('anim-turn-head').count()) === 0 && off.ghost.every((q) => q[0] <= -1e5) && far(off.pts[gi], on.ghost[gi]) <= 1
      && off.pts.every((q, i) => i === gi || far(q, on.pts[i]) <= 1), { off, on });
    if (OUT) { await shot(body, { path: `${OUT}/U200_turn_off_d1920.png` }); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length === 8 && res.every((r) => r.ok) ? 0 : 1);
})();
