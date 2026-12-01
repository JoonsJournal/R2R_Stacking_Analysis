// 검토 S7-56b §1-4 (FEEDBACK_1201 B1 · B2 · §5.2 — Bar 창의 동기화 표): the six windows on the layer axis — FP 차트 · FP 모두 · 층 성분
// · 층 상세 · 3D · 상면 겹침. Each one beside an observer (층 성분; for 층 성분 itself the 3D), on the same bar: in the writer's body
// the pointer moved (올린 층) · pressed (고른 층) · the zoom key + wheel (층 범위) → does the observer see the group's value change?
// The table printed (writes: ✔ / —); passes when every cell the rule asks is ✔ (RULE below — the cells not asked: '—' with why).
// Usage: NODE_PATH=frontend/node_modules node scripts/bar_sync_check.cjs <base>
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const BASE = process.argv[2];
const WRITERS = ['fpchart', 'barfpall', 'barprof', 'barlayer', 'bar3d', 'baroverlap'].filter((k) => !process.env.ONLY || process.env.ONLY.split(',').includes(k));
// (the rule — §5.2: every layer-axis window reads and writes the pointer and the chosen layer; the range is written by the
//  windows that zoom the layer axis — FP 차트 · FP 모두 · 층 성분 (3D · 층 상세 · 상면 겹침 have no layer-axis zoom: '—'))
// (층 상세 has no layer axis — it reads the chosen layer: tested the other way (a layer pressed in 층 성분 → shown there) · 상면 겹침
//  has no layer axis either — it writes the chosen layer by its layer links (the line under the drawing))
const AXIS = ['fpchart', 'barfpall', 'barprof', 'bar3d'];
const RULE = { hover: AXIS.filter((k) => WRITERS.includes(k)), sel: WRITERS, range: ['fpchart', 'barfpall', 'barprof'].filter((k) => WRITERS.includes(k)) };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const rows = [], errors = [];
  let p = null;
  for (const w of WRITERS) {
    const obs = w === 'barprof' ? 'bar3d' : 'barprof';
    const row = { w, hover: '·', sel: '·', range: '·', note: '' };
    if (p) await p.context().close(); // (a fresh browser each time — the board a window left is not brought back)
    p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    try {
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await tr(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await tr(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
      await tr(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
      await p.locator(`.core-ribbon [data-cmd="open.${obs}"]`).first().click(); await p.waitForTimeout(1500);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
      await p.locator(`.core-ribbon [data-cmd="open.${w}"]`).first().click(); await p.waitForTimeout(1500);
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.locator('[data-cmd="arrange.side"]').first().click().catch(() => {}); await p.waitForTimeout(3000);
      const ob = p.locator(`[data-testid=${obs}-body]`).first();
      const wsec = p.locator('section.core-win').filter({ has: p.locator(`[data-testid=${w === 'fpchart' ? 'fpchart' : w}-body], [data-testid=${w}-body]`) }).first();
      if (!(await ob.count()) || !(await wsec.count())) { row.note = `windows: observer ${await ob.count()} · writer ${await wsec.count()}`; rows.push(row); continue; }
      if (w === 'barlayer') { // (a reader: a layer pressed in the observer → this window shows it)
        const t0 = (await wsec.innerText()).includes('층을 선택하세요'); const obox = await ob.boundingBox();
        await p.mouse.click(obox.x + obox.width * 0.35, obox.y + obox.height * 0.5); await p.waitForTimeout(1200);
        const t1 = (await wsec.innerText()).includes('층을 선택하세요');
        row.hover = '— (층 축 없음)'; row.range = '— (층 축 없음)'; row.sel = t0 && !t1 ? '✔ 읽음(층 성분에서 고른 층을 보임)' : `— (읽음 ${t0} → ${t1})`; rows.push(row); continue;
      }
      if (w === 'baroverlap') { // (its layer links)
        const s0 = await ob.getAttribute('data-layer'); const link = wsec.locator('a, button, [role=button]').filter({ hasText: /^\d+$/ }).first();
        if (await link.count()) { await link.click(); await p.waitForTimeout(800); }
        const s1 = await ob.getAttribute('data-layer');
        row.hover = '— (층 축 없음)'; row.range = '— (층 축 없음)'; row.sel = s1 && s1 !== s0 ? `✔ ${s1}(층 링크)` : `— (링크 ${await link.count()})`; rows.push(row); continue;
      }
      const wb = await wsec.boundingBox();
      const at = { x: wb.x + wb.width * (w === 'fpchart' ? 0.3 : 0.5), y: wb.y + wb.height * 0.55 }; // (the FP chart's two plots leave the middle empty: 30 % · the 3D draws the bar in the middle)
      const val = (k) => ob.getAttribute(`data-${k}`);
      if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}_${w}.png` });
      await p.mouse.move(5, 1060); await p.waitForTimeout(400);
      const h0 = await val('hover'); await p.mouse.move(at.x, at.y, { steps: 4 }); await p.mouse.move(at.x, at.y + 6, { steps: 2 }); await p.waitForTimeout(600); const h1 = await val('hover');
      row.hover = h1 && h1 !== h0 ? `✔ ${h1}` : '—';
      const s0 = await val('layer'); await p.mouse.click(at.x, at.y + 6); await p.waitForTimeout(800); const s1 = await val('layer');
      row.sel = s1 && s1 !== s0 ? `✔ ${s1}` : '—';
      const r0 = await val('range'); await p.keyboard.down('Control'); await p.mouse.wheel(0, -400); await p.waitForTimeout(150); await p.mouse.wheel(0, -400); await p.keyboard.up('Control'); await p.waitForTimeout(900); const r1 = await val('range');
      row.range = r1 && r1 !== r0 ? `✔ ${r1}` : '—';
    } catch (e) { row.note = `stopped: ${String(e).split('\n')[0].slice(0, 90)}`; if (process.env.DBG) { console.log('STACK', String(e.stack).split('\n').filter((l) => l.includes('bar_sync_check')).slice(0, 2).join(' | ')); await p.screenshot({ path: process.env.DBG }); } }
    rows.push(row);
  }
  await b.close();
  console.log('| 쓰는 창(→ 보는 창) | 올린 층 | 고른 층 | 층 범위 | 말 |\n|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.w} → ${r.w === 'barprof' ? 'bar3d' : 'barprof'} | ${r.hover} | ${r.sel} | ${r.range} | ${r.note} |`);
  const miss = [];
  for (const [k, ws] of Object.entries(RULE)) for (const w of ws) { const r = rows.find((x) => x.w === w); if (!r || !String(r[k]).startsWith('✔')) miss.push(`${w}.${k}`); }
  console.log(`empty cells the rule asks: ${miss.join(', ') || 'none'} · page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(!miss.length && !errors.length ? 0 : 1);
})();
