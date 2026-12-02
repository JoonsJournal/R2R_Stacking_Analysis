// F2 ⑤ (rc1 field · review S5-17): rolls of two equipment × model groups picked → the quick menu's FP 연속 차트 '(2개로 나눠 엶)' (S7-64)
// → two FP run charts arranged side by side (rc5 #1 — before: a new 작업판), each bound to its own model's rolls (①: it
// resolves against its own set) · a bar clicked in one window moves only that window's set (②: the explorer's pick stays
// the two rolls) · after a reload the two windows are there, still side by side.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/side_by_side_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const za0Short = (z) => (z ? z.split('-').map((x) => Number(x).toFixed(1)).join('-') : 'whole');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    // (two equipments — each its own equipment × model group)
    const e1 = lv(2).nth(0), e2 = lv(2).nth(1);
    await e1.locator('.core-fold').click(); await p.waitForTimeout(400);
    await e1.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]').locator('.core-fold').click(); await p.waitForTimeout(500);
    const r1 = e1.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'); await r1.click(); await p.waitForTimeout(200);
    await r1.click({ button: 'right' }); await p.waitForTimeout(400); // (one group: no such row — an offer only when it can run)
    const none = await p.locator('[data-testid=quick-menu] [data-cmd^="side."]').count();
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check(`one roll picked: no "나란히 열기" row in the quick menu (${none})`, none === 0, none);
    await e2.locator('.core-fold').click(); await p.waitForTimeout(400);
    await e2.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]').locator('.core-fold').click(); await p.waitForTimeout(500);
    const r2 = e2.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'); await r2.click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    const picked = async () => p.locator('[role=treeitem][aria-selected=true]').evaluateAll((l) => l.map((e) => (e.textContent ?? '').trim().slice(0, 14)));
    const before = await picked();
    await r2.click({ button: 'right' }); await p.waitForTimeout(400);
    // (S7-64 · fb64b7ac: the menu's open line splits a mixed pick itself — '(2개로 나눠 엶)'; side.<kind> is in the search only)
    let row = p.locator('[data-testid=quick-menu] [data-cmd="open.fprun"]');
    if (!(await row.isVisible().catch(() => false))) { const subs = p.locator('[data-testid=quick-menu] [data-sub]'); for (let k = 0; k < await subs.count() && !(await p.locator('[data-cmd="open.fprun"]:visible').count()); k++) { await subs.nth(k).hover(); await p.waitForTimeout(250); } row = p.locator('[data-cmd="open.fprun"]:visible').first(); }
    const label = ((await row.textContent().catch(() => '')) ?? '').trim();
    check(`two models' rolls picked (${before.join(' · ')}) → the quick menu's FP 연속 차트 says "${label}"`, before.length === 2 && /2개로 나눠 엶/.test(label) && (await row.getAttribute('aria-disabled')) !== 'true', label);
    await row.click(); await p.waitForTimeout(800);
    const bodies = p.getByTestId('fprun-body');
    await bodies.nth(1).waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(8000);
    const heads = await p.locator('.core-win').evaluateAll((l) => l.map((w) => (w.querySelector('.core-win-sum, .core-win-summary, [data-sum]')?.textContent ?? w.textContent ?? '').replace(/\s+/g, ' ').slice(0, 60)));
    const side = await p.locator('main.core-main').getAttribute('data-arr');
    check(`two FP run charts side by side (${side}) (${await bodies.count()}) — each its own model (${heads.join(' | ')})`,
      side === 'side' && (await bodies.count()) === 2 && heads.length === 2 && heads[0] !== heads[1], heads);
    // ②: a bar clicked in the first window — its own set moves; the explorer's pick (the two rolls) stays
    const cv = bodies.nth(0).locator('canvas'); let box = null;
    for (let i = 0; i < await cv.count(); i++) { const bx = await cv.nth(i).boundingBox(); if (bx && bx.height > 100) { box = bx; break; } }
    if (box) { await p.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5); await p.waitForTimeout(1200); }
    const after = await picked();
    check(`a bar clicked in one window: the explorer's pick stays (${after.join(' · ')})`, !!box && after.length === 2 && after.join() === before.join(), { before, after });
    // ④: the heads say which of how many · the first window zoomed (⌘+wheel) → the second at the same share of its own bars
    const sides = await p.locator('.core-win').evaluateAll((l) => l.map((w) => (/견줌 (\d) \/ (\d)/.exec(w.textContent ?? '') ?? []).slice(1).join('/')));
    check(`the heads say which of how many (${sides.join(' · ')})`, sides.join() === '1/2,2/2', sides);
    const zo = (i) => bodies.nth(i).evaluate((e) => [...e.querySelectorAll('[data-zoom]')].map((x) => x.getAttribute('data-zoom')).filter(Boolean)[0] ?? '');
    const z0 = await zo(1);
    if (box) { await p.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5); await p.keyboard.down('Meta'); await p.mouse.wheel(0, -500); await p.keyboard.up('Meta'); await p.waitForTimeout(3500); }
    const za = await zo(0), zb = await zo(1);
    check(`one window zoomed (${za}) → the other follows by share (${z0 || 'whole'} → ${zb})`, !!za && !!zb && zb !== z0, { za, zb, z0 });
    // S5-20 §2 ②: compared windows fit without the 1 % ends — a spike is a mark at the row's edge, not the row's range
    const edges = await bodies.evaluateAll((l) => l.map((e) => [...e.querySelectorAll('canvas')].reduce((t, c) => t + Number(c.getAttribute('data-edge') || 0), 0)));
    check(`side by side: a value beyond the fit is marked at the edge (${edges.join(' · ')})`, edges.some((x) => x > 0), edges);
    { // S5-21a ③: one window in 실제 시각 — its zoom is not matched (each window its own times) and its notes say so
      const w0 = p.locator('.core-win').nth(0);
      await w0.locator('.core-win-tools [data-cmd="opt.fprun.xmode"]').click(); await p.locator('[data-list="opt.fprun.xmode"] [data-cmd="opt.fprun.xmode.time"]').click(); await p.waitForTimeout(3000);
      const zb0 = await zo(1);
      if (box) { await p.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5); await p.keyboard.down('Meta'); await p.mouse.wheel(0, -400); await p.keyboard.up('Meta'); await p.waitForTimeout(3500); }
      const za1 = await zo(0), zb1 = await zo(1), note = /실제 시각 — 확대를 맞추지 않음/.test((await w0.textContent()) ?? '');
      check(`실제 시각: one window zoomed (${za0Short(za1)}) → the other stays (${za0Short(zb0)} → ${za0Short(zb1)}) · the note (${note})`, za1 !== za && zb1 === zb0 && note, { za, za1, zb0, zb1, note });
      await w0.locator('.core-win-tools [data-cmd="opt.fprun.xmode"]').click(); await p.locator('[data-list="opt.fprun.xmode"] [data-cmd="opt.fprun.xmode.join"]').click(); await p.waitForTimeout(1500);
    }
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(6000);
    check(`after a reload: the two windows are there (${await p.getByTestId('fprun-body').count()} · ${await p.locator('main.core-main').getAttribute('data-arr')})`,
      (await p.getByTestId('fprun-body').count()) === 2 && (await p.locator('main.core-main').getAttribute('data-arr')) === 'side', null);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
