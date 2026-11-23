// Stage 4 차례 4 걸음 12 (UI_05 Q7 · 3장 #8): the detail pane's option tab for the FP 연속 차트 window — [표시 옵션] on
// the frame's tool row opens it · the options the kind places there, grouped by whose they are · a check box changes
// the chart (bar 요약 줄 off → the summary rows go) · a number the option does not take (이동 평균 층 수 6 — not on its
// step) asks nothing · one it takes (33) asks again with it · a window's option stays that window's (the second window
// keeps its summary rows — `summary` is the kind's: both change) · no request fails · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_options_check.cjs <base url>
const { chromium } = require('playwright');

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
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="layout.two"]');
    await p.click('.core-rbtn[data-cmd="open.fprun"]'); await p.waitForTimeout(200); await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = (i) => p.locator('[data-testid=fprun-body]').nth(i);
    const wf = (i) => p.locator('.core-win', { has: p.locator('[data-testid=fprun-body]') }).nth(i);
    for (const i of [0, 1]) await w(i).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
    await p.waitForTimeout(1500);
    await wf(0).locator('.core-win-tools [data-cmd="fprun.options"]').click(); await p.waitForTimeout(500);
    const form = p.locator('[data-testid=detail-options]');
    const scopes = await form.locator('[data-scope]').evaluateAll((e) => e.map((x) => x.dataset.scope));
    const rows = await form.locator('[data-opt-row]').count();
    check(`[표시 옵션] opens the detail pane's option tab — ${rows} options in ${scopes.join(' · ')}`, rows >= 15 && scopes.join(',') === 'window,kind,app', { rows, scopes });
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
    check(`no request failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
