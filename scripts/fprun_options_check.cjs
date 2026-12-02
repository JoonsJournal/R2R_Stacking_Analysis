// Stage 4 차례 4 걸음 12 (UI_05 Q7 · 3장 #8): the detail pane's option tab for the FP 연속 차트 window — [표시 옵션] on
// the frame's tool row opens it · the options the kind places there, grouped by whose they are · a check box changes
// the chart (bar 요약 줄 off → the summary rows go) · a number the option does not take (이동 평균 층 수 6 — not on its
// step) asks nothing · one it takes (33) asks again with it · a window's option stays that window's (the second window
// keeps its summary rows — `summary` is the kind's: both change) · S4-50: 이어 보기 · 보이는 줄 · "이 bar 들만" · no request
// fails · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_options_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { menuLine } = require('./lib/menuLine.cjs');

// (the frame shows ten tool buttons, the rest behind '⋯' — core/frame/parts: a command may sit in either; 5f73d22 gave the
// FP run window eleven and '옵션' went behind '⋯' — 걸음 2-6 keeps it in the row: `toolsFixed`)
const pressTool = async (p, win, cmd) => {
  const inRow = win.locator(`.core-win-tools [data-cmd="${cmd}"]`);
  if (await inRow.count()) { await inRow.first().click(); return 'row'; }
  await win.locator('.core-win-tools [data-cmd="win.toolsMore"]').first().click(); await p.waitForTimeout(300);
  await p.locator(`[data-cmd="${cmd}"]:visible`).first().click(); return 'more';
};
const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const failed = [];
  const asked = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('request', (r) => { const u = r.url(); if (/\/fp-run\?/.test(u)) asked.push(u); });
    p.on('response', (r) => { const u = r.url(); if (u.includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${u.replace(/^https?:\/\/[^/]+/, '')}`); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await W.openN(p, 'fprun', 2); // (rc5 #1: one, then 새 창으로 복제 — the ribbon brings an open one forward)
    const w = (i) => p.locator('[data-testid=fprun-body]').nth(i);
    const wf = (i) => p.locator('.core-win', { has: p.locator('[data-testid=fprun-body]') }).nth(i);
    for (const i of [0, 1]) await w(i).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
    await p.waitForTimeout(1500);
    // S4-55: the quick menu's last line 표시 옵션… opens the option tab (the frame's rule)
    const pl0 = await w(0).locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(pl0.x + pl0.width * 0.5, pl0.y + pl0.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    let lastLine = await p.locator('[data-testid=quick-menu] .core-menu-group').last().locator('[role=menuitem]').last().getAttribute('data-cmd');
    if (lastLine === 'win') { // (걸음 2-5 ②: over twelve — the frame's window lines under '창': its last line)
      await p.locator('[data-testid=quick-menu] [data-cmd="win"]').first().dispatchEvent('click'); await p.waitForTimeout(300);
      lastLine = await p.locator('[data-testid=quick-menu] [data-sub="win"] [data-cmd]').last().getAttribute('data-cmd'); }
    if (lastLine === 'win.options') await (await menuLine(p, 'win.options')).click(); else { await p.keyboard.press('Escape'); await pressTool(p, wf(0), 'fprun.options'); } // (missing: the check says so; the rest goes on)
    await p.waitForTimeout(500);
    const viaMenu = lastLine === 'win.options' ? await p.locator('[data-testid=detail-options]').count() : 0;
    check(`S4-55: the quick menu ends with 표시 옵션… (${lastLine}) — it opens the option tab`, lastLine === 'win.options' && viaMenu === 1, { lastLine, viaMenu });
    // S4-25 §2 (나): the result tab says the window's own conclusion, then where the rest is
    await p.locator('[data-testid=detail] [role=tab]', { hasText: '결과' }).first().click(); await p.waitForTimeout(400);
    const res = (await p.locator('[data-testid=detail]').innerText()).replace(/\s+/g, ' ');
    const head0 = (await wf(0).locator('.core-win-line').textContent()) ?? '';
    check(`S4-25 (나): the result tab — 이 창의 결론 = the head's line · then the rest in the old frame`, res.includes('이 창의 결론') && head0.length > 5 && res.includes(head0.slice(0, 12)) && res.includes('옛 틀에서') && !res.includes('창이 없습니다'), res.slice(0, 200));
    { // 걸음 2-6 (review S6-22 §3): '옵션' keeps its place in the tool row — in the row itself, never behind '⋯', whatever the others' number
      const tools = await wf(0).locator('.core-win-tools > [data-cmd]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
      // (review S7-10 §3: 전체 | 홀 | 짝 — one place, joined: 값 맞춤 back in the row, no ⋯ for the FP run window)
      const segs = await wf(0).locator('.core-win-tools > [data-seg]').evaluateAll((l) => l.map((e) => e.getAttribute('data-seg')));
      check(`전체 | 홀 | 짝 side by side as one place (${segs.filter((x) => x === 'opt.fprun.parity').length} joined · the choices joined: ${[...new Set(segs)].join(' · ')}) · 값 맞춤 in the row (${tools.includes('fprun.valueFit')})`, (await wf(0).locator('.core-win-tools [data-cmd="opt.fprun.parity"]').count()) === 1 && segs.filter((x) => x === 'opt.fprun.parity').length === 0 /* (S7-57b: one button + its list, not three joined) */ && tools.includes('fprun.valueFit') && !tools.includes('win.toolsMore'), { segs, tools });
      check(`'옵션' is in the tool row itself (${tools.length} in the row · '⋯' ${tools.includes('win.toolsMore') ? 'there' : 'not needed'}) — before the '⋯'`,
        tools.includes('fprun.options') && (!tools.includes('win.toolsMore') || tools.indexOf('fprun.options') < tools.indexOf('win.toolsMore')), tools);
    }
    await pressTool(p, wf(0), 'fprun.options'); await p.waitForTimeout(500);
    const form = p.locator('[data-testid=detail-options]');
    const scopes = await form.locator('[data-scope]').evaluateAll((e) => e.map((x) => x.dataset.scope));
    const rows = await form.locator('[data-opt-row]').count();
    // (5f73d22 — review S5-21a ④ 'not the ribbon tab only': the group's 홀짝 나눔 · 축 have a detail place too → a 'group'
    // section; 19 → 29 options. This check was not run again then — the 2026-11-28 sweep found it)
    check(`[표시 옵션] opens the detail pane's option tab — ${rows} options in ${scopes.join(' · ')}`, rows >= 15 && scopes.join(',') === 'window,kind,group,app', { rows, scopes });
    const sum = (i) => w(i).locator('[data-testid=fprun-rowname]').count();
    const s0 = [await sum(0), await sum(1)];
    await form.locator('[data-opt="summary"]').click(); await p.waitForTimeout(800);
    const s1 = [await sum(0), await sum(1)];
    check(`bar 요약 줄 off (the kind's): the summary rows go in both windows (${s0} → ${s1})`, s0[0] > 0 && s0[1] > 0 && s1[0] === 0 && s1[1] === 0, { s0, s1 });
    await form.locator('[data-opt="summary"]').click(); await p.waitForTimeout(800);
    const ma = form.locator('input[data-opt="ma"]');
    const n0 = asked.length;
    await ma.fill('6'); await ma.press('Enter'); await p.waitForTimeout(1200);
    const bad = [await ma.inputValue(), asked.length - n0]; // (rejected: the field goes back to the value it has)
    await ma.fill('33'); await ma.press('Enter'); await p.waitForTimeout(2500);
    const good = asked.slice(n0).filter((u) => /[?&]ma=33\b/.test(u)).length;
    check(`이동 평균 층 수: 6 (not on its step) is not kept — back to ${bad[0]}, asks nothing (${bad[1]}) · 33 asks again with it (${good})`, bad[0] === '31' && bad[1] === 0 && good >= 1, { bad, good, asked: asked.slice(n0).map((u) => u.replace(/^.*fp-run/, '').slice(0, 120)) });
    await ma.fill('31'); await ma.press('Enter'); await p.waitForTimeout(1500);
    // S4-50: 이어 보기 (a range field) · 보이는 줄 (check boxes) · "이 bar 들만" (the quick menu on a chosen span)
    const st = form.locator('input[data-opt="stitch"]');
    const n1 = asked.length;
    await st.fill('20-1'); await st.press('Enter'); await p.waitForTimeout(1000);
    const stBad = [await st.inputValue(), asked.length - n1];
    await st.fill('1-20'); await st.press('Enter'); await p.waitForTimeout(2500);
    const stOk = asked.slice(n1).filter((u) => /[?&]layers=1-20\b/.test(u)).length;
    check(`이어 보기: 20-1 is not kept (back to "${stBad[0]}", asks ${stBad[1]}) · 1-20 asks again with it (${stOk})`, stBad[0] === '' && stBad[1] === 0 && stOk >= 1, { stBad, stOk });
    await form.locator('[data-opt="stitch.clear"]').click(); await p.waitForTimeout(2000);
    const rows0 = await w(0).locator('[data-testid=fprun-chart]').count();
    await form.locator('[data-opt="shown.FP1y"]').click(); await p.waitForTimeout(800);
    const rows1 = await w(0).locator('[data-testid=fprun-chart]').count();
    await form.locator('[data-opt="shown.all"]').click(); await p.waitForTimeout(800);
    const rows2 = await w(0).locator('[data-testid=fprun-chart]').count();
    check(`보이는 줄: FP1 Y off → ${rows0} → ${rows1} rows · 모두 → ${rows2}`, rows1 === rows0 - 1 && rows2 === rows0, { rows0, rows1, rows2 });
    const plot = await w(0).locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    const only = () => menuLine(p, 'fprun.onlySel'); // (걸음 2-5 ②: under 편집 · 이 창에서 when the menu is over twelve)
    await p.mouse.click(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    const off0 = await (await only()).getAttribute('aria-disabled');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    await p.mouse.move(plot.x + plot.width * 0.3, plot.y + plot.height * 0.5); await p.mouse.down();
    await p.mouse.move(plot.x + plot.width * 0.45, plot.y + plot.height * 0.5, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
    await p.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    const off1 = await (await only()).getAttribute('aria-disabled');
    if (off1 == null) { await (await only()).click(); await p.waitForTimeout(1500); } else await p.keyboard.press('Escape'); // (off: nothing to press — the check says so)
    const cond = await wf(0).locator('[data-note=cond]').textContent({ timeout: 1000 }).catch(() => null);
    check(`"고른 구간의 bar 들만으로 분석": off without a span (${off0}) · on a span (${off1 ?? 'on'}) → the analysis condition ("${(cond ?? '').slice(0, 40)}")`, off0 === 'true' && off1 == null && !!cond, { off0, off1, cond });
    check(`no request failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
