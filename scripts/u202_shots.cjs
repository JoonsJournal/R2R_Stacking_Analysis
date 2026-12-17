// U-202 pictures (검토 S7-169 ③ · 171 §2): the FP continuous chart and the animation on the group's one turn value — ① the
// two side by side, FP1 · FP3 at 90° (both say it) ② the animation in a separate window, the same value. Dark 1920. The scene
// copy's SCX16 (its turn card opens both). Each step also checks what the picture should show (the turn attributes).
// Usage: [EQ=SCX16] node scripts/u202_shots.cjs <base> <out dir>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'SCX16';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    await p.getByTestId('cause-card-turn-fp').first().click();
    await p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    await W.winOf(p, 'causean'); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(800);
    await p.getByTestId('cause-card-turn-anim').first().click(); await p.getByTestId('anim-body').last().waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    // (the cause window closed — the two side by side)
    const cid = (await W.wins(p)).find((x) => x.kind === 'causean')?.id;
    if (cid) { await p.locator(`[data-tab-win="${cid}"]`).first().click({ button: 'middle' }).catch(() => {}); await p.waitForTimeout(500); }
    await W.arrange(p, 'side'); await p.waitForTimeout(2000);
    const fp = p.getByTestId('fprun-body').last();
    await fp.getByTestId('turn-deg-FP1-90').first().click(); await p.waitForTimeout(600); // (U-212: each camera its own buttons)
    await fp.getByTestId('turn-deg-FP3-90').first().click(); await p.waitForTimeout(2500);
    const a1 = await p.getByTestId('anim-body').last().getAttribute('data-turn'), h1 = await p.getByTestId('turn-head').first().getAttribute('data-cams');
    const stale = await p.getByTestId('anim-carried').count(); // (the carried '… 돌려 보기 FP3 180°' line goes once the turn is changed)
    check(`① 나란히: FP 머리 ${h1} · 애니메이션 "${a1}" · 넘어옴 줄 ${stale}`, h1 === 'FP1,FP3' && /FP1/.test(a1 ?? '') && /FP3/.test(a1 ?? '') && /90/.test(a1 ?? '') && stale === 0, { h1, a1, stale });
    await p.mouse.move(960, 8); await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400);
    await shot(p, { path: `${OUT}/U202_fp_anim_FP1_FP3_90_d1920.png` });
    // ② the animation's tab let go outside the page → a separate window, the same value
    const aid = (await W.wins(p)).find((x) => x.kind === 'rollanim')?.id;
    await W.arrange(p, 'none'); await p.waitForTimeout(800);
    const bb = await p.locator(`[data-tab-win="${aid}"]`).first().boundingBox().catch(() => null);
    let pop = null;
    if (bb) [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null), (async () => {
      await p.mouse.move(bb.x + 30, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + 60, bb.y + 40, { steps: 4 }); await p.mouse.move(-80, 300, { steps: 6 }); await p.waitForTimeout(200); await p.mouse.up(); })()]);
    if (pop) {
      await pop.setViewportSize({ width: 1920, height: 1065 }).catch(() => {});
      await pop.getByTestId('anim-body').first().waitFor({ timeout: 120000 }); await pop.waitForTimeout(3000);
      const a2 = await pop.getByTestId('anim-body').first().getAttribute('data-turn');
      check(`② 별도 창 애니메이션 "${a2}"`, a2 === a1, { a1, a2 });
      await shot(pop, { path: `${OUT}/U202_anim_sepwin_FP1_FP3_90_d1920.png` });
    } else check('② 별도 창이 열림', false, { bb });
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  if (errors.length) console.log('errors:', errors);
  console.log(`${res.filter((r) => r.ok).length} / ${res.length} ok`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
