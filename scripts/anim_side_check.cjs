// S7-190b ④ (U-200 '되면'): before · after the turn side by side — from the cause analysis' turn card [▶ 애니메이션 ▸] (the scene
// copy's SCX16 — FP3 turned 180°): off at first (one canvas); '돌리기 전 · 뒤 나란히' on → the head's two words and a second canvas;
// played then paused, both canvases at one play position; the group's 90° → the right head says 90°; [끄기] → one canvas again ·
// page errors 0 · pictures (180° · 90°). Usage: [EQ=SCX16 CAM=FP3] node scripts/anim_side_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'SCX16', CAM = process.env.CAM || 'FP3';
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
    await p.getByTestId('cause-card-turn-anim').first().click();
    const body = p.getByTestId('anim-body').last(); await body.waitFor({ timeout: 120000 });
    await body.locator('canvas[data-pts]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2000);
    const n0 = await body.getByTestId('anim-canvas-before').count();
    check(`① off at first: one canvas (before ${n0})`, n0 === 0, { n0 });
    await body.getByTestId('anim-turn-side').first().check(); await p.waitForTimeout(1500);
    const head = (await body.getByTestId('anim-side-head').innerText().catch(() => '')).replace(/\s+/g, ' ');
    const n1 = await body.getByTestId('anim-canvas-before').count();
    check(`② on: "${head}" · before ${n1}`, n1 === 1 && /돌리기 전/.test(head) && new RegExp(`돌린 뒤 — ${CAM} 180°`).test(head), { head, n1 });
    // ③ one play position: play a while, pause, read both
    await p.keyboard.press('Escape').catch(() => {});
    await body.getByTestId('anim-info').first().click(); // (focus in the window — the keys: → a layer · Space ▶/⏸)
    for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
    await p.keyboard.press(' '); await p.waitForTimeout(1500); await p.keyboard.press(' ');
    await p.waitForTimeout(800);
    const pos = await body.evaluate((e) => [e.querySelector('[data-testid=anim-canvas]')?.getAttribute('data-pos'), e.querySelector('[data-testid=anim-canvas-before]')?.getAttribute('data-pos')]);
    check(`③ one play position: after ${pos[0]} · before ${pos[1]}`, pos[0] != null && pos[0] === pos[1], { pos });
    if (OUT) await shot(body, { path: `${OUT}/S7b_anim_side_180_d1920.png` });
    await body.getByTestId(`turn-deg-${CAM}-90`).first().click(); await p.waitForTimeout(2000); // (U-212: the camera's own buttons)
    const head90 = (await body.getByTestId('anim-side-head').innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(`④ the group's 90° → "${head90}"`, new RegExp(`돌린 뒤 — ${CAM} 90°`).test(head90), { head90 });
    if (OUT) await shot(body, { path: `${OUT}/S7b_anim_side_90_d1920.png` });
    await body.getByTestId('turn-off').first().click(); await p.waitForTimeout(1500);
    const n2 = await body.getByTestId('anim-canvas-before').count(), h2 = await body.getByTestId('anim-side-head').count();
    check(`⑤ [끄기] → one canvas (before ${n2} · head ${h2})`, n2 === 0 && h2 === 0, { n2, h2 });
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length === 5 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
