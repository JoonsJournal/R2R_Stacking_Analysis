// 5단계 차례 7 · 애니메이션 걸음 2 (rc4): the 2판 window — rc8's AnimWindow given the window's rolls · options · parity. The
// roll ribbon opens it (a work build: the window — not the old frame's roll screen) · it plays (steps · a canvas) · the
// tool row's 값 종류 reaches rc8's (the window's option) · the group's parity reaches it · rc8's link buttons are not drawn.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/anim_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { menuLine } = require('./lib/menuLine.cjs');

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
    await w.locator('.core-win-tools [data-cmd="opt.rollanim.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.rollanim.parity"] [data-cmd="opt.rollanim.parity.odd"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(800);
    const odd = await anim.getAttribute('data-parity');
    check(`홀 on the tool row (the group's parity) → rc8's animation plays odd layers (${odd})`, odd === 'odd', odd);
    await w.locator('.core-win-tools [data-cmd="opt.rollanim.parity"]').first().click(); await p.waitForTimeout(200); await p.locator('[data-list="opt.rollanim.parity"] [data-cmd="opt.rollanim.parity.all"]').click() /* (S7-57b: 홀짝 is one button + its list) */; await p.waitForTimeout(600);
    check(`전체 on the tool row → all layers (${await anim.getAttribute('data-parity')})`, (await anim.getAttribute('data-parity')) === 'all', null);
    { // 걸음 6: rc8's own controls the window has (tool row · options · [?]) are not drawn in it
      const dup = await body.evaluate((e) => ['anim-kind-raw', 'anim-parity-all', 'anim-hint', 'anim-modes', 'anim-diag-on', 'anim-arrows-split', 'anim-unit-layer', 'anim-factor-range', 'anim-n-start', 'anim-trail-sec', 'anim-join'].filter((id) => e.querySelector(`[data-testid=${id}]`)));
      const head = await body.evaluate((e) => [...e.querySelectorAll('b')].some((b) => /^애니메이션 —/.test(b.textContent ?? '')));
      check(`rc8's own controls not drawn in the window (${dup.join(' ') || 'none'}) · its head line (${head})`, dup.length === 0 && !head, { dup, head });
      const keep = await body.evaluate((e) => ['anim-buttons', 'anim-speed-row', 'anim-scrub'].filter((id) => e.querySelector(`[data-testid=${id}]`)));
      check(`G5 ①: the body keeps the playback (${keep.join(' · ')}) — how it draws is the window's options`, keep.length === 3, keep);
    }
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
      // S5-31 §3: Space on a focused button is the button's (the browser presses it) — the window's Space does not run too
      await body.getByTestId('anim-pause').click(); await p.waitForTimeout(300); const s0 = await state();
      await body.getByTestId('anim-fit').focus(); await p.keyboard.press('Space'); await p.waitForTimeout(700);
      const s3 = await state();
      check(`Space on rc8's focused 맞춤 button: the button's only — the animation stays ${s0} (${s3})`, s0 === 'paused' && s3 === 'paused', { s0, s3 });
      // another window in use: the keys are not the animation's
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollheat"]');
      await p.getByTestId('heat-body').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
      await W.arrange(p, 'side'); await p.waitForTimeout(1500); // (rc5 #1: a new window is a tab — the animation's body is taken down; side by side both are drawn)
      await p.locator('.core-win:has([data-testid=heat-body]) .core-win-head').click(); await p.waitForTimeout(200);
      const before = await pos();
      await p.keyboard.press('ArrowRight'); await p.keyboard.press('Space'); await p.waitForTimeout(700);
      check(`another window in use (층 히트맵): → · Space leave the animation as it was (${before} → ${await pos()} · ${await state()})`, (await pos()) === before && (await state()) === 'paused', null);
    }
    { // 걸음 4: the group's current bar both ways · the frame's tooltip · quick menu
      const aw = p.locator('.core-win:has([data-testid=anim-body])');
      const posText = async () => ((await body.getByTestId('anim-pos').textContent()) ?? '').replace(/\s+/g, '');
      const roll = lv(4).nth(0);
      if ((await roll.getAttribute('aria-expanded')) !== 'true') { await roll.locator('.core-fold').click(); await p.waitForTimeout(800); }
      const row = lv(5).nth(9), name = ((await row.locator('.core-tree-name, .core-name').first().textContent().catch(() => null)) ?? (await row.textContent()) ?? '').trim();
      await row.click(); await p.waitForTimeout(1200);
      const label = (name.match(/Bar\s*\d+/) ?? [''])[0].replace(/\s+/g, '');
      const at = await posText();
      check(`a bar picked in the explorer (${label}) → the animation goes there ("${at.slice(0, 30)}") · the roll by name (no '@')`, !!label && at.startsWith(`${label}·`) && !at.includes('@'), { name, at });
      await aw.locator('.core-win-head').click(); await p.waitForTimeout(200);
      await p.keyboard.press('Control+ArrowRight'); await p.waitForTimeout(1500);
      const now = (await posText()).split('·')[0];
      const sel = ((await p.locator('[role=treeitem].cur').first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ''); // (the frame's current one — the row marked cur)
      check(`Ctrl + → in the animation (${now}) → the group's current bar (the explorer's current row: "${sel.slice(0, 20)}")`, !!now && now !== label && sel.startsWith(now), { now, sel });
      const cv = body.getByTestId('anim-canvas'); const bx = await cv.boundingBox();
      let tipT = '';
      const pts = JSON.parse((await cv.getAttribute('data-pts')) ?? '[]'); // (the corners' places, paused — a tooltip within 14 px of one)
      if (pts.length) { await p.mouse.move(bx.x + pts[0][0], bx.y + pts[0][1], { steps: 2 }); await p.waitForTimeout(900); }
      tipT = ((await p.locator('.core-tip').count()) ? (await p.locator('.core-tip').first().textContent({ timeout: 1000 }).catch(() => '')) ?? '' : '').replace(/\s+/g, ' ');
      const own = await body.getByTestId('anim-tip').count();
      check(`the frame's tooltip at a corner ("${tipT.slice(0, 50)}") · no balloon of rc8's (${own})`, /DX/.test(tipT) && own === 0, { tipT, own, pts });
      await p.mouse.click(bx.x + bx.width * 0.5, bx.y + bx.height * 0.5, { button: 'right' }); await p.waitForTimeout(500);
      const qm = p.locator('[data-testid=quick-menu]');
      const rows = await (await menuLine(p, 'anim.play')).count(); // (under a fold when the menu is over twelve — 걸음 2)
      check(`a right click → the frame's quick menu (${await qm.count()}) with the window's 재생 (${rows})`, (await qm.count()) === 1 && rows === 1, null);
      await p.keyboard.press('Escape');
    }
    { // 걸음 5: the group's play head — the FP run chart's play line follows the animation (playing · paused), gone when stopped
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
      const fp = p.getByTestId('fprun-body').first(); await fp.locator('canvas[data-play]').first().waitFor({ state: 'attached', timeout: 90000 }); await p.waitForTimeout(2000);
      const line = () => fp.locator('canvas[data-play]').first().getAttribute('data-play');
      const aw = p.locator('.core-win:has([data-testid=anim-body])');
      await body.getByTestId('anim-stop').click(); await p.waitForTimeout(300);
      await aw.locator('.core-win-head').click(); await p.waitForTimeout(200); // (the keys from the window — not from the ⏹ button that has the focus)
      await p.keyboard.press('Space'); await p.waitForTimeout(1500);
      const l1 = await line();
      if (process.env.DEBUG) console.log('dbg', await anim.getAttribute('data-state'), JSON.stringify(await fp.locator('canvas[data-play]').evaluateAll((l) => l.map((c) => [c.getAttribute('data-testid'), c.dataset.play]))), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
      await p.keyboard.press('Space'); await p.waitForTimeout(600);
      const l2 = await line(), at = (await body.getByTestId('anim-pos').textContent() ?? '').split('·')[0].trim();
      await body.getByTestId('anim-stop').click(); await p.waitForTimeout(800);
      const l3 = await line();
      check(`the FP run chart's play line: playing "${l1}" · paused "${l2}" (the animation at ${at}) · stopped "${l3}"`, !!l1 && !!l2 && !l3, { l1, l2, l3, at });
    }
    { // 걸음 7: the group's span — dragged on the FP run chart, the animation (not playing) plays that span; let go, the whole again
      const fp = p.getByTestId('fprun-body').first();
      const steps = async () => Number(await anim.getAttribute('data-steps'));
      const all = await steps();
      const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
      const at = (f) => ({ x: cv.x + cv.width * f, y: cv.y + cv.height / 2 });
      await p.mouse.move(at(0.3).x, at(0.3).y); await p.mouse.down(); await p.mouse.move(at(0.5).x, at(0.5).y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(1500);
      const part = await steps(), chip = await body.getByTestId('anim-span').count();
      check(`a span dragged on the FP run chart → the animation plays it (${all} → ${part} steps · its span chip ${chip})`, part > 0 && part < all && chip === 1, { all, part, chip });
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
      check(`the span let go (Esc) → the whole again (${await steps()})`, (await steps()) === all, null);
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
