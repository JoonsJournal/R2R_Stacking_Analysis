// 5단계 차례 3-가 (S5_차례3가_걸음0_매트릭스.md): the roll matrix as a 2판 window — step by step.
// Steps 1 ~ 3: on the 롤 분석 tab (big — the 개요 group) — one button (the ribbon's old-frame row gone). Step 4: the model's
// rolls drawn (rc8's MatrixPanel) · a row head picks that roll · a cell that bar (the frame's pick) · with the cards on one
// model the matrix is asked once.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    const asked = { matrix: 0 };
    p.on('request', (r) => { if (/\/matrix\?/.test(r.url())) asked.matrix++; });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const named = await p.locator('.core-ribbon [data-cmd]').evaluateAll((l) => l.filter((e) => (e.textContent ?? '').trim() === '롤 매트릭스').map((e) => e.getAttribute('data-cmd')));
    check(`steps 1 ~ 3: 롤 매트릭스 on the 롤 분석 tab — one button (${named.join(' · ')})`, named.length === 1 && named[0] === 'open.rollmatrix', named);
    // 걸음 4: the model picked → the matrix (and the three cards: one question)
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(3, 0).click(); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="layout.four"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const m0 = asked.matrix;
    for (const id of ['rollmatrix', 'rollsum', 'rollcmp', 'rollstats']) { await p.click(`.core-ribbon [data-cmd="open.${id}"]`); await p.waitForTimeout(400); }
    const body = p.getByTestId('matrix-body');
    await body.locator('[data-testid=mx-main]').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const rows = Number(await body.getAttribute('data-nrows'));
    check(`step 4: the model's rolls drawn (${rows} row names) · the matrix asked ${asked.matrix - m0} time(s) for the matrix and the three cards`, rows >= 5 && asked.matrix - m0 === 1, { rows, asked: asked.matrix - m0 });
    // a row head → that roll · a cell → that bar (the frame's pick — the explorer's foot names it)
    // (the model is the group's member: a roll · bar inside it becomes the current one — ARCH_02, as the explorer)
    const cur = () => p.locator('[role=treeitem][aria-current]').evaluateAll((l) => l.map((e) => (e.textContent ?? '').slice(0, 14)).join(','));
    const hb = await body.getByTestId('mx-head').boundingBox();
    await p.mouse.click(hb.x + 30, hb.y + 12 + 24 * 1); await p.waitForTimeout(900);
    const c1 = await cur(), r1 = await body.getAttribute('data-rolls');
    const mb = await body.getByTestId('mx-main').boundingBox();
    await p.mouse.click(mb.x + 10, mb.y + 12); await p.waitForTimeout(900);
    const c2 = await cur(), s2 = await body.getAttribute('data-sel');
    check(`step 4: a row head → its roll the current one, drawn chosen (${r1}) · a cell → its bar (${s2})`, /^R00101001@/.test(r1 ?? '') && /^EQ001\|CM03\|.+\|Bar\d+\|/.test(s2 ?? ''), { c1, r1, c2, s2 });
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
