// 7단계 차례 0 걸음 2-3 · 2-4 (S7_차례0_걸음2_걸음0 §2 · review S7-2 §2 ① · S7-3 §1): the way down from a roll to the Bar
// windows and back — the roll's quick menu 넘기기 ▸ 'Bar 분석 — 이 롤의 bar n 개로' (n = the roll's bars as the explorer counts
// them) → the pick becomes those bars (seen in the explorer: the roll opened, its bars picked) · the 3D opens on the first ·
// PageDown the next · back up from the ribbon (Bar 분석 › 넘기기 › 롤 분석으로) → the pick is that roll again · two rolls: the line
// is off with its words · a Bar window that meets a roll says what it takes and offers [이 롤의 bar 들로] (pressed: it draws,
// no other window) · two rolls: the words, no button · the start card of the 3D is off while a roll is picked.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/go_bars_check.cjs <base url>
const { chromium } = require('playwright');
const Win = require('./lib/win.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    const rollName = ((await row(4, 0).innerText()) ?? '').split('\n')[0];
    // (the roll's row says its bars without the NG ones — 'bar 42' beside 'NG 3'; under it there is a row for every bar: 45)
    const label = ((await row(4, 0).innerText()) ?? '').replace(/\s+/g, ' ');
    const picked = () => p.locator('[role=treeitem][aria-selected=true]').evaluateAll((l) => l.map((e) => `${e.getAttribute('aria-level')}:${(e.innerText || '').split('\n')[0]}`));
    const head3d = async () => ((await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').first().textContent().catch(() => '')) ?? '');
    const drawn = () => p.waitForFunction(() => Number(document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-layers') ?? 0) > 0, null, { timeout: 60000 });
    const wins = async () => (await Win.wins(p)).length; // (rc5 #1: every window — a hidden tab has no .core-win)

    // ── down, from the roll's quick menu ──
    await row(4, 0).click(); await p.waitForTimeout(400);
    await row(4, 0).click({ button: 'right' }); await p.waitForTimeout(400);
    const top = await p.locator('[data-testid=quick-menu] [data-cmd]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
    await p.locator('[data-testid=quick-menu] [data-cmd="pass"]').hover(); await p.waitForTimeout(500);
    const line = p.locator('[data-testid=quick-menu] [data-cmd="baro.go.bar"]');
    const text = ((await line.first().textContent().catch(() => '')) ?? '').trim();
    const nBars = Number((/bar (\d+) 개로/.exec(text) ?? [])[1]);
    // (review S7-4 ①: the roll's row counts its bars without the NG ones; the line picks every row and says the NG ones — the two add up)
    const ng = Number((/\(NG (\d+)\)/.exec(text) ?? [0, 0])[1]), rowBars = Number((/bar (\d+)/.exec(label) ?? [])[1]);
    check(`the roll's menu: 넘기기 ▸ — "${text}" (the roll's row: "${label}" — ${nBars} − NG ${ng} = ${rowBars}) · no Bar window's open line listed off`,
      top.includes('pass') && /^Bar 분석 — 이 롤의 bar \d+ 개로(\(NG \d+\))?$/.test(text) && nBars > 0 && nBars - ng === rowBars && !top.some((x) => /^open\.bar/.test(x)), { top, text, label });
    await line.first().click(); await drawn(); await p.waitForTimeout(800);
    const pk = await picked(), h1 = await head3d();
    check(`pressed: the pick is the roll's bars (the explorer: the roll opened — ${pk.length} bar rows picked in view, none else) · the 3D on the first of as many as the line said ("${h1.replace(/\s+/g, ' ').slice(0, 50)}")`,
      pk.length > 0 && pk.every((x) => x.startsWith('5:')) && new RegExp(`1\\s*/\\s*${nBars}`).test(h1) && (await wins()) === 1, { pk: pk.slice(0, 3), h1 });
    await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').click(); const u1 = await p.getByTestId('bar3d-body').first().getAttribute('data-uid');
    await p.keyboard.press('PageDown');
    await p.waitForFunction((u) => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-uid') !== u, u1, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(500);
    check(`PageDown: the next bar ("${(await head3d()).replace(/\s+/g, ' ').slice(-12)}")`, new RegExp(`2\\s*/\\s*${nBars}`).test(await head3d()), await head3d());

    // ── back up, from the ribbon ──
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="baro.go.roll"]').first().click(); await p.waitForTimeout(1500);
    const up = await picked();
    check(`back up (Bar 분석 › 넘기기 › 롤 분석으로): the pick is the roll it began with (${up.join(' · ')}) · a roll window opened beside (FP 연속 차트)`,
      up.length === 1 && up[0] === `4:${rollName}` && (await p.getByTestId('fprun-body').count()) === 1, up);

    // ── a Bar window that meets a roll: its words and the button ──
    // (검토 S7-103 §2 · levels.ts barRow: with 대표 켬 (U-174) a Bar window on a roll draws the roll's representative bar — no words,
    //  no button; the start card · the search line are on. 넘기기 keeps its own rule — one roll, else off.)
    const REP_ON = await p.evaluate(async () => { try { const ds = await (await fetch('/api/datasets')).json(); return (await fetch('/api/eqview/base/rep?dataset=' + ds[0].id)).ok; } catch { return false; } });
    await Win.winOf(p, 'bar3d'); // (rc5 #1: the 3D is a tab behind the roll window just opened — its tab pressed)
    const w3 = p.locator('.core-win:has([data-testid=bar3d-body]), .core-win:has-text("3D 보기")').first();
    const said = ((await w3.innerText()) ?? '').replace(/\s+/g, ' ');
    const btn = w3.locator('button', { hasText: '이 롤의 bar 들로' });
    if (REP_ON) check(`대표 켬: the 3D window on the roll draws the roll's representative bar — no "bar 를 고르세요" · no button`, /롤의 대표 bar/.test(said) && !/bar 를 고르세요/.test(said) && (await btn.count()) === 0, said.slice(0, 120));
    else {
    check(`the 3D window on the roll says "bar 를 고르세요" and offers [이 롤의 bar 들로]`, /bar 를 고르세요/.test(said) && (await btn.count()) === 1, said.slice(0, 120));
    const before = await wins();
    await btn.first().click(); await drawn(); await p.waitForTimeout(600);
    check(`the button pressed: the 3D draws the first bar again · no other window opened (${before} → ${await wins()})`, new RegExp(`1\\s*/\\s*${nBars}`).test(await head3d()) && (await wins()) === before, await head3d()); }

    // ── two rolls: off with its words, the window without the button ──
    if ((await row(4, 0).getAttribute('aria-expanded')) === 'true') { await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(400); } // (its bar rows folded away — the next roll's row back in view)
    await row(4, 0).click(); await p.waitForTimeout(200);
    const second = p.locator('[role=treeitem][aria-level="4"]').filter({ hasNotText: rollName }).first();
    await second.click({ modifiers: ['Meta'] }); await p.waitForTimeout(600);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const rb = p.locator('.core-ribbon [data-cmd="baro.go.bar"]').first();
    await rb.hover(); await p.waitForTimeout(900);
    const tip = ((await p.locator('.core-tip, [role=tooltip]').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ');
    const said2 = ((await w3.innerText()) ?? '').replace(/\s+/g, ' ');
    check(`two rolls: the ribbon's line is off ("${tip.slice(0, 60)}") · the 3D window says its words without the button`,
      (await rb.getAttribute('aria-disabled')) === 'true' && /롤을 하나 또는 bar 를 고르세요/.test(tip) && (REP_ON || /bar 를 고르세요/.test(said2)) && (await w3.locator('button', { hasText: '이 롤의 bar 들로' }).count()) === 0, { tip, said2: said2.slice(0, 100) });
    await p.mouse.move(2, 2);

    // ── the start card of the 3D: off while a roll is picked (the same gate) ──
    await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="cmd.start"]'); await p.waitForTimeout(400);
    const card = p.locator('[data-testid=start] [data-card="open.bar3d"]');
    const cardOff = await card.getAttribute('aria-disabled');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check(`the start panel's 3D card with a roll picked: ${REP_ON ? 'on (대표 켬)' : 'off'} (${cardOff}) — the same gate as the ribbon`, REP_ON ? cardOff !== 'true' : cardOff === 'true', cardOff);
    // ── the line that says the pick changed goes by itself (review S7-10 §3 — 6 s; it covered a window's head) ──
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(250);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const goB = p.locator('.core-ribbon [data-cmd="baro.go.bar"]').first();
    for (let i = 0; i < 50 && (await goB.getAttribute('aria-disabled')) === 'true'; i++) await p.waitForTimeout(100);
    await goB.click(); await p.mouse.move(2, 2);
    const sayAt = Date.now(); await p.getByTestId('say-line').waitFor({ timeout: 5000 }).catch(() => {});
    const there = await p.getByTestId('say-line').count();
    await p.waitForFunction(() => !document.querySelector('[data-testid=say-line]'), null, { timeout: 12000 }).catch(() => {});
    const gone = Date.now() - sayAt, left = await p.getByTestId('say-line').count();
    check(`the line "고름을 … 바꿈" shows (${there}) and goes by itself (${gone} ms — 6 s)`, there === 1 && left === 0 && gone >= 5500 && gone < 9000, { there, left, gone });
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(250);
    if ((await row(4, 0).getAttribute('aria-expanded')) === 'true') { await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
    await row(4, 0).click(); await p.waitForTimeout(400); // (a roll picked again — as the steps after it expect)
    // ── the search (Ctrl K): the same gate — the 3D line off with the same words while a roll is picked (review S7-3 §1 3) ──
    await p.keyboard.press('Control+k'); await p.keyboard.type('3D'); await p.waitForTimeout(600);
    const found = p.locator('[data-find="c-open.bar3d"]').first();
    const fOff = await found.getAttribute('aria-disabled').catch(() => null), fText = (await found.getAttribute('data-tip-off').catch(() => null)) ?? ''; // (its reason: the tooltip's off line)
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check(`the search's 3D line with a roll picked: ${REP_ON ? 'on (대표 켬)' : 'off'} (${fOff}) — "${fText.slice(0, 60)}"`, REP_ON ? fOff !== 'true' : fOff === 'true' && /bar 를 고르세요/.test(fText), { fOff, fText });

    // ── windows with their own target stay as they are (review S7-3 §1 2 — the frame's rule; a window's 📌 comes with the
    //    filter step, so: the windows 나란히 열기 opens, each bound to its part) ──
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id; return (await (await fetch(`/api/explorer?dataset=${ds}`)).json()); });
    const many = api.equipments.find((e) => e.products.length >= 2);
    if (many) {
      while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
      await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(250);
      // (the tree folded back to the equipments, then that equipment's two models opened — a roll of each picked)
      for (let i = 0; i < 6 && (await p.locator('[role=treeitem][aria-level="3"]').count()); i++) { const open = p.locator('[role=treeitem][aria-level="2"][aria-expanded=true]').first(); if (!(await open.count())) break; await open.locator('.core-fold').click(); await p.waitForTimeout(300); }
      const eqRow = p.locator('[role=treeitem][aria-level="2"]', { hasText: many.equip }).first(); await eqRow.scrollIntoViewIfNeeded(); await eqRow.locator('.core-fold').click(); await p.waitForTimeout(500);
      const models = p.locator('[role=treeitem][aria-level="3"]');
      await models.nth(1).locator('.core-fold').click(); await p.waitForTimeout(500); await models.nth(0).locator('.core-fold').click(); await p.waitForTimeout(500);
      const rolls = p.locator('[role=treeitem][aria-level="4"]');
      const nA = many.products[0].rolls.length; // (the first model's rolls come first in the list)
      await rolls.nth(0).click(); await p.waitForTimeout(250); await rolls.nth(nA).click({ modifiers: ['Meta'] }); await p.waitForTimeout(400);
      await rolls.nth(0).click({ button: 'right' }); await p.waitForTimeout(400);
      // (S7-64 · fb64b7ac: the menu's FP 연속 차트 splits a mixed pick itself — side.<kind> is in the search only)
      const side = p.locator('[data-testid=quick-menu] [data-cmd="open.fprun"]:visible');
      if (!(await side.count())) { for (const h of await p.locator('[data-testid=quick-menu] [data-sub]').all()) { await h.hover(); await p.waitForTimeout(300); if (await p.locator('[data-cmd="open.fprun"]:visible').count()) break; } }
      await p.locator('[data-cmd="open.fprun"]:visible').first().click(); await p.waitForTimeout(600);
      await p.locator('[data-testid=fprun-chart] canvas').nth(1).waitFor({ timeout: 90000 }); await p.waitForTimeout(1500);
      const heads = () => p.locator('.core-win:has([data-testid=fprun-body]) .core-win-head').evaluateAll((l) => l.map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').slice(0, 70)));
      const h0 = await heads();
      await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(250); // (a click inside the picked two only moves the current one)
      await rolls.nth(0).click(); await p.waitForTimeout(400); // (one roll picked — then down)
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
      await p.locator('.core-ribbon [data-cmd="baro.go.bar"]').first().click(); await p.waitForTimeout(3500);
      const h1 = await heads(), pk = await picked();
      check(`two windows each with its own target (나란히 열기 — ${h0.length}): 넘기기 changed the pick to bars (${pk.length} in view) — their heads as they were`,
        h0.length === 2 && JSON.stringify(h0) === JSON.stringify(h1) && pk.length > 0 && pk.every((x) => x.startsWith('5:')), { h0, h1 });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
