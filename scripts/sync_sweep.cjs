// U-189 (검토 S7-97a §2 · docs/v070_reports/S7_동기화_대조표.md): the sync sweep — a change made (a row of the table), then every open
// window's head target · the Bar windows' bar · the explorer's pick · the status line's '지금' read and compared with what the
// level table says. First version (12/4 저녁): six rows that need no extra set-up — S05 a model picked · S06 a roll picked · S11 a
// press inside the pick (the Bar window moves · the explorer's pick stays) · S12 a press in 설비 순위 (the summary follows · the
// explorer's pick stays) · S20 another data set (the lead let go) · S22 the language there and back (the pick · the bar the same) ·
// S08b · S08c · S15 (대조표 X3 · X4 — 선택 해제 · 아래 모두 고르기 · 넘기기가 지금 묶음을 놓음).
// The rest of the table's rows join as CASES (one function each). Big copy · its rep answer: GROUP=EQ077|CM03.
// Usage: [C1=1 — the cause analysis as one page] [ONLY=S05,S11] [NOT=S42,S43] [GROUP=EQ077|CM03] node scripts/sync_sweep.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], GROUP = process.env.GROUP || 'EQ077|CM03', ONLY = (process.env.ONLY || '').split(',').filter(Boolean), NOT = (process.env.NOT || '').split(',').filter(Boolean); // (NOT: rows another copy runs — the scene copy's SCX16)
const [EQ, MODEL] = GROUP.split('|');
const [SW_EQ, SW_MODEL] = (process.env.SW_GROUP || '|').split('|'); // (the meander card's equipment × model — S35 · S36 run only when given: 12/6 the big copy's two meander rows (EQ010 · EQ088) are 1 / 2 · 1 / 5 rolls — under the cause step's half)
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };

// ── reading ──
const heads = (p) => p.locator('section.core-win').evaluateAll((es) => es.map((e) => ({ kind: e.getAttribute('data-kind'), rep: e.getAttribute('data-rep'),
  head: (e.querySelector('.core-win-head')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) })));
const barUid = (p) => p.getByTestId('barlayer-body').first().getAttribute('data-uid').catch(() => null);
const picked = (p) => p.locator('[role=treeitem][aria-selected=true]').evaluateAll((es) => es.map((e) => `${e.getAttribute('aria-level')}:${(e.textContent ?? '').trim().slice(0, 14)}`));
const nowLine = async (p) => ((await p.locator('[data-area=status]').first().textContent().catch(() => '')) ?? '').match(/지금: [^·|]*/)?.[0]?.trim() ?? '';
// ── doing ──
const start = async (p) => {
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  await W.closeAll(p); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300);
};
const unfold = async (p, lv) => { const r = p.locator(`[role=treeitem][aria-level="${lv}"]`).first(); if ((await r.getAttribute('aria-expanded').catch(() => null)) === 'false') { await r.locator('.core-fold').click(); await p.waitForTimeout(600); } };
const pickModel = async (p) => { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800); await unfold(p, 2); await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first().click(); await p.waitForTimeout(1200); };
const unfoldModel = async (p) => { const r = p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first(); if ((await r.getAttribute('aria-expanded').catch(() => null)) === 'false') { await r.locator('.core-fold').click(); await p.waitForTimeout(800); } }; // (U-195: the picked model's rolls — not the first model's)
const open = async (p, tab, kind) => { await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(200); await p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().click(); await p.waitForTimeout(2500); };
const repOf = (p) => p.evaluate(async (grp) => { const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
  return (await (await fetch(`/api/eqview/base/rep?dataset=${d}`)).json()).groups[grp] ?? null; }, GROUP);

const leadByCell = async (p) => { // (a model picked · the roll matrix · a cell pressed → the lead is that bar)
  await start(p); await pickModel(p); await open(p, 'tab.roll', 'rollmatrix'); await p.getByTestId('mx-head').first().waitFor({ timeout: 180000 }); await p.waitForTimeout(1500);
  const m = await p.evaluate(() => { const c = [...document.querySelectorAll('[data-testid=matrix-body] canvas')].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 300).sort((a, z) => z.width * z.height - a.width * a.height)[0]; return c ? { x: c.x, y: c.y, w: c.width } : null; });
  await p.mouse.click(m.x + m.w * 0.3, m.y + 10); await p.waitForTimeout(2000);
};
const noLead = async (p, name) => { const now = await nowLine(p), h = await heads(p); check(`${name}: 지금 '${now}' · 머리에 '따름:' ${h.filter((x) => /따름:/.test(x.head)).length}`, !now && h.every((x) => !/따름:/.test(x.head)), { now, h }); };

