// 7단계 차례 1 걸음 3-4 (S7_차례1_걸음3_걸음0 §1 · §3 · review S7-19 §3): 현상 지도 A in the work build — every equipment of
// the data set picked (an equipment row, then Ctrl + A), the window opened from 설비 분석 › 보기:
//   ① the first drawing ≤ 1 s at 1920 (the ribbon click → the grid's data-ready — the first opening, which asks the server;
//      two more said — they read the result store)
//   ② the states counted (data-states) add up to rows × cols · some · zero · short all there on the synthetic set
//   ③ a row picked in the map is the map's (the explorer's pick unchanged) · a drag marks a region (data-region)
//   ④ the region's menu has 거르기 ▸ 이 설비들로 · 빼고 · narrowing to it ≤ 0.3 s (the menu click → fewer rows drawn) —
//      three times (undone between), the middle one · the explorer's slice says the equipment count
//   ⑤a 걸음 6: a cell clicked → its card with the cell's own rolls
//   ⑤ 걸음 4-3: a map A cell double-clicked → 현상 지도 B of that phenomenon beside it (the same target)
//   ⑤b 걸음 5: map B's split came · the head says what can be told apart (or why nothing — '기간을 넓히거나 …')
//   ⑥ (with a DB base) 설비 × 모델 비교 opens on rc8's MARGIN middle · a model column's menu: 거르기 ▸ 이 모델로 · 빼고 only
//      · 이 모델로 → one column, the head says '모델 1'
//   ⑦ on Windows the hint says 'Ctrl', not '⌘' (S7-31 §1 ① — the platform's key name)
//   ⑧ no page error.
// Headless Chrome against a work build whose backend has the eqview routes (rc4 — e.g. preview 8057 → 8067) and a data
// set with its L1 labels done; [db base]: a work build over a DB data set (final MARGIN — e.g. 8058 → 8068).
// Usage: NODE_PATH=frontend/node_modules node scripts/eqgrid_check.cjs <base url> [img dir] [db base url]
const { chromium } = require('playwright');
const Win = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3] || null, DB = process.argv[4] || null;
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    // every equipment: an equipment row, then Ctrl + A (the list is drawn in part — the count is the explorer foot's)
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.keyboard.press(`${MOD}+a`); await p.waitForTimeout(500);
    const picked = async () => Number(((await p.evaluate(() => document.body.innerText.match(/([\d,]+)개 선택/)?.[1] ?? '0'))).replace(/,/g, ''));
    const nEq = await picked();
    const g = p.locator('[data-testid=eqgrid]');
    const close = async () => { while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); } };
    const open = async () => {
      await close();
      await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
      const t0 = Date.now();
      await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
      await p.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 30000 });
      return (Date.now() - t0) / 1000;
    };
    // ① first drawing
    const first = [];
    for (let i = 0; i < 3; i++) first.push(await open());
    // (the first opening asks the server; the next two read the result store — so the first, not the middle, is judged)
    check(`① the first drawing ≤ 1 s at 1920 — ${nEq} equipment picked · first (asks) ${first[0].toFixed(2)} s · again (the store) ${first.slice(1).map((x) => x.toFixed(2)).join(' · ')} s`, nEq >= 2 && first[0] <= 1, first);
    // ② the states
    const rows = Number(await g.getAttribute('data-rows')), cols = Number(await g.getAttribute('data-cols'));
    const st = JSON.parse(await g.getAttribute('data-states'));
    const sum = st.none + st.pending + st.short + st.zero + st.some;
    check(`② the states add up to rows × cols (${rows} × ${cols} = ${sum}) · some ${st.some} · zero ${st.zero} · short ${st.short}`, sum === rows * cols && st.some > 0 && st.zero > 0 && st.short > 0, st);
    // ③ a row picked in the map is the map's · a drag marks a region
    // (r9a: a line above the map may come after data-ready — the stale-values line '… 다시 셈 — 약 m 분' after a version bump —
    //  and push the map ~51 px down: the boxes are read once the map has stood still for 400 ms)
    const still2 = async () => { let a = '', b = JSON.stringify(await g.boundingBox()); for (let i = 0; i < 40 && a !== b; i++) { await p.waitForTimeout(400); a = b; b = JSON.stringify(await g.boundingBox()); } };
    await still2();
    const left = await p.locator('[data-testid=eqgrid-rows]').boundingBox(), [kx, ky] = (await g.getAttribute('data-k')).split('x').map(Number);
    const body = await g.boundingBox();
    await p.mouse.click(left.x + 20, left.y + ky / 2); await p.waitForTimeout(150);
    await p.keyboard.down(MOD); await p.mouse.click(left.x + 20, left.y + ky * 1.5); await p.keyboard.up(MOD); await p.waitForTimeout(150);
    const still = await picked();
    check(`③ two rows picked in the map (data-picked ${await g.getAttribute('data-picked')}) — the explorer's pick unchanged (${still} / ${nEq})`, (await g.getAttribute('data-picked')) === '2' && still === nEq);
    await p.mouse.move(body.x + kx / 2, body.y + ky / 2); await p.mouse.down();
    await p.mouse.move(body.x + kx * 2.5, body.y + ky * 3.5, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
    const reg = await g.getAttribute('data-region');
    check(`③ a drag marks a region (data-region ${reg})`, reg === '4x3', reg);
    // ④ the region's menu · narrowing to it
    await p.mouse.click(body.x + kx * 1.5, body.y + ky * 1.5, { button: 'right' }); await p.waitForTimeout(300);
    await p.locator('[role=menu] [data-cmd="baro.filter"]').first().hover(); await p.waitForTimeout(250);
    const lines = await p.evaluate(() => [...document.querySelectorAll('[data-sub="baro.filter"] [data-cmd]')].map((e) => e.getAttribute('data-cmd')));
    check(`④ the region's menu: 거르기 ▸ ${lines.join(' · ')}`, lines.includes('baro.filter.eq') && lines.includes('baro.filter.eqOut'), lines);
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    const narrow = [];
    let slice = '';
    for (let i = 0; i < 3; i++) {
      await p.mouse.move(body.x + kx / 2, body.y + ky / 2); await p.mouse.down();
      await p.mouse.move(body.x + kx * 1.5, body.y + ky * 2.5, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(150);
      await p.mouse.click(body.x + kx / 2, body.y + ky * 1.5, { button: 'right' }); await p.waitForTimeout(250);
      await p.locator('[role=menu] [data-cmd="baro.filter"]').first().hover(); await p.waitForTimeout(250);
      const before = await g.getAttribute('data-rows');
      const t0 = Date.now();
      await p.locator('[data-sub="baro.filter"] [data-cmd="baro.filter.eq"]').first().click();
      await p.waitForFunction((n) => document.querySelector('[data-testid=eqgrid]')?.getAttribute('data-rows') !== n, before, { timeout: 15000 });
      narrow.push((Date.now() - t0) / 1000);
      slice = (await p.evaluate(() => (document.querySelector('.baro-slice, [data-testid=slice]')?.textContent ?? '').replace(/\s+/g, ' ')));
      if (i < 2) { await p.locator('.baro-slice [data-cmd="slice.clear.eq"]').first().click(); await p.waitForTimeout(300);
        await p.waitForFunction((n) => document.querySelector('[data-testid=eqgrid]')?.getAttribute('data-rows') === n, before, { timeout: 15000 }).catch(() => {}); }
    }
    check(`④ narrowing to the region ≤ 0.3 s — ${narrow.map((x) => x.toFixed(2)).join(' · ')} s (middle ${mid(narrow).toFixed(2)}) · rows ${await g.getAttribute('data-rows')} · slice "${slice.slice(0, 40)}"`,
      mid(narrow) <= 0.3 && (await g.getAttribute('data-rows')) === '3' && /설비 3/.test(slice), narrow);
    // ⑤a 걸음 6: a cell clicked → its card — the cell's own rolls (the same count as the map's cell)
    await p.locator('.baro-slice [data-cmd="slice.clear.eq"]').first().click().catch(() => {}); await p.waitForTimeout(400);
    await close(); await open();
    { const bb = await g.boundingBox(), [x1, y1] = (await g.getAttribute('data-k')).split('x').map(Number);
      await p.mouse.click(bb.x + x1 * 0.5, bb.y + y1 * 0.5); }
    await p.waitForSelector('[data-testid=cell-card][data-n]:not([data-n=""])', { timeout: 15000 }).catch(() => {});
    const cardN = await p.locator('[data-testid=cell-card]').getAttribute('data-n').catch(() => null);
    const want = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      const m = (await (await fetch(`/api/eqview/map?kind=A&dataset=${ds}`)).json()).map; const e = m.rows.map((r) => r.id).sort()[0];
      return m.cells[`${e}|${m.cols[0].id}`]?.n ?? null; });
    check(`⑤a a cell clicked → its card with the cell's rolls (${cardN} = the map's ${want})`, cardN != null && Number(cardN) === want, { cardN, want });
    // ⑤ a map A cell → 현상 지도 B of that phenomenon (the second column — 간격 · radius)
    await p.locator('.baro-slice [data-cmd="slice.clear.eq"]').first().click().catch(() => {}); await p.waitForTimeout(400);
    await close(); await open();
    { const bb = await g.boundingBox(), [x2, y2] = (await g.getAttribute('data-k')).split('x').map(Number);
      await p.mouse.dblclick(bb.x + x2 * 1.5, bb.y + y2 * 0.5); }
    await p.waitForSelector('[data-testid=eqgrid-body] [data-testid=eqgrid][data-ready="1"]', { timeout: 20000 }).catch(() => {});
    const colB = await p.locator('[data-testid=eqgrid-body]').getAttribute('data-colour').catch(() => null);
    const nW = (await Win.wins(p)).length; // (rc5 #1: B opens as a tab right of A — shown)
    check(`⑤ a map A cell (간격) double-clicked → 현상 지도 B (a tab beside A, shown), coloured by it (${colB}) · windows ${nW}`, colB === 'radius' && nW === 2 && (await p.locator('section.core-win.active').getAttribute('data-kind')) === 'eqmapb', colB);
    // ⑤+ (S7-71 §3 ①): the said line offers [나란히] — pressed: A and B side by side
    const act = p.locator('[data-testid=say-line] [data-cmd="say.act"]');
    const offered = (await act.count()) > 0 ? ((await act.innerText()) ?? '') : '';
    if (offered) { await act.click(); await p.waitForTimeout(1500); }
    const side = await p.evaluate(() => ({ arr: document.querySelector('main.core-main')?.getAttribute('data-arr'), kinds: [...document.querySelectorAll('main.core-main > section.core-win')].map((e) => e.getAttribute('data-kind')) }));
    check(`⑤+ the said line offers [${offered}] → A and B side by side (${side.arr} · ${side.kinds.join(' · ')})`, offered === '나란히' && side.arr === 'side' && side.kinds.includes('eqmap') && side.kinds.includes('eqmapb'), side);
    if (OUT) { await p.mouse.move(960, 10); await shot(p, { path: `${OUT}/S7_1_4_eqmap_to_b_d1920.png` }); }
    // ⑤b 걸음 5: map B's split — its answer came (data-split) and the head says what can be told apart, or why nothing
    await p.waitForFunction(() => !!document.querySelector('[data-testid=eqgrid-body]')?.getAttribute('data-split'), null, { timeout: 30000 }).catch(() => {});
    const sp = await p.locator('[data-testid=eqgrid-body]').getAttribute('data-split').catch(() => ''), headB = await p.locator('section.core-win[data-kind=eqmapb]').first().innerText().catch(() => '');
    check(`⑤b 현상 지도 B's split (${sp}) — the head says it: "${(headB.match(/가를 수[^\n]*/) ?? [''])[0].slice(0, 60)}"`, !!sp && /가를 수 (있는 설비 \d+ \/ \d+|없습니다)/.test(headB), { sp, headB: headB.slice(0, 200) });
    // ⑤c (S7-40a §2 ②): when the split cannot stand — a button to 설비 순위 (the same equipment)
    { const weak = /없습니다|거의 겹쳐/.test(headB), btn = p.locator('[data-testid=split-to-rank] button');
      const shown = await btn.count();
      let opened = 0;
      if (shown) { await btn.first().click(); await p.waitForSelector('[data-testid=eqrank-body] [data-testid=cmp-row]', { timeout: 30000 }).catch(() => {}); opened = await p.locator('[data-testid=eqrank-body]').count();
        await p.locator('.core-win', { has: p.locator('[data-testid=eqrank-body]') }).locator('[aria-label="닫기"], [data-cmd="win.close"]').first().click().catch(() => {}); await p.waitForTimeout(300); }
      check(`⑤c the split weak (${weak}) → the button to 설비 순위 shown ${shown} · pressed → 설비 순위 opened ${opened}`, weak ? shown === 1 && opened === 1 : shown === 0, { weak, shown, opened }); }
    // ⑦ the hint on Windows (the platform's key name)
    { const w = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
      await w.addInitScript(() => { Object.defineProperty(navigator, 'platform', { get: () => 'Win32' }); Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: 'Windows', brands: [], mobile: false }) }); /* (lib/interaction isMac reads userAgentData first) */ Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0' }); });
      w.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await w.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await w.waitForTimeout(1200);
      if (await w.locator('[data-testid=start]').count()) { await w.click('[data-testid=start] [data-cmd="dialog.close"]'); await w.waitForTimeout(200); }
      await w.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await w.waitForTimeout(200);
      await w.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
      await w.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 30000 });
      const hint = (await w.locator('[data-testid=eqgrid-hint]').textContent()) ?? '';
      check(`⑦ on Windows the hint says Ctrl ("${hint}")`, /^Ctrl \+/.test(hint) && !hint.includes('⌘'), hint);
      await w.context().close(); }
    // ⑥- rc8's size words (검토 S7-150 ④ · RC8_부품_대조 설비 ③ — rc8 CompareGrid's '칸 … px'): 설비 × 모델 비교 says its cell
    { await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqcompare"]').first().click();
      const cw = p.locator('.core-win:has([data-testid=eqgrid-body][data-colour])').last(), cg = cw.locator('[data-testid=eqgrid][data-ready="1"]');
      await cg.waitFor({ timeout: 30000 }).catch(() => {}); await p.waitForTimeout(800);
      const kk = (await cg.getAttribute('data-k').catch(() => null)) ?? '', txt = (await p.locator('body').innerText()).replace(/\s+/g, ' '), want = kk.split('x').map((v) => Math.round(Number(v))).join('×'), all = txt.match(/칸 \d+×\d+ px/g) ?? []; // (several windows say theirs — this grid's among them)
      check(`⑥- rc8's size words (검토 S7-150 ④): 설비 × 모델 비교's cell ${kk} said "칸 ${want} px" (${all.join(' / ')})`, all.includes(`칸 ${want} px`), { kk, all }); }
    // ⑥ the quality grid over a DB data set
    if (DB) {
      const q = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
      q.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await q.goto(`${DB}/?shell=v07`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1500);
      if (await q.locator('[data-testid=start]').count()) { await q.click('[data-testid=start] [data-cmd="dialog.close"]'); await q.waitForTimeout(200); }
      await q.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await q.waitForTimeout(200);
      const t1 = Date.now();
      await q.locator('.core-ribbon [data-cmd="open.eqcompare"]').first().click();
      await q.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 30000 });
      const sec = (Date.now() - t1) / 1000, qg = q.locator('[data-testid=eqgrid]');
      const colour = await q.locator('[data-testid=eqgrid-body]').getAttribute('data-colour');
      const top = await q.locator('[data-testid=eqgrid-cols]').boundingBox(), [qx] = (await qg.getAttribute('data-k')).split('x').map(Number);
      await q.mouse.click(top.x + qx / 2, top.y + top.height - 10, { button: 'right' }); await q.waitForTimeout(300);
      await q.locator('[data-testid=quick-menu] [data-cmd="baro.filter"]').first().hover(); await q.waitForTimeout(250);
      const under = await q.evaluate(() => [...document.querySelectorAll('[data-sub="baro.filter"] [data-cmd]')].map((e) => e.getAttribute('data-cmd')));
      const leak = await q.evaluate(() => [...document.querySelectorAll('[data-testid=quick-menu] [data-cmd]')].map((e) => e.getAttribute('data-cmd')).filter((x) => /^open\.|^pick\.|^pass$/.test(x)));
      await q.locator('[data-sub="baro.filter"] [data-cmd="baro.filter.modelOnly"]').first().click();
      await q.waitForFunction(() => document.querySelector('[data-testid=eqgrid]')?.getAttribute('data-cols') === '1', null, { timeout: 15000 }).catch(() => {});
      const head = (await q.locator('.core-win').first().innerText()).split('\n').slice(0, 4).join(' · ');
      check(`⑥ 설비 × 모델 비교: opens on the MARGIN middle (${colour}) in ${sec.toFixed(2)} s · a model column's menu: 거르기 ▸ ${under.join(' · ')} (other lines: ${leak.length}) · 이 모델로 → ${await qg.getAttribute('data-cols')} column · head "${head.slice(0, 90)}"`,
        colour === 'q.mid' && sec <= 1 && under.join() === 'baro.filter.modelOnly,baro.filter.modelOut' && leak.length === 0 && (await qg.getAttribute('data-cols')) === '1' && /모델 1/.test(head), { colour, under, leak, head });
      if (OUT) await shot(q, { path: `${OUT}/S7_1_4_eqcompare_model_d1920.png` });
      await q.context().close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === (DB ? 14 : 13) && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
