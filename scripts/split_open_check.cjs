// 검토 S7-57c · FEEDBACK_1201_롤 §4a ① (L4 · L6): a mixed pick opens a one-group window split — two models of two equipments picked
// → the ribbon's FP 연속 차트 (not off) → a window per model, by itself (no refusal · the line '2개로 나눠 엶') · each head says its
// group · ③ 전체 · 반복 · 흐름 on the tool row (S7-57b §1-1) · S7-57d (U-166 — the level table): ④ 3D off for two equipment · the
// quick menu says '(2개로 나눠 엶)' · ⑤ one equipment of two models → two windows · ⑥ five equipment: off · the roll matrix on · no page error. Usage: NODE_PATH=frontend/node_modules node scripts/split_open_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n), box = p.getByPlaceholder('이름으로 거르기');
    await box.fill('EQ001'); await p.waitForTimeout(500); await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click(); await p.waitForTimeout(300);
    await box.fill('EQ002'); await p.waitForTimeout(500); await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).click({ modifiers: [MOD] }); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); const cmd = p.locator('.core-ribbon [data-cmd="open.fprun"]').first();
    const off = await cmd.getAttribute('aria-disabled'); await cmd.click(); await p.waitForTimeout(800);
    const said = ((await p.locator('[data-area=board] .core-say, .core-sayline, [data-testid=say-line]').first().textContent().catch(() => '')) ?? '');
    await p.waitForTimeout(3500);
    const wins = p.locator('section.core-win:has([data-testid=fprun-body])'), n = await wins.count();
    const heads = await wins.evaluateAll((ws) => ws.map((w) => (w.querySelector('.core-win-head')?.textContent ?? '').slice(0, 60)));
    const refusal = await p.locator('section.core-win').filter({ hasText: /하나만|하나의 롤만/ }).count();
    check(`① mixed pick → FP 연속 차트 (line off: ${off ?? 'no'}) → windows ${n} · said "${said.slice(0, 30)}" · refusals ${refusal}`, off !== 'true' && n === 2 && refusal === 0, { off, n, said, refusal });
    check(`② each head its group: ${heads.join(' | ')}`, heads.some((h) => /EQ001/.test(h)) && heads.some((h) => /EQ002/.test(h)), { heads });
    const part = await wins.first().locator('button', { hasText: /^전체|^반복|^흐름/ }).count();
    check(`③ 전체 · 반복 · 흐름 on the tool row (${part})`, part >= 1, { part });
    if (OUT) await shot(p, { path: `${OUT}/S7_57c_split_open_d1920.png` });
    // (S7-57d · U-166 — the level table's one rule: the ribbon and the quick menu say the same)
    const fresh = async () => { const q = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage(); q.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await q.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await q.waitForTimeout(700); if (await q.locator('[data-testid=start]').count()) { await q.click('[data-testid=start] [data-cmd="dialog.close"]'); await q.waitForTimeout(150); } return q; };
    const offOf = async (q, tab, kind) => { await q.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await q.waitForTimeout(200); return (await q.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().getAttribute('aria-disabled')) === 'true'; };
    { // ④ two equipment, a model each: 3D off (a Bar window is never split) · the quick menu's line says '(2개로 나눠 엶)'
      const q = await fresh(), t2 = (l, n) => q.locator(`[role=treeitem][aria-level="${l}"]`).nth(n), bx = q.getByPlaceholder('이름으로 거르기');
      await bx.fill('EQ001'); await q.waitForTimeout(400); await t2(2, 0).locator('.core-fold').click(); await q.waitForTimeout(300); await t2(3, 0).click();
      await bx.fill('EQ002'); await q.waitForTimeout(400); await t2(2, 0).locator('.core-fold').click(); await q.waitForTimeout(300); await t2(3, 0).click({ modifiers: [MOD] }); await q.waitForTimeout(400);
      const off3d = await offOf(q, 'tab.bar', 'bar3d');
      await t2(3, 0).click({ button: 'right' }); await q.waitForTimeout(500);
      const items = await q.getByTestId('quick-menu').locator('[role=menuitem]').allTextContents(); if (process.env.DBG) console.log('MENU', JSON.stringify(items));
      await q.getByTestId('quick-menu').locator('[role=menuitem]', { hasText: /^롤 분석/ }).first().hover(); await q.waitForTimeout(500);
      const sub = await q.locator('[role=menu] [role=menuitem]').allTextContents(); if (process.env.DBG) console.log('SUB', JSON.stringify(sub.filter((x) => /FP 연속/.test(x))));
      const line = sub.find((x) => /FP 연속 차트/.test(x) && /나눠 엶/.test(x)) ?? sub.find((x) => /FP 연속 차트/.test(x)) ?? '';
      // (검토 S7-132: with the representative bars on (U-174) a Bar window opens above a bar too — two equipment = a window each: 3D on)
      check(`④ two equipment: 3D off ${off3d} (U-174: on) · 롤 분석 ▸ "${line.trim().slice(0, 50)}"`, !off3d && /2개로 나눠 엶/.test(line), { off3d, line });
      await q.context().close();
    }
    { // ⑤ one equipment of two models → FP 연속 차트 opens two windows
      const q = await fresh(), bx = q.getByPlaceholder('이름으로 거르기'); await bx.fill('EQ004'); await q.waitForTimeout(400); // (DB 사본: EQ004 has two models)
      await q.locator('[role=treeitem][aria-level="2"]').first().click(); await q.waitForTimeout(300);
      const off = await offOf(q, 'tab.roll', 'fprun'); await q.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await q.waitForTimeout(4000);
      const n2 = await q.locator('section.core-win:has([data-testid=fprun-body])').count();
      check(`⑤ one equipment of two models (EQ004) → FP 연속 차트 off ${off} · windows ${n2}`, !off && n2 === 2, { off, n2 });
      await q.context().close();
    }
    { // ⑥ five equipment → off with its why · the roll matrix on
      const q = await fresh(), rows = q.locator('[role=treeitem][aria-level="2"]');
      await rows.nth(0).click(); for (let i = 1; i < 5; i++) await rows.nth(i).click({ modifiers: [MOD] }); await q.waitForTimeout(400);
      const off = await offOf(q, 'tab.roll', 'fprun'), mOff = (await q.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().getAttribute('aria-disabled')) === 'true';
      check(`⑥ five equipment: FP 연속 차트 off ${off} · 롤 매트릭스 off ${mOff}`, off && !mOff, { off, mOff });
      await q.context().close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 6 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
