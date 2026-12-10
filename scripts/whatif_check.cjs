// 만약 보기 (걸음 0 S7 만약보기 §6 · §7): the window on the big copy (server ASSUME=1 · ?unfinished=1) — ① [계산] → the head ·
// the label on every picture · ③ a cell pressed → those bars are the pick (나) · 라: a reload keeps the assumptions (the window's
// option) · 가: another model picked → the assumptions stay, the answer goes until [계산] · page errors 0.
// Usage: [EQ=EQ077 MODEL=CM03 OTHER=CM07] NODE_PATH=frontend/node_modules node scripts/whatif_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ077', MODEL = process.env.MODEL || 'CM03', OTHER = process.env.OTHER || 'CM07';
const res = [], errors = [];
const check = (name, ok, got) => { res.push(!!ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(got).slice(0, 300)}`}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
    const model = (m) => p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: m }).first();
    await model(MODEL).click(); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.whatif"]').first().click(); await p.waitForTimeout(2500);
    await p.getByTestId('wi-m2').check(); await p.getByTestId('whatif-go').click();
    await p.getByTestId('whatif-head').waitFor({ timeout: 600000 });
    const head = (await p.getByTestId('whatif-head').innerText()).replace(/\s+/g, ' '), labels = await p.getByText('가정 — 실제 판정이 아님').count();
    check(`① [계산] → head "${head.slice(0, 80)}" · labels ${labels}`, /▲|바뀌는 bar 없음/.test(head) && labels >= 2, { head, labels });
    if (OUT) await shot(p, { path: `${OUT}/WI_check_d1920.png` });
    // ⑤: [롤 매트릭스에서 보기 ▸] → the matrix opens with the result's key — 바뀐 것만 first · its line · 지금 / 가정 switch
    await p.getByTestId('whatif-matrix').click(); await p.waitForTimeout(1500);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(2500);
    const mxa = p.getByTestId('mx-assume'); await mxa.waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
    const v0 = await mxa.getAttribute('data-view'), line5 = (await mxa.innerText()).replace(/\s+/g, ' ');
    if (OUT) await shot(p, { path: `${OUT}/WI_matrix_d1920.png` });
    await p.getByTestId('mx-assume-as').click(); await p.waitForTimeout(800); const v1 = await mxa.getAttribute('data-view');
    check(`⑤ 매트릭스: 처음 "${v0}" · 줄 "${line5.slice(0, 90)}" · [가정] → "${v1}"`, v0 === 'changed' && /바뀐 bar \d+/.test(line5) && v1 === 'as', { v0, line5, v1 });
    { // (검토 S7-152a §1-5: ▲ ▼ on the cells the assumption changes — as many as changed, where the cell is big enough)
      const up = Number(await mxa.getAttribute('data-up')), down = Number(await mxa.getAttribute('data-down'));
      const el = p.locator('section.core-win[data-kind=rollmatrix] [data-arrows]').first();
      const arrows = await el.getAttribute('data-arrows').then(Number).catch(() => -1), cells = await el.getAttribute('data-arrow-cells').then(Number).catch(() => -1);
      check(`⑤ ▲ ▼: 표지 칸 ${cells} = 바뀐 칸 ▲ ${up} + ▼ ${down} · 보이는 곳에 그린 ${arrows}`, cells === up + down && cells > 0 && arrows >= 0 && arrows <= cells, { arrows, cells, up, down }); }
    // 나: a cell pressed → those bars are the pick
    const cell = p.locator('[data-testid=whatif-cell]:not([data-n="0"])').first(), n = Number(await cell.getAttribute('data-n'));
    await cell.click(); await p.waitForTimeout(1500);
    // (pickMany 45e23c22: the bars are picked in one act and their rows stay folded — the explorer's foot says how many)
    const foot = (await p.locator('text=/^선택 bar \\d+/').last().innerText().catch(() => '')).trim(), nb = Number((foot.match(/bar (\d+)/) || [])[1]); // ('선택 bar n' — a pick of bars)
    check(`나: a cell (${n} bars) pressed → the pick (탐색기 발 '${foot}')`, nb === Math.min(n, 200), { n, foot });
    // 라: a reload keeps the assumptions
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(4000);
    const kept = await p.getByTestId('wi-m2').isChecked().catch(() => false);
    check(`라: after a reload M2 is still on (${kept})`, kept, kept);
    // 가: another model → the assumptions stay · no answer until [계산]
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    const e3 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e3.getAttribute('aria-expanded')) === 'false') { await e3.locator('.core-fold').click(); await p.waitForTimeout(500); }
    await model(OTHER).click(); await p.waitForTimeout(2500);
    const kept2 = await p.getByTestId('wi-m2').isChecked().catch(() => false), headNow = await p.getByTestId('whatif-head').count(), win = (await p.locator('.core-win-head').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(`가: another model (${OTHER}) → M2 kept (${kept2}) · head ${headNow} until [계산] · window "${win.slice(0, 40)}"`, kept2 && headNow === 0 && win.includes(OTHER), { kept2, headNow, win });
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})();
