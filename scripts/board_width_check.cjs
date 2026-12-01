// 5단계 차례 8 걸음 2: the board's splits — dragged, the windows' widths follow (left · right share) · kept on the board (a
// reload) · a double click: half and half · the 2 × 2 layout's second split (top · bottom) · bounds 0.2 … 0.8.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/board_width_check.cjs <base url>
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
    const closeStart = async () => { if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); } };
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000); await closeStart();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="board.add"]'); await p.waitForTimeout(400); await closeStart();
    for (let i = 0; i < 2; i++) { await p.click('.core-rbtn[data-cmd^="open."]'); await p.waitForTimeout(300); }
    const board = p.locator('.core-board').first();
    const share = async () => { const w = await p.locator('.core-board > .core-win').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().width)); return w.length >= 2 ? w[0] / (w[0] + w[1]) : null; };
    const s0 = await share();
    const bx = await board.boundingBox(), sx = await p.getByTestId('board-split-x').boundingBox();
    await p.mouse.move(sx.x + sx.width / 2, sx.y + sx.height / 2); await p.mouse.down();
    await p.mouse.move(bx.x + bx.width * 0.3, sx.y + sx.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(500);
    const s1 = await share();
    check(`a split dragged to 30 %: the left window's share ${s0?.toFixed(2)} → ${s1?.toFixed(2)}`, Math.abs(s0 - 0.5) < 0.02 && Math.abs(s1 - 0.3) < 0.03, { s0, s1 });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500); await closeStart();
    const s2 = await share();
    check(`kept on the board — after a reload ${s2?.toFixed(2)}`, Math.abs(s2 - s1) < 0.01, s2);
    await p.mouse.move(bx.x + bx.width * 0.1, sx.y + sx.height / 2); await p.mouse.down(); // (from where it is now: bounds — 10 % asked, 20 % kept)
    const sxNow = await p.getByTestId('board-split-x').boundingBox();
    await p.mouse.up(); await p.mouse.move(sxNow.x + sxNow.width / 2, sxNow.y + sxNow.height / 2); await p.mouse.down();
    await p.mouse.move(bx.x + bx.width * 0.05, sxNow.y + sxNow.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(500);
    const s3 = await share();
    check(`dragged to 5 %: held at the bound (${s3?.toFixed(2)})`, Math.abs(s3 - 0.2) < 0.03, s3);
    await p.getByTestId('board-split-x').dblclick(); await p.waitForTimeout(500);
    const s4 = await share();
    check(`a double click: half and half (${s4?.toFixed(2)})`, Math.abs(s4 - 0.5) < 0.02, s4);
    // the 2 × 2 layout: the second split (top · bottom)
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.waitForTimeout(600);
    const top = async () => { const h = await p.locator('.core-board > .core-win').evaluateAll((l) => l.map((e) => [e.getBoundingClientRect().top, e.getBoundingClientRect().height])); const t0 = Math.min(...h.map((x) => x[0])); const a = h.find((x) => x[0] === t0)?.[1] ?? 0, bot = h.find((x) => x[0] > t0)?.[1] ?? 0; return a + bot ? a / (a + bot) : null; };
    const sy = await p.getByTestId('board-split-y').boundingBox(); const bb = await board.boundingBox();
    await p.mouse.move(sy.x + sy.width / 2, sy.y + sy.height / 2); await p.mouse.down();
    await p.mouse.move(sy.x + sy.width / 2, bb.y + bb.height * 0.7, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(500);
    const t1 = await top();
    check(`2 × 2: the top · bottom split dragged to 70 % — the top row's share ${t1?.toFixed(2)}`, t1 != null && Math.abs(t1 - 0.7) < 0.04, t1);
    { // 걸음 4: not below a window's smallest body — two animations (min 420 × 320) side by side: a drag to 5 % stops where the left one still fits
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="board.add"]'); await p.waitForTimeout(400); await closeStart();
      const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
      if ((await lv(2).nth(0).getAttribute('aria-expanded')) !== 'true') { await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); }
      if ((await lv(3).nth(0).getAttribute('aria-expanded')) !== 'true') { await lv(3).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); }
      await lv(4).nth(0).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
      for (let i = 0; i < 2; i++) { await p.click('.core-ribbon [data-cmd="open.rollanim"]'); await p.waitForTimeout(400); }
      await p.locator('[data-testid=anim-canvas]').nth(1).waitFor({ timeout: 90000 }); await p.waitForTimeout(800);
      const bb = await p.locator('.core-board').first().boundingBox(), s5 = await p.getByTestId('board-split-x').boundingBox();
      await p.mouse.move(s5.x + s5.width / 2, s5.y + s5.height / 2); await p.mouse.down();
      await p.mouse.move(bb.x + bb.width * 0.05, s5.y + s5.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(600);
      const s6 = await share(), want = (420 + 12) / bb.width;
      check(`two animations (min 420 px): a drag to 5 % stops at ${s6?.toFixed(2)} — the left one's smallest (${want.toFixed(2)}), above 0.2`, s6 != null && s6 > 0.25 && Math.abs(s6 - want) < 0.03, { s6, want });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
