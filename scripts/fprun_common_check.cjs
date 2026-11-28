// U-141 ① (review S6-12a — the field's request): the FP run chart with 같은 눈금 — Shift + wheel over one row changes the
// common scale: every row's width the same after (data-value-min/max) · that row not 수동 · the other rows' centres kept · a
// row's pan (이동 · drag up/down) moves that row's centre only, widths equal · [값 맞춤] → the first common scale · 같은 눈금 off →
// a row's zoom makes that row 수동 (as before). Headless Chrome against a built app (VITE_R2R_WORK=1).
// Usage: NODE_PATH=frontend/node_modules node scripts/fprun_common_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(4, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const W = '.core-win:has([data-testid=fprun-body])';
    const setOpt = async (key, on) => { await row(4, 0).dblclick(); await p.waitForTimeout(500); await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(200); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(300);
      const c = p.locator(`[data-testid=detail-options] input[data-opt="${key}"]`).first(); if ((await c.isChecked()) !== on) await c.click(); await p.waitForTimeout(1200); };
    const rows = () => fp.locator('[data-testid=fprun-chart]').evaluateAll((l) => l.slice(0, 4).map((r) => ({ k: r.dataset.key, lo: Number(r.dataset.valueMin), hi: Number(r.dataset.valueMax), yz: r.dataset.yz })));
    const wid = (r) => r.hi - r.lo, mid = (r) => (r.hi + r.lo) / 2, same = (a, b) => Math.abs(a - b) <= 1e-3 * Math.max(1, Math.abs(a));
    await setOpt('common', true);
    const r0 = await rows();
    check(`같은 눈금: every row the same width (${r0.map((r) => wid(r).toFixed(2)).join(' · ')})`, r0.length >= 2 && r0.every((r) => same(wid(r), wid(r0[0]))), r0);
    const bb = await fp.locator('[data-testid=fprun-chart]').nth(0).boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height * 0.3); await p.keyboard.down('Shift');
    for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -120); await p.waitForTimeout(150); }
    await p.keyboard.up('Shift'); await p.waitForTimeout(1000);
    const r1 = await rows();
    check(`Shift + wheel on ${r1[0]?.k} → every width the same and changed (${wid(r0[0]).toFixed(2)} → ${r1.map((r) => wid(r).toFixed(2)).join(' · ')}) · that row not 수동 (${r1[0]?.yz}) · the others' centres kept`,
      r1.every((r) => same(wid(r), wid(r1[0]))) && !same(wid(r1[0]), wid(r0[0])) && r1[0].yz !== 'manual' && r1.slice(1).every((r, i) => same(mid(r), mid(r0[i + 1]))), { r0, r1 });
    // a pan of row 1 (이동 · drag up)
    const one = p.locator(`${W} [data-cmd="opt.fprun.tool.pan"]`); if (await one.count()) await one.first().click();
    const b1 = await fp.locator('[data-testid=fprun-chart]').nth(1).boundingBox();
    await p.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2); await p.mouse.down(); await p.mouse.move(b1.x + b1.width / 2, b1.y + b1.height / 2 - 30, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(800);
    const r2 = await rows();
    check(`row ${r2[1]?.k} panned → its centre moved (${mid(r1[1]).toFixed(2)} → ${mid(r2[1]).toFixed(2)}) · the others kept · widths all equal`,
      !same(mid(r2[1]), mid(r1[1])) && same(mid(r2[0]), mid(r1[0])) && r2.every((r) => same(wid(r), wid(r2[0]))) && r2[1].yz !== 'manual', { r1, r2 });
    const sel = p.locator(`${W} [data-cmd="opt.fprun.tool.select"]`); if (await sel.count()) await sel.first().click();
    // [값 맞춤] → the first common scale
    const fit = p.locator(`${W} [data-cmd="fprun.valueFit"]`); if (await fit.count()) await fit.first().click(); else { await fp.locator('[data-testid=fprun-chart]').first().click({ button: 'right' }); await p.waitForTimeout(300); await p.locator('[data-cmd="fprun.valueFit"]').last().click(); }
    await p.waitForTimeout(1200);
    const r3 = await rows();
    check(`[값 맞춤] → the first common width again (${wid(r3[0]).toFixed(2)} vs ${wid(r0[0]).toFixed(2)})`, r3.every((r) => same(wid(r), wid(r0[0]))), r3);
    { // review S6-14 §2 ②: zoomed, then 같은 눈금 off and on again → the first common scale (not the old zoom)
      const bz = await fp.locator('[data-testid=fprun-chart]').nth(0).boundingBox();
      await p.mouse.move(bz.x + bz.width / 2, bz.y + bz.height * 0.3); await p.keyboard.down('Shift'); await p.mouse.wheel(0, -120); await p.mouse.wheel(0, -120); await p.keyboard.up('Shift'); await p.waitForTimeout(800);
      const zoomed = await rows();
      await setOpt('common', false); await setOpt('common', true);
      const back = await rows();
      check(`zoomed (${wid(zoomed[0]).toFixed(2)}) → 같은 눈금 off · on → the first width again (${wid(back[0]).toFixed(2)} = ${wid(r0[0]).toFixed(2)})`, !same(wid(zoomed[0]), wid(r0[0])) && back.every((r) => same(wid(r), wid(r0[0]))), { zoomed: zoomed.map(wid), back: back.map(wid) });
    }
    // 같은 눈금 off → a row's zoom makes that row 수동
    await setOpt('common', false);
    const b0 = await fp.locator('[data-testid=fprun-chart]').nth(0).boundingBox();
    await p.mouse.move(b0.x + b0.width / 2, b0.y + b0.height * 0.3); await p.keyboard.down('Shift'); await p.mouse.wheel(0, -120); await p.keyboard.up('Shift'); await p.waitForTimeout(800);
    const r4 = await rows();
    check(`같은 눈금 off → that row 수동 (${r4[0].yz}) · the next not (${r4[1].yz})`, r4[0].yz === 'manual' && r4[1].yz !== 'manual', r4);
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