// (S7-195 B-7 · C1=1: the cause analysis as one page — a finding is shown by its tile; else the old body's tab, as before)
const toOldBody = async (p) => { // (the old body's buttons — the one page's [자세히 ▸] first when it is on)
  const body = p.getByTestId('cause-body').first();
  await Promise.race([body.locator('[data-testid=cause-found]').waitFor({ timeout: 180000 }), body.locator('[data-testid=c1]').waitFor({ timeout: 180000 })]).catch(() => {});
  if (await body.getByTestId('c1').count()) { await body.getByTestId('c1-old').first().click(); await p.waitForTimeout(800); }
};
const causeShow = async (p, body, tab, fam) => {
  await Promise.race([body.locator('[data-testid=cause-found]').waitFor({ timeout: 180000 }), body.locator('[data-testid=c1]').waitFor({ timeout: 180000 })]).catch(() => {});
  if (await body.getByTestId('c1').count()) { const t = body.locator(`[data-testid=c1-tile][data-key=${fam}]`); if (await t.count()) await t.first().click(); }
  else await body.locator(`[data-testid=cause-tab-${tab}]`).first().click().catch(() => {});
  await p.waitForTimeout(800);
};
// (U-202 · 검토 S7-163f §2-3: '돌려 보기' is the group's value — the scene copy's turned equipment (EV_EQ=SCX16): its cause card [FP ▸])
const turnOpen = async (p) => {
  const EV = process.env.EV_EQ || 'SCX16';
  await start(p); await p.getByPlaceholder('이름으로 거르기').fill(EV); await p.waitForTimeout(800);
  await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
  await open(p, 'tab.cause', 'causean'); await causeShow(p, p.getByTestId('cause-body').first(), 'camera', 'cam_flip'); await p.waitForTimeout(700);
  if (!(await p.getByTestId('cause-card-turn-fp').count())) return false;
  await p.getByTestId('cause-card-turn-fp').first().click();
  await p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 180000 }); await p.waitForTimeout(1500);
  return true;
};
const turnHead = async (p) => ({ n: await p.getByTestId('turn-head').count(), deg: await p.getByTestId('turn-head').first().getAttribute('data-deg').catch(() => null),
  cams: await p.getByTestId('turn-head').first().getAttribute('data-cams').catch(() => null), bar: await p.getByTestId('turn-bar').first().getAttribute('data-cams').catch(() => null),
  barDeg: await p.getByTestId('turn-bar').first().getAttribute('data-deg').catch(() => null), degs: await p.getByTestId('turn-bar').first().getAttribute('data-degs').catch(() => null) }); // (U-212: data-degs 'FP3:180' · data-deg only with one angle)
