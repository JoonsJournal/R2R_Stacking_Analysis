// 7단계 차례 0 걸음 3-4 (S7_차례0_걸음3_걸음0 §5 · §9 — U-152): 📌 — '이 창 고정' (the window's menu): the window keeps its target
// and filter while the explorer's pick and filter change · its head line '📌 고정됨 · 설비 2' (read only) · no '견줌 i / k' ·
// kept over a reload · [풀기]: it follows again. Headless Chrome against a built app.
// Usage: NODE_PATH=frontend/node_modules node scripts/pin_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const slice = p.getByTestId('slice-explorer'); await slice.waitFor({ timeout: 30000 });
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    const e0 = (await row(2, 0).innerText()).trim().split(/\s+/)[0], e1 = (await row(2, 1).innerText()).trim().split(/\s+/)[0];
    // the filter: two equipment · the first picked · its roll matrix
    await slice.locator('[data-slice=eq] .baro-slice-open').click(); await p.waitForTimeout(300);
    for (const id of [e0, e1]) await p.locator(`[data-testid=slice-list-eq] [data-item="${id}"] input`).check();
    await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    await row(2, 0).click(); await p.waitForTimeout(400);
    while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click();
    const win = p.locator('.core-win:not(.core-win-empty)').first(); await win.locator('[data-testid=matrix-body]').waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const head = async () => ((await win.locator('.core-win-target').textContent()) ?? '').trim();
    const under = async () => ((await win.locator('[data-testid=win-under]').textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim();
    const h0 = await head();
    // 이 창 고정 (the window's menu — an empty place)
    const bb = await win.getByTestId('mx-main').first().boundingBox(); // (the matrix's empty place — as matrix_check)
    await p.mouse.click(bb.x + bb.width - 4, bb.y + bb.height - 4, { button: 'right' }); await p.waitForTimeout(400);
    const pin = await menuLine(p, 'win.pin'); const has = await pin.count(); const pinText = has ? ((await pin.textContent()) ?? '').trim() : '';
    if (has) { await pin.click(); await p.waitForTimeout(800); } else await p.keyboard.press('Escape');
    const u1 = await under();
    check(`'${pinText}' (${has}) → the line '${u1}'`, has === 1 && /이 창 고정/.test(pinText) && /📌 고정됨/.test(u1) && /설비 2/.test(u1), { u1 });
    if (OUT) await shot(p, { path: `${OUT}/S7_3_pin_d1920.png` });
    // the explorer changes: filter let go · another row picked → the pinned window stays
    await slice.locator('[data-cmd="slice.clearAll"]').click(); await p.waitForTimeout(400);
    await row(2, 2).click(); await p.waitForTimeout(1500);
    const h2 = await head(), u2 = await under();
    check(`the explorer's filter let go and another picked → the window's target stays ('${h0}' → '${h2}') · its line '${u2}' · no 견줌`, h2 === h0 && /📌 고정됨/.test(u2) && /설비 2/.test(u2) && !/견줌/.test(h2), { h0, h2, u2 });
    // a reload: still pinned
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await win.locator('[data-testid=win-under]').waitFor({ timeout: 30000 }).catch(() => {});
    const h3 = await head(), u3 = await under();
    check(`a reload: still pinned ('${h3}' · '${u3}')`, h3 === h0 && /📌 고정됨/.test(u3), { h3, u3 });
    // [풀기]: it follows the explorer again
    await win.locator('[data-cmd="pin.off"]').click(); await p.waitForTimeout(1500);
    const h4 = await head(), u4 = await under();
    check(`[풀기] → it follows again ('${h4}' — not '${h0}') · no 📌 (${u4 || 'no line'})`, h4 !== h0 && !/📌/.test(u4), { h4, u4 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
