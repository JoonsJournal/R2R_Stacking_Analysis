// U-178 (검토 S7-87d §2-5): 원인 분석's unit is the equipment — an equipment (models three) → its rolls from the three · head
// '모델 n개' · a model → its rolls only · two rolls of two models → those two · 롤 고르기 in the window → asked again · the explorer's
// pick unchanged · [대상대로] back · another target → the window's choice reset. Usage: [EQ=EQ005] node scripts/cause_target_check.cjs <base> [outDir — the picture: the window on an equipment, 롤 고르기 open]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ005';
const { shot } = require('./shot_guard.cjs');
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const asked = []; p.on('request', (r) => { const u = r.url(); if (/\/cause\?/.test(u)) asked.push(decodeURIComponent(u.split('rolls=')[1] ?? '').split('&')[0]); });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(700);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    const body = () => p.getByTestId('cause-body').first();
    const rollsOf = async () => ((await body().getAttribute('data-rolls')) ?? '');
    const chip = async (id) => (await p.locator(`[data-testid=${id}]`).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const open = async () => { await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click(); await p.waitForTimeout(4500); };
    // ① the equipment
    await row(2, 0).click(); await p.waitForTimeout(400); asked.length = 0; await open();
    const of1 = await chip('cause-rolls-of'), m1 = await chip('cause-models'), a1 = asked.at(-1) ?? '';
    if (OUT) { await p.getByTestId('cause-rolls-open').first().click(); await p.waitForTimeout(800); await shot(p, { path: `${OUT}/U178_cause_target_d1920.png` }); await p.getByTestId('cause-rolls-open').first().click(); await p.waitForTimeout(300); }
    check(`① ${EQ} picked → opens · ${of1} · ${m1 || '(모델 칩 없음)'} · asked ${a1.split(',').length} roll(s)`, /롤 \d+ \/ \d+/.test(of1) && /모델 [2-9]개/.test(m1) && a1.split(',').filter(Boolean).length >= 2, { of1, m1, a1 });
    // ② one model
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(3, 0).click(); await p.waitForTimeout(3500);
    const a2 = asked.at(-1) ?? '', m2 = await chip('cause-models');
    check(`② a model → its rolls only (${a2.split(',').length} · models chip "${m2}")`, a2 && !m2, { a2, m2 });
    // ③ two rolls of two models
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    const r3 = p.locator('[role=treeitem][aria-level="3"]'); if ((await r3.count()) > 1) { await r3.nth(1).locator('.core-fold').click(); await p.waitForTimeout(400); }
    const rolls4 = p.locator('[role=treeitem][aria-level="4"]');
    await p.click('[data-cmd="explorer.unpick"]'); await p.waitForTimeout(200); // (a row inside the pick moves only the current one — rule #28: let go first, as detail_menu)
    await rolls4.nth(0).click(); await rolls4.last().click({ modifiers: ['Meta'] }); await p.waitForTimeout(3500);
    const a3 = asked.at(-1) ?? '';
    if (process.env.DBG) console.log('DBG3', await rollsOf(), await body().getAttribute('data-models'), JSON.stringify((await p.locator('[role=treeitem]').evaluateAll((es) => es.map((e) => `${e.getAttribute('aria-level')}:${(e.textContent || '').trim().slice(0, 12)}${e.getAttribute('aria-selected') === 'true' ? '*' : ''}`))).filter((x) => /^[234]:/.test(x))));
    check(`③ two rolls of two models → those two (${a3})`, a3.split(',').filter(Boolean).length === 2, { a3 });
    // ④ 롤 고르기 in the window: [모두] → asked again · the explorer's pick the same · [대상대로] back
    const sel0 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    await p.getByTestId('cause-all').first().click(); await p.waitForTimeout(3500);
    const of4 = await chip('cause-rolls-of'), w4 = await chip('cause-win-picked'); // (the window's own chip — an answer asked before is not asked again)
    const sel1 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    const [n4, all4] = (of4.match(/롤 (\d+) \/ (\d+)/) ?? []).slice(1).map(Number);
    check(`④ [모두] → ${of4} · '${w4}' · the explorer's pick unchanged (${sel0 === sel1})`, n4 > 2 && n4 === all4 && /창에서 고름/.test(w4) && sel0 === sel1, { of4, w4 });
    await p.getByTestId('cause-back').first().click(); await p.waitForTimeout(3500);
    check(`④ [대상대로] → back to the picked two (${asked.at(-1)})`, (asked.at(-1) ?? '') === a3 || (await rollsOf()) === a3.split(',').join(','), { last: asked.at(-1), a3 });
    // ⑤ the window's choice reset on another target
    await p.getByTestId('cause-all').first().click(); await p.waitForTimeout(2500);
    await p.click('[data-cmd="explorer.unpick"]'); await p.waitForTimeout(200); await rolls4.nth(1).click(); await p.waitForTimeout(3500); // (another pick — a row inside the pick would move only the current: the same target)
    const w5 = await chip('cause-win-picked');
    check(`⑤ another target → the window's choice let go ('${w5 || '없음'}')`, !w5, { w5 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 6 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
