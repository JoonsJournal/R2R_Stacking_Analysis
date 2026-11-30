// 7단계 차례 7 걸음 2 (S7_차례7_걸음0_얹기_넘기기 · R6): the roll matrix's 겹치기 '현상' — the ● at the rows' heads = the rolls of
// /eqview/rollmarks that came out (this equipment × model) · the head's note 'k / n' = the answer's · 겹치기 back to 주요인: no
// note. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_ph_check.cjs <base> [out dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click();
    const body = p.getByTestId('matrix-body').first();
    await body.locator('[data-testid=mx-head]').waitFor({ timeout: 90000 }); await p.waitForTimeout(800);
    const model = await body.getAttribute('data-model'), ds = await body.getAttribute('data-ds'), [eq, prod] = model.split('|');
    // 겹치기 → 현상 through the window's quick menu (the option's line)
    const hb = await body.locator('[data-testid=mx-head]').boundingBox();
    await p.mouse.click(hb.x + 20, hb.y + 8, { button: 'right' }); await p.waitForTimeout(400);
    const q = '[data-testid=quick-menu]';
    await p.locator(`${q} [data-cmd="win.options"]`).first().dispatchEvent('click'); await p.waitForTimeout(400);
    // (the detail pane's option form — 겹치기 › 현상)
    await p.locator('[data-opt="overlay.ph"]').first().click(); await p.waitForTimeout(400);
    await p.waitForFunction(() => document.querySelector('[data-testid=matrix-body] [data-testid=mx-head]')?.dataset.marks != null, null, { timeout: 60000 });
    const marks = Number(await body.locator('[data-testid=mx-head]').getAttribute('data-marks'));
    const api = await p.evaluate(async ([e, d]) => (await (await fetch(`/api/eqview/rollmarks?ph=settle&eqs=${e}&dataset=${d}`)).json()), [eq, ds]);
    const mine = api.rolls.filter((r) => r.eq === eq && r.product === prod), hit = mine.filter((r) => r.state === 'hit').length, seen = mine.filter((r) => r.state === 'hit' || r.state === 'none').length;
    const note = ((await p.locator('.core-win-notes, [data-testid=win-notes]').first().textContent().catch(() => '')) ?? '') || ((await p.locator('body').textContent()) ?? '');
    check(`① 겹치기 현상(초반 자리 잡기) on ${model}: ● drawn ${marks} = the rolls it came out in ${hit} (of ${mine.length}) · the note 'k / n' = ${hit} / ${seen}`,
      marks === hit && note.includes(`초반 자리 잡기 ${hit} / ${seen} 롤`), { marks, hit, seen, note: note.slice(0, 200) });
    if (OUT) await shot(p, { path: `${OUT}/S7_7_2_matrix_ph_d1920.png` });
    // ② an equipment of several models (the same window follows — bands): each band's head 'k / n' = the answer's for its rolls
    { const many = await p.evaluate(async (d) => (await (await fetch(`/api/explorer?dataset=${d}`)).json()).equipments.find((e) => e.products.length >= 2)?.equip, ds);
      await p.getByPlaceholder('이름으로 거르기').fill(many); await p.waitForTimeout(600);
      await p.locator('[role=treeitem][aria-level="2"]', { hasText: many }).first().click(); await p.waitForTimeout(1500);
      await p.locator('[data-testid=mx-band-ph]').first().waitFor({ timeout: 60000 });
      const heads = await p.locator('[data-testid=mx-band]').evaluateAll((l) => l.map((e) => [e.dataset.model, e.querySelector('[data-testid=mx-band-ph]')?.textContent ?? '']));
      const a2 = await p.evaluate(async ([e, d]) => (await (await fetch(`/api/eqview/rollmarks?ph=settle&eqs=${e}&dataset=${d}`)).json()), [many, ds]);
      const want = heads.map(([m]) => { const [e, pr] = m.split('|'); const v = a2.rolls.filter((r) => r.eq === e && r.product === pr); return `● ${v.filter((r) => r.state === 'hit').length} / ${v.filter((r) => r.state === 'hit' || r.state === 'none').length}`; });
      check(`② ${many}: ${heads.length} bands · heads ${JSON.stringify(heads.map((h) => h[1]))} = the answer's ${JSON.stringify(want)}`, heads.length >= 2 && JSON.stringify(heads.map((h) => h[1])) === JSON.stringify(want), { heads, want });
      if (OUT) await shot(p, { path: `${OUT}/S7_7_2_matrix_ph_bands_d1920.png` }); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
