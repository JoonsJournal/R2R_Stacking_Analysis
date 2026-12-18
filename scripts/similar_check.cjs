// rc9 '비슷한 것 찾기 (시험)' (S8_rc9_step0_similar §0 ~ §5) — the window from 설비 분석 › 비교 for one equipment × model:
//   ① the head has the '시험' mark · the base missing → the [만들기] line, pressed → polled until drawn
//   ② [이상 bar]: the head's numbers · the band (roll borders · stop dotted lines) · the far table 20 rows (or all, under 20)
//   ③ a point pressed → the window's bar (overlay · far row marked) and the app's pick follow (the detail pane's '대상' says it)
//   ④ the overlay: eight small pictures · FP1 only + X → the answer asked again (the request has cams=1000 · axes=x) — the order may change
//   ⑤ '설비 × 모델 기준' → the numbers change
//   ⑥ [찾기]: the table (times · r · size) · rows pressed → blue in the common shape (3 at most — the 4th drops the first) · [3D] → the bar
//   ⑦ [모양의 관리도]: points · the limit line or '롤이 적어 금 없음' · the rolls outside in a table (= data-out) · a point → that roll picked
//   ⑧ answer times: /eqview/similar/odd ≤ 300 ms (base present) · /eqview/similar/near ≤ 500 ms — each fetch printed
//   ⑨ 실험 후보 (eqcand): the forest rows' data-v · lo · hi = the table's numbers
//   ⑩ 영향 보기 (impact) → the detail pane's '결과' band: its counts = the table's ● ◐ ○ — counts · a state pressed → only its rows · again → all
// Pictures (outDir): the three tabs at 1920 · 1366.
// Usage: node scripts/similar_check.cjs <base> [outDir]
//   env: EQ · MODEL (default: the explorer's first equipment × its first model) · MAKE_S (the longest wait for [만들기], s — default 1800)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
let EQ = process.env.EQ || '', MODEL = process.env.MODEL || '';
const MAKE_S = Number(process.env.MAKE_S || 1800);
// (night 1218: the explorer's first group may have a split own shape (EQ001 · CM03 on the big copy — agree 52 %) — [찾기] then rightly
//  has no rows and ⑥ ~ ⑦ test nothing. Not told a group: ask the server for the first equipment × model whose own shape stands and
//  has neighbours — the models in the picker's order (GET /eqview/modelfit/models), their equipments in order · at most 40 asks.)
async function readyGroup() {
  const j = async (u) => { const r = await fetch(`${BASE}/api${u}`); return r.ok ? r.json() : null; };
  const ds = ((await j('/datasets')) || []).find((d) => d.default) || ((await j('/datasets')) || [])[0];
  if (!ds) return null;
  const q = `dataset=${encodeURIComponent(ds.id)}`, ms = (await j(`/eqview/modelfit/models?${q}`))?.rows || [];
  let n = 0;
  for (const m of ms) for (const e of m.eqs || []) {
    if (++n > 40) return null;
    const a = await j(`/eqview/similar/near?eq=${encodeURIComponent(e)}&model=${encodeURIComponent(m.model)}&cams=1111&axes=xy&cross=0&${q}`);
    if (a && a.state === 'ready' && a.me && !a.me.why && (a.near || []).length >= 1) return { eq: e, model: m.model };
  }
  return null;
}
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const BLUE = '#1F5FBF';
const mid = (l) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] : null);