const turnedRows = (p) => p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart]').evaluateAll((es) => [...new Set(es.filter((e) => Number(e.getAttribute('data-turned') || 0) > 0).map((e) => e.getAttribute('data-key')))].sort());
const noTurnCard = (id) => console.log(`skip ${id} — 회전 카드가 있는 설비가 아님(EV_EQ=SCX16 · 장면 사본)`);
const CASES = {
  async S05(p) { // a model picked → the Bar window on its representative · the summary on its equipment · no lead
    await start(p); await pickModel(p); await open(p, 'tab.bar', 'barlayer'); await p.waitForTimeout(1500);
    const g = await repOf(p), u = await barUid(p), now = await nowLine(p), pk = await picked(p);
    check(`S05 모델 고름: 층 상세 ${u} = 대표 ${g?.bar?.uid} · 탐색기 고름 ${JSON.stringify(pk)} · 지금 '${now}'`, !!g?.bar && u === g.bar.uid && !now && pk.length === 1 && pk[0].startsWith('3:'), { u, g: g?.bar?.uid, now, pk });
  },
  async S06(p) { // a roll picked → the Bar window on that roll's representative (when it has one)
    await start(p); await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800); await unfold(p, 2);
    const m3 = p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first(); if ((await m3.getAttribute('aria-expanded')) === 'false') { await m3.locator('.core-fold').click(); await p.waitForTimeout(600); }
    await p.locator('[role=treeitem][aria-level="4"]').first().click(); await p.waitForTimeout(1200);
    await open(p, 'tab.bar', 'barlayer'); await p.waitForTimeout(1500);
    const g = await repOf(p), roll = ((await p.locator('[role=treeitem][aria-level="4"]').first().textContent()) ?? '').trim().slice(0, 9), u = await barUid(p);
    const want = Object.entries(g?.rolls ?? {}).find(([r]) => r.startsWith(roll.replace(/….*/, '')))?.[1]?.bar?.uid ?? null;
    check(`S06 롤 고름: 층 상세 ${u} · 그 롤의 대표 ${want ?? '(없음 — bar 를 고르세요)'}`, want ? u === want : !u, { u, want, roll });
  },
  async S06b(p) { // a roll row pressed while its model is picked (inside the pick — the current one moves): the Bar window on that roll's representative
    await start(p); await pickModel(p); await unfold(p, 3); await p.locator('[role=treeitem][aria-level="4"]').first().click(); await p.waitForTimeout(1200);
    await open(p, 'tab.bar', 'barlayer'); await p.waitForTimeout(1500);
    const g = await repOf(p), roll = ((await p.locator('[role=treeitem][aria-level="4"]').first().textContent()) ?? '').trim().slice(0, 9), u = await barUid(p);
    const want = Object.entries(g?.rolls ?? {}).find(([r]) => r.startsWith(roll.replace(/….*/, '')))?.[1]?.bar?.uid ?? null;
    check(`S06b 모델 고른 채 롤 줄 누름: 층 상세 ${u} · 그 롤의 대표 ${want}`, !want || u === want, { u, want, roll });
  },
  async S11(p) { // a press inside the pick (a matrix cell) → the Bar window draws that bar · the explorer's pick the model still
    await start(p); await pickModel(p); await open(p, 'tab.roll', 'rollmatrix'); await p.getByTestId('mx-head').first().waitFor({ timeout: 180000 });
    await open(p, 'tab.bar', 'barlayer'); await W.arrange(p, 'side'); await p.waitForTimeout(3000);
    const u0 = await barUid(p), pk0 = await picked(p);
    const m = await p.evaluate(() => { const c = [...document.querySelectorAll('[data-testid=matrix-body] canvas')].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 300).sort((a, z) => z.width * z.height - a.width * a.height)[0]; return c ? { x: c.x, y: c.y, w: c.width } : null; });
    await p.mouse.click(m.x + m.w * 0.3, m.y + 10); await p.waitForTimeout(3000);
    const u1 = await barUid(p), pk1 = await picked(p), now = await nowLine(p);
    check(`S11 창 안 누름: 층 상세 ${u0} → ${u1} · 탐색기 고름 그대로 ${JSON.stringify(pk1)} · 지금 '${now}'`, !!u1 && u1 !== u0 && JSON.stringify(pk0) === JSON.stringify(pk1) && /지금/.test(now), { u0, u1, pk0, pk1, now });
  },
  async S12(p) { // a row pressed in 실험 후보 (설비 순위 is a chart) → the summary follows that equipment · the explorer's pick stays
    // (실험 후보 ranks across the equipment — off with one equipment picked (the level table): two picked)
    await start(p); const e2 = p.locator('[role=treeitem][aria-level="2"]'); await e2.nth(0).click(); await e2.nth(1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(800);
    await open(p, 'tab.eq', 'eqcand'); await open(p, 'tab.eq', 'eqsummary'); await W.arrange(p, 'side'); await p.waitForTimeout(4000);
    const pk0 = await picked(p), row = p.getByTestId('eqcand-row').nth(1), eq = (await row.getAttribute('data-equip').catch(() => null)) ?? '';
    await row.dispatchEvent('click'); await p.waitForTimeout(2500);
    const h = (await heads(p)).find((x) => x.kind === 'eqsummary')?.head ?? '', pk1 = await picked(p);
    check(`S12 실험 후보 줄(${eq}) → 설비 요약 '${h}' · 탐색기 고름 그대로`, !!eq && h.includes(eq) && JSON.stringify(pk0) === JSON.stringify(pk1), { eq, h, pk0, pk1 });
  },
  async S12d(p) { // (12/5: S12 with nothing picked (D) — 실험 후보 opens on the data set whole; its row's lead must draw in 설비 요약 too)
    await start(p); await open(p, 'tab.eq', 'eqcand'); await open(p, 'tab.eq', 'eqsummary'); await W.arrange(p, 'side'); await p.waitForTimeout(4000);
    const row = p.getByTestId('eqcand-row').nth(1), eq = (await row.getAttribute('data-equip').catch(() => null)) ?? '';
    await row.dispatchEvent('click'); await p.waitForTimeout(2500);
    const h = (await heads(p)).find((x) => x.kind === 'eqsummary')?.head ?? '';
    check(`S12d (D) 실험 후보 줄(${eq}) → 설비 요약 '${h}'`, !!eq && h.includes(eq), { eq, h });
  },
  // (검토 S7-100 §2 · 대조표 X1(G): a following roll window on a model, then an equipment of 2 ~ 4 models picked → the table splits
  //  it: the window is not drawn again — its last model stays, a chip '나란히 보려면 [나란히 열기]' · no new window by itself)
  async S07g(p) { await start(p);
    const many = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      const e = (await (await fetch(`/api/explorer?dataset=${ds}`)).json()).equipments.find((x) => x.products.length >= 2 && x.products.length <= 4); return e ? { eq: e.equip, model: e.products[0].product ?? e.products[0] } : null; });
    await p.getByPlaceholder('이름으로 거르기').fill(many.eq); await p.waitForTimeout(800); await unfold(p, 2);
    await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(1200);
    await open(p, 'tab.roll', 'fprun'); await p.waitForTimeout(3000);
    const n0 = (await heads(p)).length, h0 = (await heads(p)).find((x) => x.kind === 'fprun')?.head ?? '';
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(2500);
    const hs = await heads(p), h1 = hs.find((x) => x.kind === 'fprun')?.head ?? '', chip = await p.getByTestId('win-hold').first().innerText().catch(() => '');
    check(`S07g 설비(모델 ${many.eq} 여럿) → FP 연속 차트 그대로 '${h1.slice(0, 40)}' · 칩 '${chip}' · 창 ${n0} → ${hs.length}`, h1.replace(chip, '') === h0 && /나란히 열기/.test(chip) && hs.length === n0, { h0, h1, chip, n0, n1: hs.length });
    if (process.env.OUT) await require('./shot_guard.cjs').shot(p.locator('section.core-win[data-kind="fprun"]').first(), { path: `${process.env.OUT}/S7_105_chip_side_d1920.png` });
    await p.getByTestId('win-hold').first().locator('button').click(); await p.waitForTimeout(3000);
    const n2 = (await heads(p)).length; check(`S07g [나란히 열기] 누름 → 창 ${n0} → ${n2}(모델마다)`, n2 >= 2, { n2 });
  },
  // (검토 S7-100 §2: 현상 지도 open on two equipments (E+), then one picked (E1 — ✕ by s7.A) → not drawn again · chip '따르지 않음 — …')
  async S04g(p) { await start(p); const e2 = p.locator('[role=treeitem][aria-level="2"]'); await e2.nth(0).click(); await e2.nth(1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(800);
    await open(p, 'tab.eq', 'eqmap'); await p.waitForTimeout(3000);
    await p.locator('[data-cmd="explorer.unpick"]').first().click(); await p.waitForTimeout(1500); const h0 = (await heads(p)).find((x) => x.kind === 'eqmap')?.head ?? ''; /* (nothing picked: the data set whole — its last target) */ await e2.nth(0).click(); /* (a click inside the pick only moves its current one) */ await p.waitForTimeout(2500);
    const h1 = (await heads(p)).find((x) => x.kind === 'eqmap')?.head ?? '', chip = await p.getByTestId('win-hold').first().innerText().catch(() => '');
    if (process.env.OUT) await require('./shot_guard.cjs').shot(p.locator('section.core-win[data-kind="eqmap"]').first(), { path: `${process.env.OUT}/S7_105_chip_off_d1920.png` });
    check(`S04g 설비 하나 → 현상 지도 그대로 · 칩 '${chip}'`, !!h0 && h1.replace(chip, '') === h0 && /^따르지 않음 — ./.test(chip), { h0, h1, chip });
  },
  // (12/7 · 밤 eqmap_verdict: a window that drew the data set whole (opened with nothing picked) and then held by the table (✕) keeps
  //  drawing the data set whole — it went empty under the chip: the kept target was 'none', the same as 'nothing kept')
  async S04w(p) { await start(p); await open(p, 'tab.eq', 'eqmap'); await p.waitForTimeout(3000);
    const grid = () => p.locator('section.core-win[data-kind="eqmap"] [data-testid=eqgrid]').count();
    const g0 = await grid(); await p.locator('[role=treeitem][aria-level="2"]').nth(0).click(); await p.waitForTimeout(2500);
    const g1 = await grid(), chip = await p.getByTestId('win-hold').first().innerText().catch(() => '');
    check(`S04w 아무것도 안 고르고 연 현상 지도 → 설비 하나 → 데이터 세트 전부를 그대로(격자 ${g0} → ${g1}) · 칩 '${chip}'`, g0 >= 1 && g1 >= 1 && /^따르지 않음 — ./.test(chip), { g0, g1, chip });
  },
  // (U-195 · 검토 S7-135a: the explorer's plain click is always that one — a level down too: equipment → model → roll → bar, each
  //  time only the pressed row is picked and the status line's 'now' names it)
  async U95a(p) { await start(p); await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    const row = (lv) => p.locator(`[role=treeitem][aria-level="${lv}"]`).first(), got = [];
    for (const lv of [2, 3, 4, 5]) { if (lv > 2) await unfold(p, lv - 1); await row(lv).click(); await p.waitForTimeout(1200);
      const pk = await picked(p); got.push(`${lv}→${pk.join(',')}`); }
    check(`U95a 탐색기 아래로 누름(설비 → 모델 → 롤 → bar) — 고른 줄은 늘 누른 것 하나: ${got.join(' | ')}`, got.every((g) => { const [lv, pk] = g.split('→'); return pk.split(',').length === 1 && pk.startsWith(`${lv}:`); }), got);
  },
  // (U-195: three rolls picked → a plain click on one of them → that one · the line '선택한 3개를 바꿨습니다 [되돌리기]' → back to three)
  async U95b(p) { await start(p); await pickModel(p); await unfoldModel(p);
    const r = (i) => p.locator('[role=treeitem][aria-level="4"]').nth(i);
    await r(0).click(); await p.waitForTimeout(500); await r(1).click({ modifiers: ['ControlOrMeta'] }); await p.waitForTimeout(400); await r(2).click({ modifiers: ['ControlOrMeta'] }); await p.waitForTimeout(600);
    const n0 = (await picked(p)).length; await r(1).click(); await p.waitForTimeout(800);
    const n1 = (await picked(p)).length, say = (await p.getByTestId('say-line').innerText().catch(() => '')).replace(/\s+/g, ' ');
    await p.locator('[data-testid=say-line] [data-cmd="say.act"]').click().catch(() => {}); await p.waitForTimeout(800);
    const n2 = (await picked(p)).length;
    check(`U95b 롤 셋 → 그 가운데 하나를 그냥 누름 → ${n0} → ${n1} · 말 '${say}' · [되돌리기] → ${n2}`, n0 === 3 && n1 === 1 && /3개를 바꿨습니다/.test(say) && n2 === 3, { n0, n1, say, n2 });
  },
  // (U-195 · 레벨의 표: a model picked with the roll trend open → a bar of a roll below → the roll window reads up to that bar's roll)
  async U95c(p) { await start(p); await pickModel(p); await open(p, 'tab.roll', 'rolltrend'); await unfoldModel(p);
    const roll = (await p.locator('[role=treeitem][aria-level="4"]').nth(1).innerText()).split('\n')[0].replace(/[★◆◇]/g, '').trim();
    await p.locator('[role=treeitem][aria-level="4"]').nth(1).locator('.core-fold').click(); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="5"]').first().click(); await p.waitForTimeout(3000);
    const pk = await picked(p), h = (await heads(p)).find((x) => x.kind === 'rolltrend')?.head ?? '';
    const rolls = await p.locator('section.core-win[data-kind="rolltrend"] [data-roll]').evaluateAll((es) => [...new Set(es.map((e) => e.getAttribute('data-roll')))]).catch(() => []);
    check(`U95c 모델 → 롤 ${roll} 아래 bar 하나 → 고름 = bar(${pk.join(',')}) · 롤 경향이 그 bar 의 롤 하나로 읽음('${h.slice(0, 60)}' · 그린 롤 ${rolls.join(',') || '-'})`, pk.length === 1 && pk[0].startsWith('5:') && /이 bar 의 롤\s*1개/.test(h) && (!rolls.length || rolls.every((x) => String(x).startsWith(roll))), { pk, h, roll, rolls });
  },
  // (검토 S7-105 §2-1: S04g's window kept a target — then another data set and one equipment there (✕ again) → not the old data set's target)
  async S04h(p) { await CASES.S04g(p); res.pop(); const h0 = (await heads(p)).find((x) => x.kind === 'eqmap')?.head ?? '';
    const d0 = p.locator('[role=treeitem][aria-level="1"]').first(); if ((await d0.getAttribute('aria-expanded').catch(() => null)) === 'true') { await d0.locator('.core-fold').click(); await p.waitForTimeout(600); } /* (the tree draws only the rows in view — the first data set folded, the next one shows) */ const other = p.locator('[role=treeitem][aria-level="1"]').nth(1); if (!(await other.count())) { check('S04h 다른 데이터 세트가 없음(건너뜀)', true, {}); return; }
    await other.click(); await p.waitForTimeout(3000); await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(2500);
    const h1 = (await heads(p)).find((x) => x.kind === 'eqmap')?.head ?? '', chip = await p.getByTestId('win-hold').first().innerText().catch(() => '');
    if (process.env.OUT) await require('./shot_guard.cjs').shot(p, { path: `${process.env.OUT}/S7_105_after_switch_d1920.png` }); // (검토 S7-105 · S7-107: another data set — no old target · the chip right)
    check(`S04h 다른 데이터 세트의 설비 하나 → 옛 대상 아님 '${h1.slice(0, 50)}'`, h1.replace(chip, '') !== h0.replace(/따르지 않음 — .*$/, '') && /^따르지 않음/.test(chip), { h0, h1, chip });
  },
  // (검토 S7-105 §2-2: after a reload nothing is kept — the refused pick is not drawn: empty, the same chip)
  async S04r(p) { await CASES.S04g(p); res.pop(); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(4000);
    const hs = await heads(p), h = hs.find((x) => x.kind === 'eqmap')?.head ?? '', chip = await p.getByTestId('win-hold').first().innerText().catch(() => '');
    const body = await p.locator('section.core-win[data-kind="eqmap"] canvas, section.core-win[data-kind="eqmap"] svg[data-testid]').count();
    check(`S04r 새로 고침 뒤 → 현상 지도 빈 상태 · 칩 '${chip}'`, !!h && /^따르지 않음 — ./.test(chip) && body === 0, { h, chip, body });
  },
  // (걸음 0 S7 자리 잡기 §4 가 · 라: the settling card on EQ017 · CM31 (big copy) — another equipment picked → not EQ017's card · reload → the card again, its own)
  async S33(p) { await start(p); await p.getByPlaceholder('이름으로 거르기').fill('EQ017'); await p.waitForTimeout(700); await unfold(p, 2);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: 'CM31' }).first().click(); await p.waitForTimeout(800);
    await open(p, 'tab.cause', 'causean'); const body = p.getByTestId('cause-body').first(); await causeShow(p, body, 'position', 'settle');
    const t0 = (await body.getByTestId('settle-card-title').innerText().catch(() => '')).trim();
    await p.getByPlaceholder('이름으로 거르기').fill(''); await p.waitForTimeout(700); await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(6000);
    const t1 = (await p.getByTestId('cause-body').first().getByTestId('settle-card-title').innerText().catch(() => '')).trim();
    check(`S33 (가) 자리 잡기 카드 '${t0}' → 다른 설비 → '${t1 || '(없음)'}'`, t0.startsWith('EQ017 · ') && !t1.startsWith('EQ017 · '), { t0, t1 });
  },
  async S34(p) { await CASES.S33(p); res.pop(); await p.getByPlaceholder('이름으로 거르기').fill('EQ017'); await p.waitForTimeout(700); await unfold(p, 2);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: 'CM31' }).first().click(); await p.waitForTimeout(6000);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000); const body = p.getByTestId('cause-body').first();
    await causeShow(p, body, 'position', 'settle');
    const n = await body.getByTestId('settle-card').count(), t = (await body.getByTestId('settle-card-title').innerText().catch(() => '')).trim();
    check(`S34 (라) 새로 고침 뒤 카드 ${n} '${t}'`, n === 1 && t.startsWith('EQ017 · '), { n, t });
  },
  // (걸음 0 S7 사행 §D-3 가 · 라: the meander card on SW_EQ · SW_MODEL (big copy) — another equipment picked → not its card · reload → its own again)
  async S42(p) { // (다) the turn card's [FP ▸] → the group's value on — that camera · angle · its two rows turned
    if (!(await turnOpen(p))) return noTurnCard('S42');
    const h = await turnHead(p), rows = await turnedRows(p);
    check(`S42 회전 카드 [FP ▸] → 돌려 보기 켜짐: ${h.cams} ${h.deg}° · 돌린 줄 ${rows.join(',')}`, h.n === 1 && !!h.cams && !h.cams.includes(',') && Number(h.deg) > 0 && rows.join(',') === `${h.cams}x,${h.cams}y`, { h, rows });
  },
  async S43(p) { // (나) the FP chart ↔ the animation — in the page and in a separate window, both ways
    if (!(await turnOpen(p))) return noTurnCard('S43');
    const cam = (await turnHead(p)).cams;
    await W.winOf(p, 'causean'); await causeShow(p, p.getByTestId('cause-body').first(), 'camera', 'cam_flip'); await p.waitForTimeout(500);
    await p.getByTestId('cause-card-turn-anim').first().click(); await p.getByTestId('anim-body').last().waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    await W.arrange(p, 'tile'); await p.waitForTimeout(2000);
    const fp = p.getByTestId('fprun-body').last(), an = () => p.getByTestId('anim-body').last().getAttribute('data-turn');
    await fp.getByTestId(`turn-deg-${cam}-90`).first().click(); await p.waitForTimeout(1500); // (U-212: the camera's own buttons)
    const a90 = await an();
    // the animation's tab let go outside the page → a separate window takes it
    const aid = (await W.wins(p)).find((x) => x.kind === 'rollanim')?.id;
    await W.arrange(p, 'none'); await p.waitForTimeout(800);
    const t = p.locator(`[data-tab-win="${aid}"]`).first(), bb = await t.boundingBox().catch(() => null);
    let pop = null;
    if (bb) {
      [pop] = await Promise.all([p.context().waitForEvent('page', { timeout: 15000 }).catch(() => null), (async () => { await p.mouse.move(bb.x + 30, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + 60, bb.y + 40, { steps: 4 }); await p.mouse.move(-80, 300, { steps: 6 }); await p.waitForTimeout(200); await p.mouse.up(); })()]);
    }
    let sep = null, back = null;
    if (pop) {
      await pop.getByTestId('anim-body').first().waitFor({ timeout: 120000 }).catch(() => {}); await pop.waitForTimeout(2000);
      await W.winOf(p, 'fprun'); await p.getByTestId('fprun-body').last().getByTestId(`turn-deg-${cam}-270`).first().click(); await p.waitForTimeout(2500);
      sep = await pop.getByTestId('anim-body').first().getAttribute('data-turn').catch(() => null);
      await pop.getByTestId(`turn-deg-${cam}-180`).first().click(); await p.waitForTimeout(2500);
      back = await p.getByTestId('turn-head').first().getAttribute('data-deg').catch(() => null);
      await pop.close().catch(() => {});
    }
    check(`S43 FP ↔ 애니메이션: 본창 FP 90° → 애니메이션 "${a90}" · FP 270° → 별도 창 애니메이션 "${sep}" · 별도 창 180° → FP ${back}°`,
      a90 === `${cam}:r90` && sep === `${cam}:r270` && back === '180', { a90, sep, back, pop: !!pop });
  },
  async S44(p) { // (가) the pick moved inside the equipment → the value stays · another equipment → off (its cameras forgotten)
    if (!(await turnOpen(p))) return noTurnCard('S44');
    const h0 = await turnHead(p), EV = process.env.EV_EQ || 'SCX16', OTHER = process.env.EV_OTHER || 'SCX17';
    await unfold(p, 2); await unfold(p, 3).catch(() => {}); const r4 = p.locator('[role=treeitem][aria-level="4"]').first();
    if (await r4.count()) { await r4.click(); await p.waitForTimeout(2500); }
    const h1 = await turnHead(p);
    await p.getByPlaceholder('이름으로 거르기').fill(OTHER); await p.waitForTimeout(800); await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(3000);
    await p.getByPlaceholder('이름으로 거르기').fill(EV); await p.waitForTimeout(800); await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(3000);
    const h2 = await turnHead(p);
    check(`S44 고름이 설비 안에서 바뀜 → 그대로(${h1.cams} ${h1.deg}°) · 다른 설비 ${OTHER} 를 다녀옴 → 끔(머리 ${h2.n} · 카메라 '${h2.bar ?? ''}')`,
      h1.n === 1 && h1.deg === h0.deg && h1.cams === h0.cams && h2.n === 0 && !h2.bar, { h0, h1, h2 });
  },
  async S45(p) { // (라) a refresh → off (U-212: nothing turned — the value before the page is {}) · another data set → off
    if (!(await turnOpen(p))) return noTurnCard('S45');
    const h0 = await turnHead(p);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await (await W.winOf(p, 'fprun'))?.waitFor?.().catch(() => {}); await p.getByTestId('turn-bar').first().waitFor({ timeout: 120000 }).catch(() => {}); await p.waitForTimeout(1500);
    const h1 = await turnHead(p);
    const d0 = p.locator('[role=treeitem][aria-level="1"]'); await p.getByPlaceholder('이름으로 거르기').fill(''); await p.waitForTimeout(600);
    const other = d0.nth(1); let h2 = null;
    if (await other.count()) { await other.click(); await p.waitForTimeout(3000); await d0.first().click(); await p.waitForTimeout(3000); await W.winOf(p, 'fprun').catch(() => {}); await p.waitForTimeout(1500); h2 = await turnHead(p); }
    check(`S45 새로 고침 → 끔(머리 ${h1.n} · 돌린 카메라 '${h1.bar}' · 각도 ${h1.barDeg} · '${h1.degs}') · 데이터 세트를 다녀옴 → 끔(머리 ${h2?.n ?? '—'})`,
      h0.n === 1 && h1.n === 0 && h1.bar === '' && h1.degs === '' && h1.barDeg === '0' && (!h2 || h2.n === 0), { h0, h1, h2 });
  },
  async S41(p) { // (검토 S7-164 §6 ② · 166 §1-5 pickMany: a window's button that picks several rolls picks them all at once — the explorer's foot 'roll n' = the button's)
    const EV = process.env.EV_EQ || 'EQ102'; // (an equipment whose cause analysis finds a family — the big copy's most phenomena: EQ102)
    await start(p); await p.getByPlaceholder('이름으로 거르기').fill(EV); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await open(p, 'tab.cause', 'causean'); await toOldBody(p); await p.getByTestId('cause-tabs').first().waitFor({ timeout: 180000 });
    let rolls = [];
    for (const fam of await p.locator('[data-testid^=cause-fam-]').evaluateAll((es) => es.map((e) => e.getAttribute('data-testid')))) {
      await p.getByTestId(fam).first().click(); await p.waitForTimeout(500);
      const ev = p.locator('[role=tab]').filter({ hasText: '증거' }).first(); if (await ev.count()) { await ev.click(); await p.waitForTimeout(500); }
      const go = p.getByTestId('evidence-go').first();
      if (await go.count()) { rolls = ((await go.getAttribute('data-rolls')) ?? '').split(',').filter(Boolean); if (rolls.length > 1) { await go.click(); break; } }
    }
    if (rolls.length < 2 && await p.getByTestId('cause-tab-camera').count()) { // (or the camera tab's turn card [FP ▸] — the scene copy's SCX16: EV_EQ=SCX16 on its server)
      await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
      const go = p.getByTestId('cause-card-turn-fp').first();
      if (await go.count()) { rolls = ((await go.getAttribute('data-rolls')) ?? '').split(',').filter(Boolean); if (rolls.length > 1) await go.click(); }
    }
    if (rolls.length < 2) { console.log(`skip S41 — ${EV} 의 원인 분석에 근거 롤이 둘 이상인 단추가 없음`); return; }
    await p.waitForTimeout(2500);
    const foot = (await p.locator('text=/^롤 \\d+ · bar \\d+/').last().innerText().catch(() => '')).trim(); // (the explorer's foot — the roll rows sit folded under their model, so not counted as rows)
    check(`S41 여러 롤을 고르는 단추: 롤 ${rolls.length} → 탐색기 발 '${foot}'`, foot.startsWith(`롤 ${rolls.length} ·`), { foot, rolls });
  },
  async S35(p) { if (!process.env.SW_GROUP) { console.log('skip S35 · S36 — SW_GROUP 없음(큰 사본 · x16 에 사행 카드가 나오는 설비가 없음 — 장면 보기 sway_card_check 로 봄)'); return; } await start(p); await p.getByPlaceholder('이름으로 거르기').fill(SW_EQ); await p.waitForTimeout(700); await unfold(p, 2);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: SW_MODEL }).first().click(); await p.waitForTimeout(800);
    await open(p, 'tab.cause', 'causean'); const body = p.getByTestId('cause-body').first(); await causeShow(p, body, 'sway', 'sway');
    const t0 = (await body.getByTestId('sway-card-title').innerText().catch(() => '')).trim();
    await p.getByPlaceholder('이름으로 거르기').fill(''); await p.waitForTimeout(700); await p.locator('[role=treeitem][aria-level="2"]').filter({ hasNotText: SW_EQ }).first().click(); await p.waitForTimeout(6000);
    const t1 = (await p.getByTestId('cause-body').first().getByTestId('sway-card-title').innerText().catch(() => '')).trim();
    check(`S35 (가) 사행 카드 '${t0}' → 다른 설비 → '${t1 || '(없음)'}'`, t0.startsWith(`${SW_EQ} · `) && !t1.startsWith(`${SW_EQ} · `), { t0, t1 });
  },
  async S36(p) { if (!process.env.SW_GROUP) return; await CASES.S35(p); res.pop(); await p.getByPlaceholder('이름으로 거르기').fill(SW_EQ); await p.waitForTimeout(700); await unfold(p, 2);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: SW_MODEL }).first().click(); await p.waitForTimeout(6000);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000); const body = p.getByTestId('cause-body').first();
    await causeShow(p, body, 'sway', 'sway');
    const n = await body.getByTestId('sway-card').count(), t = (await body.getByTestId('sway-card-title').innerText().catch(() => '')).trim();
    check(`S36 (라) 새로 고침 뒤 사행 카드 ${n} '${t}'`, n === 1 && t.startsWith(`${SW_EQ} · `), { n, t });
  },
  // (밤 1205 · 7893dba5: the table's ↑ — 설비 요약 reads a level up — a roll picked → its equipment drawn, not held as ✕ · U-195 + 검토 S7-138: a bar alone → ↑ too)
  async S05e(p) { await start(p); await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800); await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(600);
    await open(p, 'tab.eq', 'eqsummary'); await p.waitForTimeout(2000); await unfold(p, 2); await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first().click(); await p.waitForTimeout(600); // (opened on the equipment — the ribbon hides it below: its pass is the way)
    await unfold(p, 3); await p.locator('[role=treeitem][aria-level="4"]').first().click(); await p.waitForTimeout(3000);
    const hr = (await heads(p)).find((x) => x.kind === 'eqsummary')?.head ?? '', chipR = await p.getByTestId('win-hold').count();
    await unfold(p, 4); await p.locator('[role=treeitem][aria-level="5"]').first().click(); await p.waitForTimeout(3000);
    const h = (await heads(p)).find((x) => x.kind === 'eqsummary')?.head ?? '', chip = await p.getByTestId('win-hold').count();
    // (U-195 12/7: the explorer's click is now the bar alone · 검토 S7-138: up any number of levels — the table's B row reads its
    //  equipment ↑: 설비 요약 draws it, no chip, a roll and a bar alike)
    check(`S05e 열린 설비 요약 · 롤 고름 → '${hr.slice(0, 40)}' · 칩 ${chipR} · bar 고름 → '${h.slice(0, 40)}' · 칩 ${chip}`, hr.includes(EQ) && chipR === 0 && h.includes(EQ) && chip === 0, { hr, chipR, h, chip });
  },
  async S20(p) { // a lead standing (S11's), then another data set picked → the lead let go
    await CASES.S11(p); res.pop(); // (its set-up — its own line already said)
    const d0 = p.locator('[role=treeitem][aria-level="1"]').first(); if ((await d0.getAttribute('aria-expanded').catch(() => null)) === 'true') { await d0.locator('.core-fold').click(); await p.waitForTimeout(600); } /* (the tree draws only the rows in view — the first data set folded, the next one shows) */ const other = p.locator('[role=treeitem][aria-level="1"]').nth(1);
    if (!(await other.count())) { check('S20 데이터 세트 바꿈: 다른 데이터 세트가 없음(건너뜀)', true, {}); return; }
    await other.click(); await p.waitForTimeout(3000);
    const now = await nowLine(p), h = await heads(p);
    check(`S20 다른 데이터 세트 → 지금 '${now}' · 창 머리에 '따름:' 없음`, !now && h.every((x) => !/따름:/.test(x.head)), { now, h });
  },
  // (대조표 X3 · X4: a path that changes the explorer's pick lets the lead go — the lead set as S11 does (a matrix cell pressed))
  async S08b(p) { await leadByCell(p); await p.locator('[data-cmd="explorer.unpick"]').first().click(); await p.waitForTimeout(1500); await noLead(p, 'S08b 선택 해제(✕)'); },
  async S08c(p) { await leadByCell(p); const r = p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first();
    await r.click({ button: 'right' }); await p.waitForTimeout(400); const below = p.locator('[data-testid=quick-menu] [data-cmd="pick.below"]').first(); if (!(await below.isVisible().catch(() => false))) { await p.locator('[data-testid=quick-menu] [data-cmd="pick"]').first().click(); await p.waitForTimeout(300); } await below.click(); /* (the pick lines may be one line '선택 ▸') */ await p.waitForTimeout(2000); await noLead(p, 'S08c 아래 모두 고르기'); },
  // (검토 S7-100d: 넘기기 hands a target over — the lead stays when inside what was passed, else let go; never a stale '따름:')
  async S15(p) { await leadByCell(p); const was = await nowLine(p); await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); /* (Bar 분석 › 넘기기 › 롤로) */ await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="baro.go.roll"]').first().click(); await p.waitForTimeout(2500);
    const now = await nowLine(p), h = await heads(p), led = h.filter((x) => /따름:/.test(x.head));
    check(`S15 넘기기(롤로): 지금 '${was}' → '${now}' · 머리 '따름:' ${led.length}`, (now === was && led.every((x) => x.head.includes(was))) || (!now && !led.length), { was, now, h }); },
  async S22(p) { // the language there and back → the explorer's pick · the Bar window's bar the same
    await start(p); await pickModel(p); await open(p, 'tab.bar', 'barlayer'); await p.waitForTimeout(1500);
    const u0 = await barUid(p), pk0 = await picked(p);
    for (const l of ['en', 'ko']) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(200);
      await Promise.all([p.waitForEvent('load'), p.locator(`.core-ribbon [data-cmd="baro.lang.${l}"]`).first().click()]); await p.waitForTimeout(3000);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    }
    await p.waitForTimeout(2000);
    const u1 = await barUid(p), pk1 = await picked(p);
    check(`S22 말 바꿈(English → 한국어): 고름 ${JSON.stringify(pk1)} · 층 상세 ${u1}`, JSON.stringify(pk0) === JSON.stringify(pk1) && u0 === u1, { pk0, pk1, u0, u1 });
  },
};

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  if (!process.env.C1) require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  for (const [id, f] of Object.entries(CASES)) {
    if (ONLY.length && !ONLY.includes(id)) continue;
    if (NOT.includes(id)) continue;
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, ...(process.env.OUT ? { colorScheme: 'dark' } : {}) })).newPage(); // (OUT: pictures — dark)
    if (process.env.C1) await p.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.cause', '1'); } catch { /* */ } }); // (S7-195 B-7: the one page on)
    p.on('pageerror', (e) => errors.push(`${id}: ${String(e).slice(0, 160)}`));
    try { await f(p); } catch (e) { check(`${id} 멈춤`, false, String(e).split('\n').filter((l) => /waiting for|Error/.test(l)).slice(0, 2).join(' | ')); }
    await p.close();
  }
  await b.close();
  console.log(`어긋남 ${res.filter((r) => !r.ok).length} / ${res.length} · page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
