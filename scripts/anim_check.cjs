// 5단계 차례 7 · 애니메이션 걸음 2 (rc4): the 2판 window — rc8's AnimWindow given the window's rolls · options · parity. The
// roll ribbon opens it (a work build: the window — not the old frame's roll screen) · it plays (steps · a canvas) · the
// tool row's 값 종류 reaches rc8's (the window's option) · the group's parity reaches it · rc8's link buttons are not drawn.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/anim_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await lv(4).nth(0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const open = p.locator('.core-ribbon [data-cmd="open.rollanim"]');
    const oldRow = await p.locator('.core-ribbon [data-cmd="baro.roll.anim"]').count();
    check(`the roll ribbon offers 애니메이션 as a window (${await open.count()}) — not the old row (${oldRow})`, (await open.count()) === 1 && oldRow === 0, null);
    const pages = p.context().pages().length;
    await open.click();
    const body = p.getByTestId('anim-body').first(); await body.waitFor({ timeout: 60000 });
    const anim = body.getByTestId('anim'); await anim.waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    const steps = Number(await anim.getAttribute('data-steps'));
    check(`it plays here — ${steps} steps · a canvas · no new browser window (${p.context().pages().length - pages}) · the page stays (${new URL(p.url()).pathname})`,
      steps > 100 && (await body.getByTestId('anim-canvas').count()) === 1 && p.context().pages().length === pages && new URL(p.url()).pathname === '/', null);
    check(`rc8's link buttons not drawn in the window (${await body.locator('[data-testid=link-on], [data-testid=link-pin]').count()})`, (await body.locator('[data-testid=link-on], [data-testid=link-pin]').count()) === 0, null);
    const w = p.locator('.core-win').first();
    const kind0 = await anim.getAttribute('data-kind');
    await w.locator('.core-win-tools [data-cmd="opt.rollanim.value"]').click(); await p.waitForTimeout(300);
    await p.locator('[data-list="opt.rollanim.value"] [data-cmd="opt.rollanim.value.raw"]').click(); await p.waitForTimeout(800);
    check(`값 종류 → 측정값 on the tool row: rc8's value kind ${kind0} → ${await anim.getAttribute('data-kind')} · the window says it (${await body.getAttribute('data-value')})`,
      kind0 === 'actual' && (await anim.getAttribute('data-kind')) === 'raw' && (await body.getAttribute('data-value')) === 'raw', null);
    await w.locator('.core-win-tools [data-cmd="opt.rollanim.parity.odd"]').click(); await p.waitForTimeout(800);
    const odd = await body.getByTestId('anim-parity-odd').getAttribute('class');
    check(`홀 on the tool row (the group's parity) → rc8's 홀수층 is on (${odd})`, /\bon\b/.test(odd ?? ''), odd);
    await body.getByTestId('anim-parity-all').click(); await p.waitForTimeout(600);
    const tool = await w.locator('.core-win-tools [data-cmd="opt.rollanim.parity.all"]').getAttribute('aria-pressed');
    check(`rc8's 전체 pressed → the group's parity (the tool row's 전체: ${tool})`, tool === 'true', tool);
    { // 걸음 3: rc8's keys through the frame's one place — the window's commands (off in another window)
      const pos = async () => Number(await body.getByTestId('anim-pos').getAttribute('data-pos'));
      const state = () => anim.getAttribute('data-state');
      await w.locator('.core-win-head').click(); await p.waitForTimeout(200);
      await p.keyboard.press('Home'); await p.waitForTimeout(300);
      const p0 = await pos();
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300);
      const p2 = await pos();
      await p.keyboard.press('End'); await p.waitForTimeout(300);
      const pe = await pos();
      await p.keyboard.press('Home'); await p.waitForTimeout(300);
      await p.keyboard.press('Space'); await p.waitForTimeout(700); const s1 = await state();
      await p.keyboard.press('Space'); await p.waitForTimeout(300); const s2 = await state();
      check(`keys in the window: Home ${p0} → → → ${p2} · End ${pe} · Space ${s1} · Space ${s2}`, p0 === 0 && p2 === 2 && pe > 1000 && s1 === 'playing' && s2 === 'paused', { p0, p2, pe, s1, s2 });
      // another window in use: the keys are not the animation's
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollheat"]');
      await p.getByTestId('heat-body').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
      await p.locator('.core-win:has([data-testid=heat-body]) .core-win-head').click(); await p.waitForTimeout(200);
      const before = await pos();
      await p.keyboard.press('ArrowRight'); await p.keyboard.press('Space'); await p.waitForTimeout(700);
      check(`another window in use (층 히트맵): → · Space leave the animation as it was (${before} → ${await pos()} · ${await state()})`, (await pos()) === before && (await state()) === 'paused', null);
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
