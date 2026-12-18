// rc9 '모델 맞춤 보기 (시험)' (U-215 · S8_rc9_step0_modelfit §7) — the window from 설비 분석 › 비교 for one product model:
//   ① menu placement: the model row's 설비 분석 ▸ has it · the equipment · roll rows' menus and a bar window's menu do not ·
//      the bar's menu stays ≤ 12 lines
//   ② levels: nothing picked → the frame's rule (on · the window opens empty: '탐색기에서 선택하면 그립니다' — the table's ✕ at D
//      is not reachable: the data set's row is not pickable) · one model opens · two models (an equipment of two) → paged
//      (modelfit-pages) · five (an equipment of five) → off (why models4)
//   ③ the ranking's equipments (modelfit-eq + the folded 'cannot' ones) = the server's head.n_eq
//   ④ the first groups (data-side) = the answer's groups · '느슨' said when loose
//   ⑤ an equipment pressed → its popover → [낮은 무리로] → its side changes · the request carries good= · low= · the waterfall's
//      total changes · the answer ≤ 500 ms
//   ⑥ the waterfall's Σ steps = its total = the head's margin difference (0.001)
//   ⑦ ②'s 'B 이하' line = the answer's margins · each equipment's 'B 이하' = the ranking's bad_b
//   ⑧ a waterfall step pressed → 선택 항목 shows that factor
//   ⑨ [대표 bar 3D 나란히] (REVIEW S8-24 §2): each group's first equipment WITH a representative bar — a: the button names those
//      two (data-eqs · tooltip) or, a group having none, is off with the ribbon's why per equipment · b — pressed (on) → two 3D
//      windows side by side, each drawing its bar (when off: the groups moved so both have one first)
//   ⑩ the detail pane's three tabs not empty (결과: Σ = the difference) · [복사] says 복사함
//   ⑪ a model whose closure is loud (|closure| > 0.5 — CM01 on the big copy) → modelfit-loud
//   ⑬ (REVIEW S8-24 가 · 나) at 1920: ① spans ≥ 90 % of the window · the chain fills the height left (≥ 420 px) · ③ ≤ 9 steps,
//      every step a glyph
//   ⑭ (마) at 1366: ③ is above ④
//   ⑮ (사) a model with exactly three comparable (non-camera) equipments — found through the API — gets one-and-one groups
//      (skipped with a note when the data set has none)
//   ⑯ (REVIEW S8-24 자) nothing picked → the window draws the model picker (not the frame's empty line): its rows = the server's
//      /eqview/modelfit/models, comparable most first · a row pressed → the window draws that model and the explorer's pick is it
//      (picture MF_modelfit_pick_d1920.png — dark 1920) · ⑯b (S8-24b §2 ① · ③) the window's head count is not '1개' (the kind's
//      core `bodyWhenEmpty` — no stand-in unit) · '견줄 수 있음' has the tooltip '(카메라 의심 n 포함)' (n = Σ the server's judge_cam)
//   ⑰ (아 · S8-24b §1 · 차 b) the server's four parts (capped · after · other · round) add up to the closure · the 'after' part a
//      named step '등급이 정해진 뒤 더 잃음' when |after| ≥ 0.3 (the grey step then closure − after, its tooltip without that part)
//      · the head's grey mark by headMiss' rule · [그림으로 내보내기] saves a PNG — the buttons and the explanation lines under ③ ④
//      marked data-png-skip, the reading line not
//   ⑱ (§4) 설비 순위 on MODEL (its equipments — the picker's row): the basis line '기준: 데이터 세트 전체 대비 … 보이는 줄 n / N' · [이 모델만으로 보기 ▸ 모델 맞춤 보기]
//      opens 모델 맞춤 보기 on MODEL
//   ⑲ (차 a) ④ a row pressed twice → 원인 분석 opens on the low group's first equipment
//   ⑯c (REVIEW S8-25 §3 나) the picker: a 'B 이하 %' column = the server's bad_b per model · 'top − bottom' a bar with its number
//      at the bar's end · the table 50 ~ 60 % of the window's width (the 560 px floor in a narrow one)
//   ⑳ (S8-25 §3 나) the head's numbers (and the grey 'after · 어긋남' mark) ≥ 20 px bold · their words 12 px under them
//   ㉑ (S8-25 §3 나) ④ no row strong → one top line '이 두 무리 사이에 더 많이 나온 현상 없음', no row saying '낮은 무리에 더 많지
//      않음' · else no top line and each faint row says it
//   (S8-25 §2 ⑤ — no data set: the picker's one line '데이터 세트를 먼저 여세요' — not reachable here: the page always has one;
//    the vitest pickState holds it)
//   ⑫ no page error
//   (the switch MODELFIT: a module constant read when the kinds are built — no runtime way to turn it off; not checked here)
// Pictures (outDir): MF_modelfit_d1920.png (dark · 1920 × 1440 · the whole window) · MF_modelfit_1366.png (light · 1366 × 768) ·
//   env SHOT3D=1: MF_modelfit_3d_d1920.png (⑨b's two 3D windows).
// Usage: NODE_PATH=frontend/node_modules node scripts/modelfit_check.cjs [base] [outDir]
//   env: UI_PORT (default 5195 — base http://127.0.0.1:UI_PORT) · MODEL (CM09) · EQ (an equipment of MODEL, default EQ029) ·
//        EQ2 (an equipment of two models — EQ018) · EQ5 (an equipment of five or more — EQ062) · LOUD_EQ · LOUD_MODEL (EQ112 · CM01)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const UI_PORT = process.env.UI_PORT || '5195';
const BASE = process.argv[2] || `http://127.0.0.1:${UI_PORT}`, OUT = process.argv[3] || null;
const MODEL = process.env.MODEL || 'CM09', EQ = process.env.EQ || 'EQ029', EQ2 = process.env.EQ2 || 'EQ018', EQ5 = process.env.EQ5 || 'EQ062';
const LOUD_EQ = process.env.LOUD_EQ || 'EQ112', LOUD_MODEL = process.env.LOUD_MODEL || 'CM01';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 500)}`); };
const near = (a, b, e = 0.001) => a != null && b != null && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Math.abs(Number(a) - Number(b)) <= e;
const pct1 = (v) => (v == null ? '—' : `${Math.round(v * 10) / 10}`);

async function startOff(p) { if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); } }
async function theme(p, want) { if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== want) { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(500); } }
async function unpick(p) { await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300); }
/** The explorer filtered to `eq`, its rows unfolded; returns { eqRow, modelRow(model) }. */
async function showEq(p, eq) {
  await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(700);
  const e1 = p.locator('[role=treeitem][aria-level="1"]').first();
  if ((await e1.getAttribute('aria-expanded')) === 'false') { await e1.locator('.core-fold').click(); await p.waitForTimeout(500); }
  const e2 = p.locator('[role=treeitem][aria-level="2"]', { hasText: eq }).first();
  if ((await e2.getAttribute('aria-expanded')) !== 'true') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
  return { eqRow: e2, modelRow: (m) => p.locator('[role=treeitem][aria-level="3"]', { hasText: m }).first() };
}
async function pickModel(p, eq, model) { const r = (await showEq(p, eq)).modelRow(model); await r.click(); await p.waitForTimeout(700); return r; }
/** A right press on `loc` → the quick menu's top lines and the lines under each sub-menu line. */
async function menuOf(p, loc, at) {
  if (at) await p.mouse.click(at.x, at.y, { button: 'right' }); else { await loc.scrollIntoViewIfNeeded(); await loc.click({ button: 'right' }); }
  await p.waitForTimeout(450);
  const q = '[data-testid=quick-menu]';
  const shown = await p.locator(q).count();
  const top = shown ? await p.locator(`${q} [data-cmd]`).evaluateAll((l) => l.filter((e) => !e.closest('.core-submenu')).map((e) => ({ id: e.getAttribute('data-cmd'), off: e.getAttribute('aria-disabled') === 'true' }))) : [];
  const sub = {};
  for (const h of top.filter((x) => /^open\.in\.|^open\.other$|^pass$|^own$|^pick$|^edit$|^win$|^page$/.test(x.id))) {
    await p.locator(`${q} [data-cmd="${h.id}"]`).first().dispatchEvent('click'); await p.waitForTimeout(300);
    sub[h.id] = await p.locator(`${q} .core-submenu [data-cmd]`).evaluateAll((l) => l.map((e) => ({ id: e.getAttribute('data-cmd'), off: e.getAttribute('aria-disabled') === 'true' })));
  }
  const head = ((await p.locator('.core-menu-head').first().textContent().catch(() => '')) ?? '').trim();
  for (let i = 0; i < 3 && (await p.locator(q).count()); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
  const all = [...top, ...Object.values(sub).flat()];
  return { shown, head, top, sub, ids: all.map((x) => x.id) };
}
/** The ribbon's open line: { off, why }. */
async function ribbonLine(p) {
  await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(250);
  const b = p.locator('.core-ribbon [data-cmd="open.modelfit"]').first();
  return { has: await b.count(), off: (await b.getAttribute('aria-disabled').catch(() => null)) === 'true', why: (await b.getAttribute('data-tip-off').catch(() => null)) ?? '' };
}
async function openModelfit(p) {
  await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(150);
  await p.locator('.core-ribbon [data-cmd="open.modelfit"]').first().click();
  const body = p.getByTestId('modelfit-body').last(); await body.waitFor({ timeout: 60000 });
  await p.waitForFunction(() => { const e = [...document.querySelectorAll('[data-testid=modelfit-body]')].pop(); return e && !['wait', 'none'].includes(e.getAttribute('data-state') ?? ''); }, null, { timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(800);
  return body;
}
async function detailTab(p, id) {
  if (!(await p.locator(`[role=tab][id=dtab-${id}]`).count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500); }
  await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(600);
}
const explorerShown = (p) => p.locator('[role=treeitem][aria-level="1"]').first().isVisible().catch(() => false);
/** The explorer folded away for a picture (its root row holds the data set's name), shown again after. */
async function withoutExplorer(p, run) {
  const was = await explorerShown(p);
  if (was) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(800); }
  // (the frame's float line — '창을 닫았습니다 [되돌리기]' after the windows closed — waited out, else set aside for the picture)
  await p.waitForFunction(() => !document.querySelector('.core-say-float'), null, { timeout: 8000 }).catch(() => {});
  await p.addStyleTag({ content: '.core-say-float { display: none !important; }' }).catch(() => {});
  try { await run(); } finally { if (was && !(await explorerShown(p))) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600); } }
}

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  // (every answer of the route: its URL · ms (responseEnd from its start) · its JSON)
  const got = [];
  p.on('requestfinished', async (r) => { const u = r.url(); if (!/\/eqview\/modelfit\?/.test(u)) return; const t = r.timing();
    let j = null; try { j = await (await r.response()).json(); } catch { /* */ } got.push({ u, ms: t.responseEnd >= 0 ? Math.round(t.responseEnd) : null, at: Date.now(), j }); });
  const lastOf = (model) => [...got].reverse().find((x) => x.j && x.j.head && x.j.head.model === model) ?? null;
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await startOff(p); await theme(p, 'dark'); await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});

    // ① menu placement
    { const { eqRow, modelRow } = await showEq(p, EQ);
      const mRow = modelRow(MODEL); await mRow.click(); await p.waitForTimeout(500);
      const mm = await menuOf(p, mRow), inEq = (mm.sub['open.in.tab.eq'] ?? []).map((x) => x.id);
      await eqRow.click(); await p.waitForTimeout(500);
      const me = await menuOf(p, eqRow);
      // (a roll row: the model row unfolded)
      if ((await mRow.getAttribute('aria-expanded')) !== 'true') { await mRow.locator('.core-fold').click(); await p.waitForTimeout(600); }
      const rRow = p.locator('[role=treeitem][aria-level="4"]').first(); await rRow.click(); await p.waitForTimeout(500);
      const mr = await menuOf(p, rRow);
      // (a bar's menu: the roll's bars picked, a Bar window opened, a right press in its body)
      await rollToBars(p);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barindex"]').first().click();
      const bb0 = p.getByTestId('barindex-body').first(); await bb0.waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
      const bx = await bb0.boundingBox();
      const mb = await menuOf(p, null, { x: bx.x + bx.width * 0.5, y: bx.y + bx.height * 0.5 });
      check(`① menus: model row 설비 분석 ▸ has it ${inEq.includes('open.modelfit')} (${inEq.length} lines) · equipment row ${me.ids.includes('open.modelfit') ? 'HAS' : 'no'} · roll row ${mr.ids.includes('open.modelfit') ? 'HAS' : 'no'} · bar ("${mb.head.slice(0, 24)}") ${mb.ids.includes('open.modelfit') ? 'HAS' : 'no'} — ${mb.top.length} lines (≤ 12) · lines: model ${mm.top.length} · eq ${me.top.length} · roll ${mr.top.length}`,
        mm.shown && inEq.includes('open.modelfit') && me.shown && !me.ids.includes('open.modelfit') && mr.shown && !mr.ids.includes('open.modelfit') && mb.shown && !mb.ids.includes('open.modelfit') && mb.top.length <= 12,
        { inEq, me: me.ids, mr: mr.ids, mb: mb.ids, mbTop: mb.top.length }); }
    await W.closeAll(p);

    // ② levels
    { await unpick(p); await p.getByPlaceholder('이름으로 거르기').fill(''); await p.waitForTimeout(500);
      // (nothing picked: the frame's rule for every kind — on, and the window opens empty with the frame's line, asking nothing;
      //  the level table's ✕ at D ('제품 모델을 하나 고르세요') is not reachable — the data set's row cannot be picked)
      const l0 = await ribbonLine(p), n0 = got.length;
      await p.locator('.core-ribbon [data-cmd="open.modelfit"]').first().click(); await p.waitForTimeout(1500);
      await p.getByTestId('modelfit-pick-row').first().waitFor({ timeout: 60000 }).catch(() => {});
      const e0 = { body: await p.getByTestId('modelfit-body').count(), state: await p.getByTestId('modelfit-body').last().getAttribute('data-state').catch(() => null), picker: await p.getByTestId('modelfit-picker').count(), asked: got.length - n0 };
      // ⑯ the picker: its rows = the server's (comparable most first) · a picture · a row pressed → that model drawn, the explorer's pick it
      { const srv = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id; return (await (await fetch(`/api/eqview/modelfit/models?dataset=${ds}`)).json()).rows; });
        const shown = await p.getByTestId('modelfit-pick-row').evaluateAll((l) => l.map((e) => ({ m: e.getAttribute('data-model'), j: Number(e.getAttribute('data-judge')) })));
        const sorted = shown.every((x, i) => i === 0 || shown[i - 1].j >= x.j), same = shown.length === srv.length && shown.every((x) => srv.some((r) => r.model === x.m && r.judge === x.j));
        // (S8-24b §2 ①: no stand-in unit — the head's count is not '1개' · ③ '견줄 수 있음' says the camera-marked ones it holds)
        const cnt = ((await p.locator('section.core-win[data-kind="modelfit"] .core-win-count').last().innerText().catch(() => '')) ?? '').trim();
        const jt = (await p.getByTestId('modelfit-pick-judge').first().getAttribute('title').catch(() => null)) ?? '', camSum = srv.reduce((a, r) => a + (r.judge_cam ?? 0), 0);
        const cells = await p.locator('[data-testid=modelfit-pick-row] td[data-cam]').count();
        check(`⑯b nothing picked: head count "${cnt}" (not 1) · '견줄 수 있음' tooltip "${jt}" (server Σ judge_cam ${camSum}) · cells with their own count ${cells} / ${shown.length}`,
          !cnt.startsWith('1') && jt.includes(`(카메라 의심 ${camSum} 포함)`) && srv.every((r) => typeof r.judge_cam === 'number') && cells === shown.length, { cnt, jt, camSum, cells });
        // ⑯c (S8-25 §3 나) 'B 이하 %' — a column, each cell the server's bad_b (the whole model) · 'top − bottom' a bar with its number at
        //  the bar's end (a row without a spread: '—') · the table up to 60 % of the window's width (more than the third it had)
        { const pk = await p.evaluate(() => { const w = [...document.querySelectorAll('section.core-win[data-kind="modelfit"]')].pop(); const tb = w?.querySelector('[data-testid=modelfit-pick-table]');
            const pick = w?.querySelector('[data-testid=modelfit-picker]');
            const rows = [...(w?.querySelectorAll('[data-testid=modelfit-pick-row]') ?? [])].map((r) => { const bar = r.querySelector('[data-testid=modelfit-pick-bar]'), sc = r.querySelector('[data-testid=modelfit-pick-spread]');
              const num = bar?.nextElementSibling, bb = bar?.getBoundingClientRect(), nb = num?.getBoundingClientRect();
              return { m: r.getAttribute('data-model'), bad: r.querySelector('[data-testid=modelfit-pick-bad]')?.getAttribute('data-v') ?? null, spread: sc?.getAttribute('data-v') ?? null,
                bar: !!bar, end: bb && nb ? nb.left >= bb.right - 1 && Math.abs((nb.top + nb.bottom) / 2 - (bb.top + bb.bottom) / 2) < 8 : null, txt: (sc?.textContent ?? '').trim() }; });
            return { head: w?.querySelectorAll('[data-testid=modelfit-pick-badhead]').length ?? 0, headTxt: (w?.querySelector('[data-testid=modelfit-pick-badhead]')?.textContent ?? '').trim(),
              tw: tb ? Math.round(tb.getBoundingClientRect().width) : 0, pw: pick ? Math.round(pick.getBoundingClientRect().width) : 0, rows }; });
          const badOff = pk.rows.filter((x) => { const r = srv.find((y) => y.model === x.m); return !r || (r.bad_b == null ? x.bad !== '' : !near(Number(x.bad), r.bad_b, 1e-9)); });
          const barOff = pk.rows.filter((x) => (x.spread === '' ? x.bar || x.txt !== '—' : !x.bar || x.end !== true || !x.txt.endsWith('%p')));
          const share = pk.pw ? pk.tw / pk.pw : 0;
          check(`⑯c picker: column "${pk.headTxt}" ${pk.head} · cells = server bad_b (differing ${badOff.length} / ${pk.rows.length}) · 'top − bottom' bars with the number at the end (wrong ${barOff.length}) · table ${pk.tw} px of ${pk.pw} (${Math.round(100 * share)} % — 50 ~ 61, or the 560 px floor in a narrow window)`,
            pk.head === 1 && pk.headTxt === 'B 이하 %' && pk.rows.length > 0 && srv.every((r) => 'bad_b' in r) && badOff.length === 0 && barOff.length === 0 && pk.rows.some((x) => x.bar) && ((share >= 0.5 && share <= 0.61) || (share > 0.61 && pk.tw <= 562)),
            { head: pk.head, headTxt: pk.headTxt, badOff: badOff.slice(0, 3), barOff: barOff.slice(0, 3), tw: pk.tw, pw: pk.pw }); }
        if (OUT) { await p.setViewportSize({ width: 1920, height: 1080 }); await withoutExplorer(p, async () => { await p.waitForTimeout(600); await shot(p.locator('section.core-win[data-kind="modelfit"]').last(), { path: `${OUT}/MF_modelfit_pick_d1920.png` }); }); }
        const pickRow = shown.find((x) => x.m === MODEL) ? MODEL : shown[0]?.m;
        await p.locator(`[data-testid=modelfit-pick-row][data-model="${pickRow}"]`).click();
        await p.waitForFunction((m) => { const e = [...document.querySelectorAll('[data-testid=modelfit-body]')].pop(); return e && e.getAttribute('data-model') === m && !['wait', 'none'].includes(e.getAttribute('data-state') ?? ''); }, pickRow, { timeout: 120000 }).catch(() => {});
        const drawn = await p.getByTestId('modelfit-body').last().getAttribute('data-model'), st = await p.getByTestId('modelfit-body').last().getAttribute('data-state');
        const sel = await p.locator('[role=treeitem][aria-selected="true"]').evaluateAll((l) => l.map((e) => (e.textContent ?? '').trim().slice(0, 40)));
        const want = srv.find((r) => r.model === pickRow), foot = ((await p.getByTestId('explorer-foot').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim();
        check(`⑯ nothing picked → picker (state ${e0.state} · rows ${shown.length} = server ${srv.length} · same ${same} · comparable desc ${sorted} — top ${shown.slice(0, 3).map((x) => `${x.m} ${x.j}`).join(' · ')}) · asked /eqview/modelfit ${e0.asked}× · row ${pickRow} pressed → drawn ${drawn} (${st}) · explorer foot "${foot}" (its ${want?.eqs.length} equipments × ${pickRow}) · rows shown picked ${sel.length} all ${pickRow} ${sel.length > 0 && sel.every((x) => x.includes(pickRow))}`,
          e0.body === 1 && e0.state === 'none' && e0.picker === 1 && e0.asked === 0 && shown.length > 0 && same && sorted && drawn === pickRow && st !== 'none' && foot.includes(`설비 ${want?.eqs.length}`) && sel.length > 0 && sel.every((x) => x.includes(pickRow)),
          { e0, shown: shown.slice(0, 5), srv: srv.slice(0, 3), drawn, st, foot, sel: sel.slice(0, 5) }); }
      await W.closeAll(p);
      await pickModel(p, EQ, MODEL); const l1 = await ribbonLine(p);
      const body1 = await openModelfit(p); const m1 = await body1.getAttribute('data-model'), pg1 = await p.getByTestId('modelfit-pages').count();
      await W.closeAll(p);
      const { eqRow: e2 } = await showEq(p, EQ2); await e2.click(); await p.waitForTimeout(600); const l2 = await ribbonLine(p);
      let pg2 = 0, pgText = '';
      if (!l2.off) { await openModelfit(p); pg2 = await p.getByTestId('modelfit-pages').count(); pgText = (await p.getByTestId('modelfit-pages').first().innerText().catch(() => '')).trim(); }
      await W.closeAll(p);
      const { eqRow: e5 } = await showEq(p, EQ5); await e5.click(); await p.waitForTimeout(600); const l5 = await ribbonLine(p);
      check(`② levels: nothing → ribbon ${l0.off ? 'off' : 'on'} (the frame's rule) · window: the picker ${e0.picker} (REVIEW S8-24 자 — not the frame's empty line) · asked ${e0.asked} · one model → on, opens ${m1} (pages ${pg1}) · ${EQ2} (two models) → ${l2.off ? 'off' : 'on'} · paged "${pgText}" · ${EQ5} (five +) → ${l5.off ? 'off' : 'on'} "${l5.why}"`,
        l0.has && !l0.off && e0.body === 1 && e0.picker === 1 && e0.asked === 0 && !l1.off && m1 === MODEL && pg1 === 0 && !l2.off && pg2 === 1 && l5.off && /제품 모델 \d+개/.test(l5.why), { l0, e0, l1, m1, pg1, l2, pg2, l5 });
      await W.closeAll(p); }

    // the window on MODEL
    await pickModel(p, EQ, MODEL);
    const t0 = Date.now();
    const body = await openModelfit(p);
    const win = p.locator('section.core-win[data-kind="modelfit"]').last();
    await p.waitForTimeout(1000);
    const a0 = lastOf(MODEL)?.j, firstMs = lastOf(MODEL)?.ms;
    console.log(`     first answer: ${firstMs} ms (window drawn after ${Date.now() - t0} ms) · state ${await body.getAttribute('data-state')}`);
    if (!a0) throw new Error('no /eqview/modelfit answer for ' + MODEL);

    // ③ the ranking's equipments = the server's
    { const nEq = await body.getByTestId('modelfit-eq').count(), band = body.getByTestId('modelfit-band');
      const nCannot = Number(await band.getAttribute('data-cannot')), boxCannot = await body.getByTestId('modelfit-cannot').count();
      check(`③ ranking: ${nEq} equipments + ${nCannot} folded (cannot box ${boxCannot}) = server head.n_eq ${a0.head.n_eq} (judge ${a0.head.judge} · trend ${a0.head.trend} · cannot ${a0.head.cannot})`,
        nEq + nCannot === a0.head.n_eq && (nCannot === 0 ? boxCannot === 0 : boxCannot === 1), { nEq, nCannot, head: a0.head }); }

    // ④ the first groups
    const sides = async () => body.getByTestId('modelfit-eq').evaluateAll((l) => Object.fromEntries(l.map((e) => [e.getAttribute('data-eq'), e.getAttribute('data-side')])));
    { const s = await sides(), good = Object.keys(s).filter((k) => s[k] === 'good'), low = Object.keys(s).filter((k) => s[k] === 'low');
      const loose = await body.getByTestId('modelfit-loose').count(), g = a0.groups;
      const same = (x, y) => JSON.stringify([...x].sort()) === JSON.stringify([...y].sort());
      const trendSides = ['good', 'low'].filter((sd) => (g?.[sd] ?? []).some((e) => a0.rows.find((r) => r.eq === e)?.level === 'trend'));
      check(`④ first groups: good ${good.join(',')} · low ${low.join(',')} = answer ${g?.good.join(',')} · ${g?.low.join(',')} · loose ${g?.loose} → chips '경향 포함' ${loose} (groups with a trend one ${trendSides.length})`,
        g && same(good, g.good) && same(low, g.low) && loose === trendSides.length && (loose > 0) === !!g.loose, { s, g, loose, trendSides }); }

    // picture (dark · 1920): the window as it opened
    // (1920 wide · 1440 high: the whole body — ① · ④ ③ ② · the reading line and its buttons — without scrolling, as 판 15 shows it)
    await p.setViewportSize({ width: 1920, height: 1440 }); await p.waitForTimeout(1200);
    await withoutExplorer(p, async () => { await p.waitForTimeout(800);
      // ⑬ (가 · 나) ① spans the window · the chain fills the height left · ③ ≤ 9 steps, each with a glyph
      const g = await p.evaluate(() => { const w = [...document.querySelectorAll('section.core-win[data-kind="modelfit"]')].pop(); const r = (q) => { const e = w.querySelector(q); return e ? e.getBoundingClientRect() : null; };
        const wb = w.getBoundingClientRect(), band = r('[data-testid=modelfit-band-svg]'), ch = r('[data-testid=modelfit-chainbox]'), sc = r('[data-testid=modelfit-scroll]'), bt = r('[data-testid=modelfit-buttons]');
        const steps = w.querySelectorAll('[data-testid=modelfit-step]').length, glyphs = w.querySelectorAll('[data-testid=modelfit-step] [data-testid=modelfit-step-glyph]').length;
        return { win: Math.round(wb.width), band: band ? Math.round(band.width) : 0, chainH: ch ? Math.round(ch.height) : 0, wide: w.querySelector('[data-testid=modelfit-chainbox]')?.getAttribute('data-wide'),
          gap: sc && bt ? Math.round(sc.bottom - bt.bottom) : null, steps, glyphs, col: Number(w.querySelector('[data-testid=modelfit-band]')?.getAttribute('data-col')) }; });
      check(`⑬ 1920: ① ${g.band} px of the window's ${g.win} (${Math.round((100 * g.band) / g.win)} % ≥ 90 · column ${g.col} px) · chain ${g.chainH} px high (≥ 420 · wide ${g.wide}) · left under the buttons ${g.gap} px · ③ steps ${g.steps} ≤ 9 · glyphs ${g.glyphs}`,
        g.band >= 0.9 * g.win && g.chainH >= 420 && g.wide === '1' && g.gap != null && g.gap <= 24 && g.steps > 0 && g.steps <= 9 && g.glyphs === g.steps, g);
      if (OUT) await shot(win, { path: `${OUT}/MF_modelfit_d1920.png` }); });
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(800);

    // ⑥ Σ steps = total = the head's difference
    { const fall = body.getByTestId('modelfit-fall'), sum = await fall.getAttribute('data-sum'), total = await fall.getAttribute('data-total'), diff = await body.getByTestId('modelfit-nums').getAttribute('data-diff');
      check(`⑥ waterfall Σ ${sum} = total ${total} = head diff ${diff} (0.001) · answer total ${a0.waterfall?.total}`, near(sum, total) && near(total, diff) && near(total, a0.waterfall?.total), { sum, total, diff }); }

    // ⑳ (S8-25 §3 나) the head's numbers 20 px bold (the grey 'after · 어긋남' mark too) · their words under them at 12 px
    { const hf = await body.evaluate((b) => { const px = (e) => { const s = getComputedStyle(e); return { fs: parseFloat(s.fontSize), fw: Number(s.fontWeight) || (s.fontWeight === 'bold' ? 700 : 400) }; };
        const nums = [...b.querySelectorAll('[data-testid=modelfit-num]')].map((e) => ({ ...px(e), faint: e.hasAttribute('data-faint'), y: e.getBoundingClientRect().bottom }));
        const caps = [...b.querySelectorAll('[data-testid=modelfit-num-cap]')].map((e) => ({ ...px(e), y: e.getBoundingClientRect().top }));
        const miss = b.querySelector('[data-testid=modelfit-head-miss]');
        return { nums, caps, miss: miss ? px(miss) : null }; });
      const big = hf.nums.filter((x) => !x.faint);
      const under = hf.caps.length === hf.nums.length && hf.caps.every((c, i) => c.y >= hf.nums[i].y - 1);
      check(`⑳ head numbers: ${big.length} at ${big.map((x) => `${x.fs}px/${x.fw}`).join(' · ')} (≥ 20 · bold) · miss mark ${hf.miss ? `${hf.miss.fs}px/${hf.miss.fw}` : 'none'} · words ${hf.caps.map((x) => x.fs).join(' · ')} px (12) under them ${under}`,
        big.length >= 3 && big.every((x) => x.fs >= 20 && x.fw >= 600) && (!hf.miss || (hf.miss.fs >= 20 && hf.miss.fw >= 600)) && hf.caps.length > 0 && hf.caps.every((x) => Math.abs(x.fs - 12) < 0.5) && under, hf); }

    // ⑰ (아 · S8-24b §1) the closure in four parts (capped · after · other · round — they add up to the closure) · the 'after' part a
    //   named step '등급이 정해진 뒤 더 잃음' when |after| ≥ 0.3, the grey step then closure − after (its tooltip without the 'after'
    //   part) · the head's grey mark by headMiss' rule · (차 b · S8-24b §2) [그림으로 내보내기] → a PNG, the buttons and the
    //   explanation lines under ③ ④ marked data-png-skip, the reading line not
    { const wf = a0.waterfall, pr = wf?.parts, KEYS = ['capped', 'after', 'other', 'round'];
      const prSum = pr ? KEYS.reduce((a, k) => a + (pr[k]?.d ?? 0), 0) + (pr.rest ?? 0) : null;
      const af = pr?.after && Math.abs(pr.after.d) >= 0.3 ? pr.after.d : null, grey = wf?.closure == null ? null : af != null ? wf.closure - af : wf.closure;
      const stA = body.locator('[data-testid=modelfit-step][data-kind="after"]'), nA = await stA.count(), dA = nA ? Number(await stA.getAttribute('data-d')) : null;
      const nameA = nA ? ((await stA.locator('text').allTextContents()).join(' ')) : '';
      const st = body.locator('[data-testid=modelfit-step][data-kind="closure"]'), nC = await st.count();
      const tip = (await st.getAttribute('data-tip').catch(() => null)) ?? '', title = (await st.locator('title').first().textContent().catch(() => '')) ?? '';
      const m = /^어긋남 ([+-]?[\d.]+) %p = (.*)$/.exec(tip.split('\n')[0]), bits = m ? m[2].split(' · ') : [];
      const vals = bits.map((x) => Number((/([+-]?[\d.]+)$/.exec(x) ?? [])[1]));
      const sum = vals.reduce((a, v) => a + v, 0);
      const WORDS = ['100 을 넘게 쓴 bar', '등급이 정해진 뒤 더 잃은 bar', '그 밖(우리 셈이 표보다 1 %p 넘게 낮음) bar', '반올림'];
      const named = WORDS.filter((w) => bits.some((x) => x.includes(w))).length, afterInGrey = bits.some((x) => x.includes(WORDS[1]));
      const tipOk = grey == null || Math.abs(grey) < 1e-4 ? nC === 0 : (m && bits.length >= 1 && named === bits.filter((x) => !x.startsWith('요인 합')).length && Math.abs(sum - Number(m[1])) <= 0.01
        && near(Number(m[1]), -grey, 0.006) && title === tip && (af == null || !afterInGrey));
      const stepOk = af == null ? nA === 0 : nA === 1 && near(dA, af, 1e-4) && nameA.replace(/\s+/g, ' ').includes('등급이 정해진 뒤') && nameA.includes('더 잃음');
      // (the head: '등급 뒤 더 잃음 x %p' past 0.5 · '어긋남 y %p' for what is left past 0.5 — modelfit.ts headMiss)
      const hm = ((await body.getByTestId('modelfit-head-miss').innerText().catch(() => '')) ?? '').trim();
      const ha = pr?.after && Math.abs(pr.after.d) > 0.5 ? pr.after.d : null, hr = wf?.closure == null ? null : ha != null ? wf.closure - ha : wf.closure;
      const headOk = (ha == null ? !hm.includes('등급 뒤 더 잃음') : hm.includes(`등급 뒤 더 잃음 ${(Math.round(ha * 100) / 100).toFixed(2)} %p`)) && (hr != null && Math.abs(hr) > 0.5 ? hm.includes('어긋남') : !hm.includes('어긋남'));
      // (the picture: the buttons and the explanation lines left out — the reading line kept)
      const skip = await body.evaluate((b) => ({ row: b.querySelector('[data-testid=modelfit-buttons]')?.hasAttribute('data-png-skip') ?? null, gos: b.querySelector('[data-testid=modelfit-gos]')?.hasAttribute('data-png-skip') ?? null,
        read: !!b.querySelector('[data-testid=modelfit-read]')?.closest('[data-png-skip]'), foot: b.querySelector('[data-testid=modelfit-fall-foot]')?.hasAttribute('data-png-skip') ?? null,
        ph: [...b.querySelectorAll('[data-testid=modelfit-ph-legend], [data-testid=modelfit-ph-later]')].map((e) => e.hasAttribute('data-png-skip')) }));
      const skipOk = skip.row === false && skip.gos === true && !skip.read && skip.foot === true && skip.ph.every(Boolean);
      let file = null;
      try { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), body.getByTestId('modelfit-png').click()]); file = dl.suggestedFilename(); if (OUT) await dl.saveAs(`${OUT}/MF_modelfit_export.png`); } catch (e) { file = `none (${String(e).slice(0, 60)})`; }
      check(`⑰ server parts ${pr ? KEYS.map((k) => `${k} ${pr[k]?.n}/${pr[k]?.d}`).join(' · ') + ` rest ${pr.rest}` : 'none'} Σ ${prSum?.toFixed(4)} = closure ${wf?.closure} · 'after' step ${nA} (d ${dA} · want ${af} · "${nameA}") · grey "${tip.split('\n')[0]}" — parts ${bits.length} (named ${named}) Σ ${sum.toFixed(2)} = ${m?.[1]} (want −(closure − after) ${grey == null ? '—' : (-grey).toFixed(3)}) · <title> the same ${title === tip} · head "${hm}" · png skip ${JSON.stringify(skip)} · [그림으로 내보내기] → ${file}`,
        pr && Object.keys(pr).sort().join(',') === 'after,capped,other,rest,round' && near(prSum, wf.closure, 0.002) && tipOk && stepOk && headOk && skipOk && /^모델맞춤_.*\.png$/.test(file ?? ''),
        { tip, bits, sum, pr, af, grey, nA, dA, nameA, hm, skip, file }); }

    // ⑦ ②'s B-or-worse line · each equipment's
    { const line = (await body.getByTestId('modelfit-badline').textContent()).trim(), want = `B 이하 ${pct1(a0.margins?.good?.bad_b)} % → ${pct1(a0.margins?.low?.bad_b)} %`;
      const per = await body.getByTestId('modelfit-badb').evaluateAll((l) => l.map((e) => ({ eq: e.closest('[data-testid=modelfit-eq]')?.getAttribute('data-eq'), v: Number(e.getAttribute('data-v')) })));
      const bad = per.filter((x) => { const r = a0.rows.find((y) => y.eq === x.eq); return !r || Math.abs(r.bad_b - x.v) > 1e-9; });
      check(`⑦ ② line "${line}" = answer "${want}" · per equipment 'B 이하' ${per.length} = ranking (differing ${bad.length})`, line === want && per.length > 0 && bad.length === 0, { line, want, bad }); }

    // ㉑ (S8-25 §3 나) ④: no row strong → one line at the top '이 두 무리 사이에 더 많이 나온 현상 없음' and no row says
    //   '낮은 무리에 더 많지 않음' (all faint) · some strong → no top line, the faint rows say it each
    { const ph = await body.evaluate((b) => ({ rows: [...b.querySelectorAll('[data-testid=modelfit-ph-row]')].map((r) => ({ k: r.getAttribute('data-key'), strong: r.getAttribute('data-strong') === '1',
        op: Number(getComputedStyle(r).opacity), said: (r.querySelector('[data-testid=modelfit-ph-notmore]')?.textContent ?? '').trim() })),
        top: [...b.querySelectorAll('[data-testid=modelfit-ph-none]')].map((e) => (e.textContent ?? '').trim()) }));
      const none = ph.rows.length > 0 && ph.rows.every((r) => !r.strong);
      const ok = none ? ph.top.length === 1 && ph.top[0] === '이 두 무리 사이에 더 많이 나온 현상 없음' && ph.rows.every((r) => r.said === '' && r.op < 0.9)
        : ph.top.length === 0 && ph.rows.every((r) => (r.strong ? r.said === '' : r.said === '낮은 무리에 더 많지 않음' && r.op < 0.9));
      check(`㉑ ④ rows ${ph.rows.length} · strong ${ph.rows.filter((r) => r.strong).length} → ${none ? `one top line "${ph.top[0] ?? ''}" (${ph.top.length}) · rows saying it ${ph.rows.filter((r) => r.said).length}` : `no top line (${ph.top.length}) · faint rows each say it ${ph.rows.filter((r) => !r.strong && r.said).length} / ${ph.rows.filter((r) => !r.strong).length}`}`,
        ph.rows.length > 0 && ok, ph); }

    // ⑤ an equipment pressed → moved to the low group
    { const s0 = await sides(), g0 = a0.groups;
      const cand = Object.keys(s0).find((k) => !s0[k]) ?? g0.good.find(() => g0.good.length > 1);
      const total0 = await body.getByTestId('modelfit-fall').getAttribute('data-total');
      await body.locator(`[data-testid=modelfit-eq][data-eq="${cand}"]`).dispatchEvent('click'); await p.waitForTimeout(300);
      const pop = await body.getByTestId('modelfit-pop').count(), popEq = await body.getByTestId('modelfit-pop').getAttribute('data-eq').catch(() => null);
      await p.waitForTimeout(500); // (two presses on one equipment within 450 ms would be a double press)
      const nBefore = got.length, t1 = Date.now();
      await body.locator('[data-testid=modelfit-move][data-to="low"]').click();
      await p.waitForFunction((tot) => { const f = [...document.querySelectorAll('[data-testid=modelfit-fall]')].pop(); return f && f.getAttribute('data-total') !== tot; }, total0, { timeout: 30000 }).catch(() => {});
      const wall = Date.now() - t1;
      await p.waitForTimeout(600);
      const asked = got.slice(nBefore), last = asked[asked.length - 1];
      const s1 = await sides(), total1 = await body.getByTestId('modelfit-fall').getAttribute('data-total');
      check(`⑤ ${cand} pressed → popover ${pop} (${popEq}) → [낮은 무리로]: side '${s0[cand] ?? ''}' → '${s1[cand]}' · asked ${asked.length}× (good= ${/[?&]good=[^&]+/.test(last?.u ?? '')} · low= has it ${new RegExp(`[?&]low=[^&]*${cand}`).test(decodeURIComponent(last?.u ?? ''))}) · total ${total0} → ${total1} · answer ${last?.ms} ms (drawn after ${wall} ms) ≤ 500`,
        pop === 1 && popEq === cand && s1[cand] === 'low' && last && /[?&]good=[^&]+/.test(last.u) && new RegExp(`[?&]low=[^&]*${cand}`).test(decodeURIComponent(last.u)) && total1 !== total0 && last.ms != null && last.ms <= 500,
        { cand, s0: s0[cand], s1: s1[cand], u: last?.u, ms: last?.ms, total0, total1 });
      // (the sums again after the move — ⑥ holds for the moved groups too)
      const fall = body.getByTestId('modelfit-fall'), sum = await fall.getAttribute('data-sum'), diff = await body.getByTestId('modelfit-nums').getAttribute('data-diff');
      check(`⑥b after the move: Σ ${sum} = total ${total1} = head diff ${diff}`, near(sum, total1) && near(total1, diff), { sum, total1, diff }); }

    // ⑧ a step pressed → 선택 항목
    { const st = body.locator('[data-testid=modelfit-step][data-kind="factor"]').first(), key = await st.getAttribute('data-key');
      await st.dispatchEvent('click'); await p.waitForTimeout(800);
      await detailTab(p, 'picked');
      const f = p.getByTestId('modelfit-d-factor'), fk = await f.getAttribute('data-key').catch(() => null), ftxt = (await f.innerText().catch(() => '')).replace(/\s+/g, ' ');
      check(`⑧ step ${key} pressed → 선택 항목 factor ${fk} "${ftxt.slice(0, 70)}"`, key && fk === key, { key, fk }); }

    // ⑩ the detail pane's three tabs · [복사]
    { await detailTab(p, 'target'); const tt = (await p.getByTestId('modelfit-d-target').innerText().catch(() => '')).replace(/\s+/g, ' ');
      await detailTab(p, 'picked'); const tp = (await p.getByTestId('modelfit-d-picked').innerText().catch(() => '')).replace(/\s+/g, ' '), tpState = await p.getByTestId('modelfit-d-picked').getAttribute('data-state').catch(() => null);
      await detailTab(p, 'result'); const r = p.getByTestId('modelfit-d-result'), rs = await r.getAttribute('data-sum').catch(() => null), rd = await r.getAttribute('data-diff').catch(() => null), rState = await r.getAttribute('data-state').catch(() => null);
      await p.getByTestId('modelfit-copy').click(); await p.waitForTimeout(800);
      const said = (await r.innerText().catch(() => '')).includes('복사함');
      check(`⑩ detail: 대상 "${tt.slice(0, 50)}" · 선택 항목 ${tpState} (${tp.length} chars) · 결과 ${rState} Σ ${rs} = diff ${rd} · [복사] → 복사함 ${said}`,
        tt.length > 10 && tpState === 'ready' && tp.length > 10 && rState === 'ready' && near(rs, rd) && said, { tt, tp: tp.slice(0, 80), rs, rd, said }); }

    // ⑨ [대표 bar 3D 나란히] — a: the groups' first equipments as they are (on the big copy CM09's are 'split' — two shapes, no
    //  representative): the button off, why said per equipment, a press opens nothing · b: the groups moved so both firsts have a
    //  representative bar → two 3D windows side by side, each drawing its bar
    { const rep = await p.evaluate(async (m) => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
        const g = (await (await fetch(`/api/eqview/base/rep?dataset=${ds}`)).json()).groups; return Object.fromEntries(Object.entries(g).filter(([k]) => k.endsWith(`|${m}`)).map(([k, v]) => [k.split('|')[0], v.why ?? null])); }, MODEL);
      const has = (eq) => eq in rep && rep[eq] === null;
      const go = body.locator('[data-testid=modelfit-go][data-kind="bar3d"]');
      const bar3d = async () => p.evaluate(() => [...document.querySelectorAll('section.core-win[data-kind="bar3d"]')].map((e) => { const b = e.getBoundingClientRect();
        return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), head: (e.querySelector('.core-win-head')?.textContent ?? '').trim().slice(0, 60), canvas: e.querySelectorAll('canvas').length, pick: /bar 를 고르세요/.test(e.innerText ?? '') }; }));
      const ans = lastOf(MODEL)?.j, want = [ans.groups.good.find(has) ?? null, ans.groups.low.find(has) ?? null];
      let opened = false;
      { const off = await go.getAttribute('aria-disabled'), why = (await go.getAttribute('data-off')) ?? '', eqs = (await go.getAttribute('data-eqs')) ?? '', tip = (await go.getAttribute('title')) ?? '';
        const lacking = ['good', 'low'].filter((sd, i) => !want[i]);
        let n = 0, ws = [];
        if (off === 'true') { await go.dispatchEvent('click'); await p.waitForTimeout(2500); n = (await W.wins(p)).filter((x) => x.kind === 'bar3d').length; }
        else { await go.click(); await p.waitForFunction(() => document.querySelectorAll('section.core-win[data-kind="bar3d"]').length >= 2, null, { timeout: 30000 }).catch(() => {});
          await p.waitForFunction(() => [...document.querySelectorAll('section.core-win[data-kind="bar3d"]')].every((e) => e.querySelector('canvas')), null, { timeout: 60000 }).catch(() => {});
          await p.waitForTimeout(4000); ws = await bar3d(); n = ws.length; opened = true; }
        const side = ws.length === 2 && Math.abs(ws[0].y - ws[1].y) < 40 && Math.abs(ws[0].x - ws[1].x) > 100;
        check(`⑨a groups ${ans.groups.good.join(',')} / ${ans.groups.low.join(',')} (rep: ${[...ans.groups.good, ...ans.groups.low].map((e) => `${e} ${rep[e] ?? 'bar'}`).join(' · ')}) → the firsts with one ${want.map((e) => e ?? '—').join(' · ')} · button ${off === 'true' ? `off "${why.slice(0, 90)}"` : `on — eqs ${eqs} · tip "${tip.slice(0, 60)}"`} → bar3d ${n}${opened ? ` side by side ${side} · each ${ws.map((w) => (w.pick ? "'bar 를 고르세요'" : w.canvas ? 'draws' : 'nothing')).join(' | ')}` : ''}`,
          lacking.length ? off === 'true' && /대표 bar 없음|대표를 아직/.test(why) && n === 0
            : off !== 'true' && eqs === want.join(',') && tip.includes(want[0]) && tip.includes(want[1]) && n === 2 && side && ws.every((w) => !w.pick && w.canvas >= 1), { off, why, eqs, tip, want, ws, rep }); }
      if (opened) { if (OUT && process.env.SHOT3D) await withoutExplorer(p, async () => { await shot(p, { path: `${OUT}/MF_modelfit_3d_d1920.png` }); }); }
      // b: the firsts made ones with a representative — the cannot-fold opened, one each moved in, the others moved out
      const withRep = Object.keys(rep).filter(has);
      if (!opened && withRep.length >= 2) {
        if (await body.getByTestId('modelfit-cannot').count()) { await body.getByTestId('modelfit-cannot').dispatchEvent('click'); await p.waitForTimeout(500); }
        const moveTo = async (eq, to) => { const t0 = await body.getByTestId('modelfit-fall').getAttribute('data-total').catch(() => null);
          await body.locator(`[data-testid=modelfit-eq][data-eq="${eq}"]`).dispatchEvent('click'); await p.waitForTimeout(300);
          await body.locator('[data-testid=modelfit-move][data-to="' + to + '"]').click(); await p.waitForTimeout(600);
          await p.waitForFunction((tot) => { const f = [...document.querySelectorAll('[data-testid=modelfit-fall]')].pop(); return !f || f.getAttribute('data-total') !== tot; }, t0, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400); };
        let s = await sides(); const [gEq, lEq] = s[withRep[1]] === 'good' || s[withRep[0]] === 'low' ? [withRep[1], withRep[0]] : [withRep[0], withRep[1]];
        if (s[gEq] !== 'good') await moveTo(gEq, 'good'); if (s[lEq] !== 'low') await moveTo(lEq, 'low');
        // (the others left in their groups: a first without a representative is passed over — the button takes the first WITH one)
        const a2 = lastOf(MODEL)?.j, f2 = [a2?.groups?.good.find(has) ?? null, a2?.groups?.low.find(has) ?? null], off2 = await go.getAttribute('aria-disabled');
        const eqs2 = (await go.getAttribute('data-eqs')) ?? '', skipped = [a2?.groups?.good[0], a2?.groups?.low[0]].filter((e, i) => e !== f2[i]);
        await go.click();
        await p.waitForFunction(() => document.querySelectorAll('section.core-win[data-kind="bar3d"]').length >= 2, null, { timeout: 30000 }).catch(() => {});
        await p.waitForFunction(() => [...document.querySelectorAll('section.core-win[data-kind="bar3d"]')].every((e) => e.querySelector('canvas')), null, { timeout: 60000 }).catch(() => {});
        await p.waitForTimeout(4000);
        const ws = await bar3d(), side = ws.length === 2 && Math.abs(ws[0].y - ws[1].y) < 40 && Math.abs(ws[0].x - ws[1].x) > 100;
        console.log(`     ⑨b 3D windows: ${JSON.stringify(ws)}`);
        if (OUT && process.env.SHOT3D) await withoutExplorer(p, async () => { await shot(p, { path: `${OUT}/MF_modelfit_3d_d1920.png` }); });
        check(`⑨b groups moved ${a2?.groups?.good.join(',')} / ${a2?.groups?.low.join(',')} → the firsts with a representative ${f2.join(' · ')} (passed over ${skipped.join(',') || 'none'}) · button ${off2 === 'true' ? 'off' : 'on'} eqs ${eqs2} → bar3d ${ws.length} side by side ${side} · each: ${ws.map((w) => (w.pick ? "'bar 를 고르세요'" : w.canvas ? `draws (canvas ${w.canvas}) "${w.head}"` : 'nothing')).join(' | ')}`,
          f2[0] && f2[1] && eqs2 === f2.join(',') && off2 !== 'true' && ws.length === 2 && ws[0].head.includes(f2[0]) && ws[1].head.includes(f2[1]) && side && ws.every((w) => !w.pick && w.canvas >= 1), { f2, gEq, lEq, off2, ws });
      } else console.log(opened ? '     ⑨b not needed — ⑨a opened the two 3D windows' : `     ⑨b skipped: ${MODEL} has ${withRep.length} equipment with a representative bar`);
    }
    for (const x of (await W.wins(p)).filter((w) => w.kind === 'bar3d')) { const s = await W.show(p, x.id).catch(() => null); if (s) await s.locator('[data-cmd="win.close"]').first().click().catch(() => {}); await p.waitForTimeout(200); }

    // ⑪ a loud closure (CM01 on the big copy)
    { await W.closeAll(p); await pickModel(p, LOUD_EQ, LOUD_MODEL);
      const bl = await openModelfit(p); await p.waitForTimeout(800);
      const a = lastOf(LOUD_MODEL)?.j, wf = a?.waterfall, loud = await bl.getByTestId('modelfit-loud').count(), txt = (await bl.getByTestId('modelfit-loud').innerText().catch(() => '')).trim();
      // (사: the chip '경향 포함' by each group holding a trend one — CM01's groups are loose on the big copy)
      const chips = await bl.getByTestId('modelfit-loose').evaluateAll((l) => l.map((e) => e.getAttribute('data-side')));
      const tw = ['good', 'low'].filter((sd) => (a?.groups?.[sd] ?? []).some((e) => a.rows.find((r) => r.eq === e)?.level === 'trend'));
      if (OUT && process.env.SHOTLOOSE) await shot(bl.getByTestId('modelfit-band'), { path: `${OUT}/MF_modelfit_loose_band.png` });
      check(`⑪ ${LOUD_MODEL}: closure ${wf?.closure} (loud ${wf?.loud}) → modelfit-loud ${loud} "${txt}" · loose ${a?.groups?.loose} → chips ${chips.join(',') || 'none'} = groups with a trend one ${tw.join(',') || 'none'}`,
        wf && wf.loud === true && Math.abs(wf.closure) > 0.5 && loud === 1 && chips.join(',') === tw.join(','), { closure: wf?.closure, loud, chips, tw }); }

    // ⑮ (사) a model with exactly three comparable, non-camera equipments → one-and-one groups (found through the API)
    { const found = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
        const q = await (await fetch(`/api/eqview/quality?dataset=${ds}`)).json(); const models = (q.map?.cols ?? []).map((c) => c.id);
        for (const m of models) { const a = await (await fetch(`/api/eqview/modelfit?dataset=${ds}&model=${encodeURIComponent(m)}`)).json();
          const j = (a.rows ?? []).filter((r) => r.level === 'judge' && !r.cam).map((r) => r.eq);
          if (j.length === 3) return { m, j, g: a.groups, n: models.length }; }
        return { m: null, n: models.length }; });
      if (!found.m) console.log(`     ⑮ skipped: none of the ${found.n} models has exactly three comparable equipments`);
      else check(`⑮ ${found.m}: comparable ${found.j.join(',')} → groups ${found.g?.good.join(',')} / ${found.g?.low.join(',')} (one each — the top · the bottom) · loose ${found.g?.loose}`,
        found.g && found.g.good.length === 1 && found.g.low.length === 1 && found.g.good[0] === found.j[0] && found.g.low[0] === found.j[2] && !found.g.loose, found); }

    // ⑲ (차 a) ④ a row pressed twice → 원인 분석 on the low group's first equipment
    { await W.closeAll(p); await pickModel(p, EQ, MODEL); const bm = await openModelfit(p); await p.waitForTimeout(800);
      const a = lastOf(MODEL)?.j, low0 = a?.groups?.low[0];
      const row = bm.locator('[data-testid=modelfit-ph-row]').first(), ph = await row.getAttribute('data-key');
      await row.dblclick(); await p.waitForTimeout(1500);
      await p.locator('section.core-win[data-kind="causean"]').first().waitFor({ timeout: 30000 }).catch(() => {});
      await p.waitForTimeout(3000);
      const cw = await p.evaluate(() => { const w = [...document.querySelectorAll('section.core-win[data-kind="causean"]')].pop(); const b = w?.querySelector('[data-testid=cause-body]');
        return w ? { eq: b?.getAttribute('data-eq') ?? null, models: b?.getAttribute('data-models') ?? null, fam: w.querySelector('[data-testid=cause-carried]')?.getAttribute('data-fam') ?? null, head: (w.querySelector('.core-win-head')?.textContent ?? '').trim().slice(0, 50) } : null; });
      check(`⑲ ④ row ${ph} pressed twice → 원인 분석 ${cw ? `open on ${cw.eq} (models ${cw.models} · carried ${cw.fam ?? 'none'}) "${cw.head}"` : 'not open'} = the low group's first ${low0} × ${MODEL}`,
        cw && cw.eq === low0 && (cw.head.includes(low0) || cw.eq === low0), { cw, low0, ph }); }

    // ⑱ (§4) 설비 순위 on EQ × MODEL: the basis line and the way to 모델 맞춤 보기
    //  (설비 순위 opens at P — one model across its equipments (an equipment × model is ↑, through 넘기기): the model picked through
    //   the picker's row — every equipment × MODEL)
    { await W.closeAll(p); await unpick(p); await p.getByPlaceholder('이름으로 거르기').fill(''); await p.waitForTimeout(500);
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(250);
      await p.locator('.core-ribbon [data-cmd="open.modelfit"]').first().click();
      await p.locator(`[data-testid=modelfit-pick-row][data-model="${MODEL}"]`).click({ timeout: 60000 }); await p.waitForTimeout(1500);
      await W.closeAll(p);
      // (a press on the tab already shown folds the ribbon — another tab first)
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(250);
      await p.locator('.core-ribbon [data-cmd="open.eqrank"]').first().click();
      const er = p.getByTestId('eqrank-body').last(); await er.waitFor({ timeout: 60000 });
      await p.getByTestId('eqrank-panel').last().waitFor({ timeout: 120000 }).catch(() => {}); await p.waitForTimeout(800);
      const basis = ((await p.getByTestId('eqrank-basis').last().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim(), bm = await p.getByTestId('eqrank-basis').last().getAttribute('data-model').catch(() => null);
      const link = p.getByTestId('eqrank-to-modelfit').last(), has = await link.count();
      let drawn = null;
      if (has) { await link.click(); await p.getByTestId('modelfit-body').last().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500); drawn = await p.getByTestId('modelfit-body').last().getAttribute('data-model').catch(() => null); }
      check(`⑱ 설비 순위 head "${basis}" (model ${bm}) · [이 모델만으로 보기 ▸ 모델 맞춤 보기] ${has} → 모델 맞춤 보기 on ${drawn}`,
        /^기준: 데이터 세트 전체 대비\(모델 섞임을 뺀 설비 효과\) · 보이는 줄 \d+ \/ \d+/.test(basis) && !/보이는 줄 0 \/ 0/.test(basis) && bm === MODEL && has === 1 && drawn === MODEL, { basis, bm, has, drawn }); }

    // ⑭ (마) light · 1366: MODEL again — ③ above ④ · picture
    { await W.closeAll(p); await p.setViewportSize({ width: 1366, height: 768 }); await theme(p, 'light');
      await pickModel(p, EQ, MODEL); await openModelfit(p); await p.waitForTimeout(1500);
      await withoutExplorer(p, async () => { await p.waitForTimeout(800);
        const o = await p.evaluate(() => { const w = [...document.querySelectorAll('section.core-win[data-kind="modelfit"]')].pop(); const y = (q) => w.querySelector(q)?.getBoundingClientRect().top ?? null;
          return { fall: y('[data-testid=modelfit-fall]'), ph: y('[data-testid=modelfit-ph]'), wide: w.querySelector('[data-testid=modelfit-chainbox]')?.getAttribute('data-wide') }; });
        check(`⑭ 1366: ③ at y ${Math.round(o.fall)} · ④ at y ${Math.round(o.ph)} → ③ above ④ (narrow ${o.wide === '0'})`, o.fall != null && o.ph != null && o.fall < o.ph && o.wide === '0', o);
        if (OUT) await shot(p.locator('section.core-win[data-kind="modelfit"]').last(), { path: `${OUT}/MF_modelfit_1366.png` }); });
      await p.setViewportSize({ width: 1920, height: 1080 }); await theme(p, 'dark'); }
    console.log(`     answer times (ms): ${got.map((x) => x.ms).join(' · ')}`);
    console.log('     switch MODELFIT: a module constant (baro/modelfit.ts) read when the kinds are built — no runtime way to turn it off; skipped');
  } catch (e) { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }).catch(() => {}); errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('⑫ no page error', errors.length === 0, errors);
  await b.close();
  const n = res.filter((r) => r.ok).length;
  console.log(`ok ${n} / ${res.length}`);
  process.exit(res.length >= 16 && res.every((r) => r.ok) ? 0 : 1);
})();