async function startOff(p) { if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); } }
async function pickModel(p, eq = EQ, model = MODEL) {
  await p.getByPlaceholder('이름으로 거르기').fill(eq ?? ''); await p.waitForTimeout(700);
  const e1 = p.locator('[role=treeitem][aria-level="1"]').first(); // (⑨ pressed the data set's row — it may have folded it)
  if ((await e1.getAttribute('aria-expanded')) === 'false') { await e1.locator('.core-fold').click(); await p.waitForTimeout(500); }
  const e2 = p.locator('[role=treeitem][aria-level="2"]').first();
  if ((await e2.getAttribute('aria-expanded')) !== 'true') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
  const rows = p.locator('[role=treeitem][aria-level="3"]'), row = (model ? rows.filter({ hasText: model }) : rows).first();
  await row.click(); await p.waitForTimeout(700);
  return (await row.innerText()).split('\n')[0].trim();
}
async function detailTab(p, id) {
  if (!(await p.locator(`[role=tab][id=dtab-${id}]`).count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500); }
  await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(600);
}
const detailText = async (p) => ((await p.locator('.core-detail, [data-area="detail"]').first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ');

(async () => {
  // (S8-27 ②: not told a group and none found within 40 asks — nothing to test: a skip, not a failure)
  if (!EQ) {
    const g = await readyGroup().catch(() => null);
    if (!g) { console.log('skip 시험할 묶음 없음 — 제 공통 모양이 서고 이웃이 있는 설비 × 모델을 40 번 안에 찾지 못함'); process.exit(75); } // (night: exit 75 = skipped with the reason — S7-132)
    EQ = g.eq; MODEL = g.model; console.log(`(group: ${EQ} · ${MODEL} — the first whose own shape stands and has neighbours)`);
  }
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  // (the answer times: every finished request of the similar routes — its URL and responseEnd, ms from its start)
  const fetched = [];
  p.on('requestfinished', (r) => { const u = r.url(); if (!/\/eqview\/(similar|base)\//.test(u)) return; const t = r.timing(); fetched.push({ u, ms: t.responseEnd >= 0 ? Math.round(t.responseEnd) : null, at: Date.now() }); });
  const of = (route, since = 0) => fetched.filter((x) => x.u.includes(route) && x.at >= since);
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await startOff(p); await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    const modelName = await pickModel(p, EQ, MODEL);
    // ① open · the '시험' mark · the base
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(150);
    await p.locator('.core-ribbon [data-cmd="open.similar"]').first().click();
    const body = p.getByTestId('similar-body').last(); await body.waitFor({ timeout: 60000 });
    const win = p.locator('section.core-win[data-kind="similar"]').last();
    const odd = body.getByTestId('similar-odd');
    await p.waitForFunction(() => { const e = document.querySelector('[data-testid=similar-odd]'); return e && e.getAttribute('data-state') !== 'wait'; }, null, { timeout: 120000 });
    const mark = (await body.getByTestId('similar-trial').innerText().catch(() => '')).trim(), headWords = (await win.innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(`① '${modelName}': the '시험' mark "${mark}" · head says 시험 ${/시험 — 문턱/.test(headWords)}`, mark === '시험' && /시험/.test(headWords), { mark, head: headWords.slice(0, 200) });
    let state = await odd.getAttribute('data-state');
    if (state === 'missing') {
      const line = (await odd.innerText()).replace(/\s+/g, ' '), btn = body.getByTestId('similar-make'), has = await btn.count();
      const t0 = Date.now();
      if (has) await btn.click();
      await p.waitForFunction(() => document.querySelector('[data-testid=similar-odd]')?.getAttribute('data-state') === 'ready', null, { timeout: MAKE_S * 1000, polling: 3000 }).catch(() => {});
      state = await odd.getAttribute('data-state');
      check(`① the base missing: "${line.slice(0, 70)}" · [만들기] ${has} → ${state} after ${((Date.now() - t0) / 1000).toFixed(0)} s`, has === 1 && state === 'ready', { line, state });
    } else check(`① the base present → ${state}`, state === 'ready', { state });
    const tReady = Date.now();
    // ② the head · the band · the far table
    const head = (await body.getByTestId('similar-head').innerText()).trim();
    const nums = { bars: Number(await odd.getAttribute('data-bars')), over2: Number(await odd.getAttribute('data-over2')), over3: Number(await odd.getAttribute('data-over3')) };
    const band = body.getByTestId('similar-band');
    const bd = { n: Number(await band.getAttribute('data-n')), rolls: await band.getByTestId('similar-roll').count(), gaps: await band.getByTestId('similar-gap').count(), dots: await band.getByTestId('similar-dot').count(),
      dashed: await band.locator('[data-testid=similar-gap] line[stroke-dasharray]').count() };
    const farN = Number(await body.getByTestId('similar-far').getAttribute('data-n')), farRows = await body.getByTestId('similar-far-row').count();
    check(`② head "${head}" (bars ${nums.bars} · 2× ${nums.over2} · 3× ${nums.over3}) · band ${bd.n} bars · roll borders ${bd.rolls} · stops ${bd.gaps} (dotted ${bd.dashed}) · dots ${bd.dots} · far ${farRows} of ${farN}`,
      /\d/.test(head) && nums.bars > 0 && bd.n > 0 && bd.rolls >= 1 && bd.dashed === bd.gaps && bd.dots > 0 && farRows === Math.min(20, farN), { head, nums, bd, farN, farRows });
    if (OUT) await shot(win, { path: `${OUT}/SIM_odd_d1920.png` });
    // ③ a point pressed → the window's bar and the app's pick
    await detailTab(p, 'target');
    const before = await detailText(p);
    const row0 = body.getByTestId('similar-far-row').first(), uid = await row0.getAttribute('data-uid'), label = (await row0.locator('td').first().innerText()).trim();
    await body.locator(`[data-testid=similar-dot][data-uid="${uid}"]`).first().dispatchEvent('click'); await p.waitForTimeout(2500);
    const afterTxt = await detailText(p), cur = await body.locator('[data-testid=similar-far-row][aria-current="true"]').getAttribute('data-uid').catch(() => null);
    const ov = body.getByTestId('similar-overlay');
    await p.waitForFunction(() => document.querySelector('[data-testid=similar-overlay]')?.getAttribute('data-state') !== 'wait', null, { timeout: 60000 }).catch(() => {});
    check(`③ the far bar ${label} pressed (its dot) → row marked ${cur === uid} · overlay ${await ov.getAttribute('data-uid')} · detail '대상' changed ${before !== afterTxt} and names it ${afterTxt.includes(label) || afterTxt.includes(uid)}`,
      cur === uid && (await ov.getAttribute('data-uid')) === uid && before !== afterTxt && (afterTxt.includes(label) || afterTxt.includes(uid)), { uid, label, before: before.slice(0, 120), afterTxt: afterTxt.slice(0, 160) });
    // ④ the overlay's eight · FP1 only + X
    const sigs = await ov.getByTestId('similar-sig').count(), sigsOn = await ov.locator('[data-testid=similar-sig][data-on="1"]').count();
    const order0 = await body.getByTestId('similar-far-row').evaluateAll((l) => l.map((e) => e.getAttribute('data-uid')));
    const tCam = Date.now();
    for (const c of [2, 3, 4]) { await body.locator(`[data-testid=similar-cam][data-cam="${c}"]`).click(); await p.waitForTimeout(400); }
    await body.locator('[data-testid=similar-axis][data-axis="x"]').click();
    await p.waitForFunction(() => document.querySelector('[data-testid=similar-odd]')?.getAttribute('data-state') === 'ready', null, { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(2500);
    const asked = of('/eqview/similar/odd', tCam).map((x) => x.u), last = asked[asked.length - 1] ?? '';
    const order1 = await body.getByTestId('similar-far-row').evaluateAll((l) => l.map((e) => e.getAttribute('data-uid')));
    const sigsOn1 = await body.locator('[data-testid=similar-overlay] [data-testid=similar-sig][data-on="1"]').count();
    check(`④ overlay ${sigs} small pictures (on ${sigsOn}) · FP1 + X → asked again ${asked.length}× (last has cams=1000 ${/cams=1000/.test(last)} · axes=x ${/axes=x(&|$)/.test(last)}) · order changed ${JSON.stringify(order0) !== JSON.stringify(order1)} · overlay on ${sigsOn1}`,
      sigs === 8 && sigsOn >= 1 && asked.length >= 1 && /cams=1000/.test(last) && /axes=x(&|$)/.test(last), { sigs, asked });
    // ⑤ '설비 × 모델 기준' → the numbers change
    const far0 = (await body.getByTestId('similar-far').innerText()).replace(/\s+/g, ' '), h0 = head;
    await body.locator('[data-testid=similar-ref][data-ref="ep"]').click(); await p.waitForTimeout(1500);
    const far1 = (await body.getByTestId('similar-far').innerText()).replace(/\s+/g, ' '), h1 = (await body.getByTestId('similar-head').innerText()).trim();
    check(`⑤ '설비 × 모델 기준' → far table changed ${far0 !== far1} · head "${h1}"${bd.rolls <= 1 ? ' · (roll 1: the roll is the group — the same order is right)' : ''}`, far0 !== far1 || bd.rolls <= 1, { h0, h1 });
    await body.locator('[data-testid=similar-ref][data-ref="roll"]').click();
    for (const c of [2, 3, 4]) { await body.locator(`[data-testid=similar-cam][data-cam="${c}"]`).click(); await p.waitForTimeout(300); }
    await body.locator('[data-testid=similar-axis][data-axis="xy"]').click(); await p.waitForTimeout(1500);
    // ⑥ [찾기]
    const tNear = Date.now();
    await body.getByTestId('similar-tab-near').click();
    await p.waitForFunction(() => { const s = document.querySelector('[data-testid=similar-near]')?.getAttribute('data-state'); return s && s !== 'wait'; }, null, { timeout: 120000 }).catch(() => {});
    const near = body.getByTestId('similar-near'), nState = await near.getAttribute('data-state');
    const rows = await body.getByTestId('similar-near-row').evaluateAll((l) => l.map((e) => ({ eq: e.getAttribute('data-eq'), model: e.getAttribute('data-model'), times: e.getAttribute('data-times'), tds: e.querySelectorAll('td').length,
      r: e.querySelectorAll('td')[3]?.textContent ?? '', size: e.querySelectorAll('td')[4]?.textContent ?? '' })));
    check(`⑥ [찾기] ${nState}: ${rows.length} rows · first ${rows[0] ? `${rows[0].eq}·${rows[0].model} ${rows[0].times} · r ${rows[0].r} · size ${rows[0].size}` : '—'}`,
      nState === 'ready' && rows.length >= 1 && rows.every((x) => x.tds === 6), { nState, rows: rows.slice(0, 3) });
    // (S8-21 ⑤-b: at first the nearest three by 꼴 거리 are in blue — rows with a number, the table's first; then a 4th row pressed
    //  pushes the first out)
    await body.getByTestId('similar-shapes').waitFor({ timeout: 60000 }).catch(() => {});
    await p.waitForFunction(() => document.querySelector('[data-testid=similar-shapes]')?.getAttribute('data-state') !== 'wait', null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
    const selNow = () => body.getByTestId('similar-near-row').evaluateAll((l) => l.map((e) => Number(e.getAttribute('data-sel'))));
    const want = Math.min(3, rows.filter((x) => x.times !== '').length), s0 = await selNow();
    const others0 = Number(await body.getByTestId('similar-shapes').getAttribute('data-others').catch(() => -1));
    const floorLine = (await body.getByTestId('similar-floor').innerText().catch(() => '')).trim();
    if (OUT) await shot(win, { path: `${OUT}/SIM_near_d1920.png` });
    let s4 = null, others4 = null;
    if (rows.length >= 4) { await body.getByTestId('similar-near-row').nth(3).click(); await p.waitForTimeout(2500); s4 = await selNow(); others4 = Number(await body.getByTestId('similar-shapes').getAttribute('data-others').catch(() => -1)); }
    check(`⑥ at first the nearest ${want} in blue: ${s0.slice(0, 5).join(',')} · common shape others ${others0} · floor "${floorLine}"${s4 ? ` · the 4th pressed → ${s4.slice(0, 5).join(',')} (the first dropped) · others ${others4}` : ''}`,
      s0.slice(0, want).every((x, i) => x === i + 1) && s0.slice(want).every((x) => x === 0) && others0 === want && (!s4 || (want < 3 || (s4[0] === 0 && s4[1] === 1 && s4[2] === 2 && s4[3] === 3 && others4 === 3))), { s0, s4, others0, others4 });
    await body.locator('[data-testid=similar-shape-view][data-view="3d"]').click();
    await p.waitForFunction(() => document.querySelector('[data-testid=similar-shape3d]')?.getAttribute('data-state') === 'ready', null, { timeout: 120000 }).catch(() => {});
    const s3d = body.getByTestId('similar-shape3d'), s3dState = await s3d.getAttribute('data-state').catch(() => null), canvas = await s3d.locator('canvas').count();
    await p.waitForTimeout(1500);
    if (OUT) await shot(win, { path: `${OUT}/SIM_near_3d_d1920.png` });
    check(`⑥ [3D] → the common shape as a bar: ${s3dState} · canvas ${canvas} · layers ${await s3d.getAttribute('data-n-layers').catch(() => '')} · ×${await s3d.getAttribute('data-exag').catch(() => '')}`, s3dState === 'ready' && canvas === 1, { s3dState, canvas });
    await body.locator('[data-testid=similar-shape-view][data-view="line"]').click(); await p.waitForTimeout(300);
    // (검토 S8-20e 조건 ①: a row double-clicked opens 성분 비교 with the two groups — this window still shows the group it had)
    if (rows.length) {
      const g0 = await body.getAttribute('data-group');
      await body.getByTestId('similar-near-row').first().dblclick(); await p.waitForTimeout(2500);
      const pc = await p.locator('section.core-win[data-kind=partcmp]').count();
      const simTab = p.locator('[data-area="tabs"] [data-tab-win][data-kind="similar"]').first(); // (a hidden tab is not drawn — shown again to read its group)
      if (await simTab.count()) { await simTab.click(); await p.waitForTimeout(1500); }
      const g1 = await p.getByTestId('similar-body').last().getAttribute('data-group').catch(() => null);
      const many = (await p.getByTestId('similar-body').last().innerText().catch(() => '')).match(/묶음 \d+ 개 가운데[^\n]*/)?.[0] ?? '';
      check(`⑥b 두 번 누름 → 성분 비교 ${pc} · this window's group ${g0} → ${g1} ${many ? `· '${many.slice(0, 40)}'` : ''}`, pc >= 1 && g1 === g0, { pc, g0, g1, many });
      await p.locator('section.core-win[data-kind=partcmp] [data-cmd="win.close"]').first().click().catch(() => {}); await p.waitForTimeout(500);
    }
    // ⑦ [모양의 관리도]
    await body.getByTestId('similar-tab-chart').click();
    await p.waitForFunction(() => { const s = document.querySelector('[data-testid=similar-chart]')?.getAttribute('data-state'); return s && s !== 'wait'; }, null, { timeout: 120000 }).catch(() => {});
    const ch = body.getByTestId('similar-chart'), cState = await ch.getAttribute('data-state');
    const cv = { rolls: Number(await ch.getAttribute('data-rolls').catch(() => 0)), out: Number(await ch.getAttribute('data-out').catch(() => -1)), limit: await ch.getAttribute('data-limit').catch(() => ''),
      dots: await body.getByTestId('similar-chart-dot').count(), limitLine: await body.getByTestId('similar-chart-limit').count(), outRows: await body.getByTestId('similar-chart-out-row').count(),
      read: (await body.getByTestId('similar-chart-read').innerText().catch(() => '')).replace(/\s+/g, ' '), outBox: (await body.getByTestId('similar-chart-out').innerText().catch(() => '')).replace(/\s+/g, ' ') };
    const few = /롤이 적어 금 없음/.test(cv.read + cv.outBox);
    check(`⑦ 관리도 ${cState}: ${cv.dots} points of ${cv.rolls} rolls · limit ${cv.limit || '—'} (line ${cv.limitLine}) ${few ? "· '롤이 적어 금 없음'" : ''} · outside ${cv.out} = table ${cv.outRows} · "${cv.read.slice(0, 60)}"`, (cState === 'ready' && cv.dots >= 1 && (cv.limitLine === 1 || few) && cv.out === cv.outRows) || (cv.rolls < 2 && ['flat', 'few'].includes(cState)), cv); // (a group of one roll: nothing to chart — said, not a failure)
    if (OUT) await shot(win, { path: `${OUT}/SIM_chart_d1920.png` });
    if (cv.dots) {
      const dot = body.getByTestId('similar-chart-dot').nth(Math.floor(cv.dots / 2)), roll = await dot.getAttribute('data-roll');
      await dot.dispatchEvent('click'); await p.waitForTimeout(2500);
      const stroke = await body.locator(`[data-testid=similar-chart-dot][data-roll="${roll}"] circle`).first().getAttribute('stroke');
      const dt = await detailText(p);
      check(`⑦ a point pressed → roll ${roll} picked (ringed ${stroke === BLUE} · detail names it ${dt.includes(roll)})`, stroke === BLUE, { roll, stroke, dt: dt.slice(0, 160) });
    }
    // ⑧ answer times (base present): a fresh question each — odd with another camera set, near likewise
    { await body.getByTestId('similar-tab-odd').click(); await p.waitForTimeout(500);
      const t1 = Date.now();
      await body.locator('[data-testid=similar-cam][data-cam="4"]').click();
      await p.waitForFunction(() => document.querySelector('[data-testid=similar-odd]')?.getAttribute('data-state') === 'ready', null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
      await body.getByTestId('similar-tab-near').click();
      await p.waitForFunction(() => document.querySelector('[data-testid=similar-near]')?.getAttribute('data-state') === 'ready', null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
      await body.locator('[data-testid=similar-cam][data-cam="4"]').click(); await p.waitForTimeout(1500);
      const oddMs = of('/eqview/similar/odd', tReady).map((x) => x.ms).filter((x) => x != null), nearMs = of('/eqview/similar/near', tNear).map((x) => x.ms).filter((x) => x != null);
      const oddFresh = of('/eqview/similar/odd', t1).map((x) => x.ms).filter((x) => x != null), nearFresh = of('/eqview/similar/near', t1).map((x) => x.ms).filter((x) => x != null);
      console.log(`     odd fetches (ms, base present): ${oddMs.join(' · ')}`);
      console.log(`     near fetches (ms): ${nearMs.join(' · ')}`);
      check(`⑧ answer times: odd max ${Math.max(...oddMs)} ms (mid ${mid(oddMs)} · fresh ${oddFresh.join(',')}) ≤ 300 · near max ${Math.max(...nearMs)} ms (mid ${mid(nearMs)} · fresh ${nearFresh.join(',')}) ≤ 500`,
        oddMs.length >= 1 && nearMs.length >= 1 && Math.max(...oddMs) <= 300 && Math.max(...nearMs) <= 500, { oddMs, nearMs }); }
    // pictures at 1366
    if (OUT) {
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(800);
      for (const t of ['odd', 'near', 'chart']) { await body.getByTestId(`similar-tab-${t}`).click(); await p.waitForTimeout(2500); await shot(win, { path: `${OUT}/SIM_${t}_d1366.png` }); }
      await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(500);
    }
    // ⑨ 실험 후보: the forest = the table
    { await W.closeAll(p);
      await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
      await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
      await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400); // (the data set whole — eqcand_detail_check's way)
      await p.locator('.core-ribbon [data-cmd="open.eqcand"]').first().click();
      await p.getByTestId('eqcand-row').first().waitFor({ timeout: 180000 }); await p.getByTestId('eqcand-forest').first().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1000);
      const got = await p.evaluate(() => {
        const f = [...document.querySelectorAll('[data-testid=eqcand-forest-row]')].map((e) => ({ eq: e.getAttribute('data-equip'), v: e.getAttribute('data-v'), lo: e.getAttribute('data-lo'), hi: e.getAttribute('data-hi') }));
        const t = new Map();
        for (const r of document.querySelectorAll('[data-testid=eqcand-row]')) {
          const eq = r.getAttribute('data-equip'), ef = r.querySelector('[data-testid=eqcand-effect]');
          if (t.has(eq) || !ef) continue;
          const m = (ef.textContent || '').match(/\(\s*([-\d.]+|NaN|—|-)\s*~\s*([-\d.]+|NaN|—|-)\s*\)/);
          t.set(eq, { v: ef.getAttribute('data-v'), lo: m ? m[1] : null, hi: m ? m[2] : null });
        }
        return { f, t: Object.fromEntries(t) };
      });
      const r2 = (s) => (s === '' || s == null || Number.isNaN(Number(s)) ? null : Number(Number(s).toFixed(2)));
      const bad = got.f.filter((x) => { const y = got.t[x.eq]; return !y || Number(x.v) !== Number(y.v) || r2(x.lo) !== r2(y.lo) || r2(x.hi) !== r2(y.hi); });
      check(`⑨ 실험 후보: forest ${got.f.length} rows · table ${Object.keys(got.t).length} equipment with an effect · differing ${bad.length}`, got.f.length >= 1 && got.f.length === Object.keys(got.t).length && bad.length === 0, { bad: bad.slice(0, 4), t: Object.entries(got.t).slice(0, 3) });
      if (OUT) await shot(p.locator('section.core-win[data-kind="eqcand"]').last(), { path: `${OUT}/SIM_eqcand_forest_d1920.png` }); }
    // ⑩ 영향 보기 → the detail pane's '결과' band
    { await W.closeAll(p); await pickModel(p, process.env.IMPACT_EQ ?? '', process.env.IMPACT_MODEL ?? ''); // (the impact view's cells: a group that has them — the explorer's first unless told)
      await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.impact"]').first().click();
      await p.getByTestId('impact-cell').first().waitFor({ timeout: 180000 }); await p.waitForTimeout(1500);
      const cells = await p.getByTestId('impact-cell').evaluateAll((l) => l.map((e) => e.getAttribute('data-state')));
      const want = { 'band-big': cells.filter((s) => s === 'big').length, 'band-small': cells.filter((s) => s === 'small' || s === 'yes').length, 'band-none': cells.filter((s) => s === 'none').length, 'band-cannot': cells.filter((s) => s === 'cannot').length };
      await detailTab(p, 'result');
      const bandBox = p.getByTestId('detail-band'); await bandBox.waitFor({ timeout: 30000 }).catch(() => {}); await p.waitForTimeout(800);
      const has = await p.evaluate(() => { const e = document.querySelector('[data-testid=detail-band]'); return e ? Object.fromEntries([...e.querySelectorAll('button[data-state]')].map((x) => [x.getAttribute('data-state'), Number(x.getAttribute('data-n'))])) : null; });
      const same = !!has && Object.keys(want).every((k) => has[k] === want[k]);
      check(`⑩ 영향 보기 ${cells.length} cells (● ${want['band-big']} · ◐ ${want['band-small']} · ○ ${want['band-none']} · — ${want['band-cannot']}) = the band ${JSON.stringify(has)}`, cells.length > 0 && same, { want, has });
      const pick = Object.keys(want).find((k) => want[k] > 0 && want[k] < cells.length) ?? Object.keys(want).find((k) => want[k] > 0);
      const shown = () => p.evaluate(() => [...document.querySelectorAll('[data-testid=impact-result] li')].filter((e) => !e.hidden).length);
      const all0 = await shown();
      await bandBox.locator(`button[data-state="${pick}"]`).click(); await p.waitForTimeout(500);
      const only = await shown(), onlyAttr = await bandBox.getAttribute('data-only');
      if (OUT) await shot(p, { path: `${OUT}/SIM_impact_band_d1920.png` });
      await bandBox.locator(`button[data-state="${pick}"]`).click(); await p.waitForTimeout(500);
      const all1 = await shown();
      check(`⑩ the band's ${pick} pressed → ${only} rows shown (want ${want[pick]} · data-only ${onlyAttr}) · again → ${all1} (was ${all0})`, only === want[pick] && onlyAttr === pick && all1 === all0 && all0 === cells.length, { pick, only, all0, all1 }); }
  } catch (e) { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }).catch(() => {}); errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length >= 16 && res.every((r) => r.ok) ? 0 : 1);
})();
