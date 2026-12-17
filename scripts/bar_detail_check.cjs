// NOTE_1201b §5 (검토 S7-57a): the Bar windows' detail pane — for each of the nine kinds, opened on a roll's bars: '대상' = the
// bar's name label (rows) + the group's list · '선택 항목' = nothing chosen: three layers that stand out → one pressed → the window's
// chosen layer is that one (the group's) and the tab shows its values · no page error. A picture: the 3D + its 선택 항목.
// Usage: NODE_PATH=frontend/node_modules node scripts/bar_detail_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const KINDS = ['fpchart', 'barindex', 'barfpall', 'baroverlap', 'barprof', 'barcause', 'barconcl', 'barlayer', 'bar3d'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const rows = [], errors = [];
  for (const kind of KINDS) {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' }), p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(`${kind}: ${String(x).slice(0, 140)}`));
    const r = { kind, rows: 0, list: 0, top: 0, k: '', vals: 0, mg: 0, first: 0, cause: null, note: '' };
    try {
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(700);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
      await tr(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().click(); await p.waitForTimeout(3500);
      const win = p.locator('section.core-win.active').first(); await win.locator('.core-win-head').first().click({ position: { x: 50, y: 10 } }).catch(() => {});
      await p.keyboard.press('Control+.'); await p.waitForTimeout(400); if (!(await p.getByTestId('detail').count())) { await p.keyboard.press('Control+.'); await p.waitForTimeout(400); }
      const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(800); };
      await tab('target');
      const tp = p.getByTestId('bar-target-part'); await tp.waitFor({ timeout: 20000 }).catch(() => {});
      r.rows = await tp.locator('dt').count(); r.list = await tp.locator('[data-testid=bar-target-list] li').count();
      // (S7-59 §2 ①): the values keep their spaces as drawn (innerText = the source) · 자리 without the roll id's time · the shape label in Korean
      const vals = await tp.locator('dd').evaluateAll((ds) => ds.map((d) => ({ drawn: d.innerText.replace(/\s+/g, ' ').trim(), src: (d.textContent ?? '').replace(/\s+/g, ' ').trim() })));
      r.spaces = vals.filter((v) => v.drawn !== v.src).length; r.at = vals.some((v) => /@\d{8}T/.test(v.src)) ? 1 : 0; r.en = vals.some((v) => /^(normal|tilt|bow|twist)\b/i.test(v.src)) ? 1 : 0;
      await tab('picked');
      const pp = p.getByTestId('bar-picked-part'); await pp.waitFor({ timeout: 20000 }).catch(() => {});
      r.top = await pp.locator('[data-testid=bar-picked-top]').count();
      if (r.top) { await pp.locator('[data-testid=bar-picked-top]').first().click(); await p.waitForTimeout(800); }
      r.k = (await p.getByTestId('bar-picked-part').getAttribute('data-k').catch(() => '')) ?? ''; r.vals = await p.getByTestId('bar-picked-part').locator('dt').count();
      if (OUT && kind === 'bar3d') await shot(p, { path: `${OUT}/S7_57a_bar_detail_picked_d1920.png` });
      // (rc5 #6 · S9f 6: '결과' — rc8's MARGIN card at the top · pressed → the cause window)
      await tab('result'); const mp = p.getByTestId('bar-margin-part'); await mp.waitFor({ timeout: 20000 }).catch(() => {});
      r.mg = await mp.locator('[data-testid=card-margin]').count();
      r.first = await p.locator('[role=tabpanel]').filter({ has: mp }).first().evaluate((el) => { const c = el.querySelector('[data-testid=bar-margin-part]'); const all = [...el.querySelectorAll('[data-testid]')].filter((x) => x.getAttribute('data-testid') !== 'detail-band' || getComputedStyle(x).display !== 'none'); /* (rc9 S8-20 §5b: the result band is there, hidden, when the kind has no band rows) */ return all[0] === c || all.indexOf(c) <= 1 ? 1 : 0; }).catch(() => 0);
      if (kind === 'bar3d' && r.mg) { await mp.locator('[data-testid=card-margin]').click(); await p.waitForTimeout(2500); r.cause = await p.locator('section.core-win[data-kind=barcause]').count(); }
      if (OUT && kind === 'barindex') await shot(p, { path: `${OUT}/S9f_bar_detail_margin_d1920.png` });
    } catch (e) { r.note = String(e).split('\n')[0].slice(0, 100); }
    rows.push(r); await ctx.close();
  }
  await b.close();
  console.log('| 창 | 대상 줄 | bar 목록 | 공백 다름 · @ · 영어 | 튀는 층 | 고른 뒤 k · 값 줄 | 결과: MARGIN 카드 · 맨 위 | 말 |\n|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.kind} | ${r.rows} | ${r.list} | ${r.spaces} · ${r.at} · ${r.en} | ${r.top} | ${r.k} · ${r.vals} | ${r.mg} · ${r.first}${r.cause != null ? ` (누름 → 원인 창 ${r.cause})` : ''} | ${r.note} |`);
  const bad = rows.filter((r) => r.spaces !== 0 || r.at !== 0 || r.en !== 0 || r.rows < 6 || r.list < 2 || r.top !== 3 || r.k === '' || r.vals < 6 || r.mg !== 1 || r.first !== 1 || r.cause === 0).map((r) => r.kind);
  console.log(`not as asked: ${bad.join(', ') || 'none'} · page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(!bad.length && !errors.length ? 0 : 1);
})();
