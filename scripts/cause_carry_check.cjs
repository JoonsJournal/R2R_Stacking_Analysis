// U-181 §2-1 (검토 S7-93b · S7-94): a map cell's meaning follows it to the cause analysis — map A's cell (equipment × phenomenon)
// → its quick menu › 넘기기 › 원인 분석 → the cause window on that equipment: '지도에서 넘어옴: {현상} · 롤 n개 · [대상대로]' · the
// family chosen · its evidence tab · the rolls = the cell's rolls that showed it · the explorer's pick as it is · [대상대로] → back.
// EQ=EQ033 (one equipment picked: the map's one row) · PH=settle (the first column) · CARD=1: that phenomenon's card too (settle EQ=EQ017 ·
// sway: an equipment where the meander is found · radius: rare in field data).
// Usage: [EQ=… PH=… CARD=1] node … <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ033', PH = process.env.PH || 'settle';
const TAB = { settle: 'position', radius: 'position', sway: 'sway', cam_noise: 'camera', cam_flip: 'camera', cam_step: 'camera', jig: 'jig' };
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ.slice(0, -1)); await p.waitForTimeout(800); // (map A compares equipments: this one and its neighbour)
    const eqRows = p.locator('[role=treeitem][aria-level="2"]');
    const names = (await eqRows.allInnerTexts()).map((x) => x.split('\n')[0].trim().split(/\s/)[0]);
    const me = names.findIndex((x) => x === EQ), other = me === 0 ? 1 : 0;
    await eqRows.nth(me).click(); await eqRows.nth(other).click({ modifiers: ['Meta'] }); await p.waitForTimeout(400);
    const sel0 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    const cell = await p.evaluate(async ([eq, ph]) => {
      const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
      return (await (await fetch(`/api/eqview/cell?eq=${eq}&ph=${ph}&dataset=${d}`)).json());
    }, [EQ, PH]);
    const hit = cell.rolls.filter((r) => r.hit).map((r) => r.roll);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
    const grid = p.getByTestId('eqgrid').first(); await grid.waitFor({ timeout: 120000 }); await p.waitForTimeout(3000);
    const [kx, ky] = ((await grid.getAttribute('data-k')) ?? '0x0').split('x').map(Number), first = (await grid.getAttribute('data-first')) ?? '';
    const bb = await grid.boundingBox();
    const row = first.split(',').indexOf(EQ);
    await p.mouse.click(bb.x + kx / 2, bb.y + Math.max(0, row) * ky + ky / 2, { button: 'right' }); await p.waitForTimeout(1200); // (the cell's rolls are asked while the menu opens)
    const qm = p.locator('[data-testid=quick-menu]').first();
    await qm.locator('[role=menuitem]').filter({ hasText: /^넘기기/ }).first().hover(); await p.waitForTimeout(500);
    await p.locator('[data-cmd$="go.cause"]:visible').first().click(); await p.waitForTimeout(7000); // (넘기기 › 원인 분석으로 — by its command: the 넘기기 line holds its children's words too)
    const cw = (await W.wins(p)).find((x) => x.kind === 'causean');
    if (cw) await W.show(p, cw.id);
    const car = p.getByTestId('cause-carried').first();
    const carText = (await car.innerText().catch(() => '')).replace(/\s+/g, ' '), carRolls = ((await car.getAttribute('data-rolls').catch(() => '')) ?? '').split(',').filter(Boolean);
    await p.waitForTimeout(3000); // (and stays: the window's own tab · family agree — an older one would pull the view back)
    const famOn = await p.locator(`[data-testid=cause-fam-${PH}].on`).count(), tabPane = await p.getByTestId(`cause-tabpane-${TAB[PH]}`).count();
    const sel1 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    check(`① map A ${EQ} (row ${first.split(',').indexOf(EQ)}) × ${PH} → 넘기기 › 원인 분석: "${carText}" · rolls ${carRolls.length} (the cell's ${hit.length}) · ${PH} chosen (${famOn}) · tab ${TAB[PH]} (${tabPane}) · the explorer's pick the same (${sel0 === sel1})`,
      first.split(',').includes(EQ) && /지도에서 넘어옴: .+ · 롤 \d+개/.test(carText) && carRolls.join(',') === hit.join(',') && famOn === 1 && tabPane === 1 && sel0 === sel1, { carText, carRolls, hit, famOn, tabPane });
    if (process.env.CARD) { // (걸음 0 S7 자리 잡기 §4 다 · 사행 §D-3 다: the map's cell → this tab · that phenomenon's card on that equipment)
      const K = { settle: 'settle', radius: 'radius', sway: 'sway' }[PH] ?? 'settle';
      const card = p.getByTestId(`${K}-card`).first(), title = (await card.getByTestId(`${K}-card-title`).innerText().catch(() => '')).trim();
      check(`①'' ${K} 카드 on '${TAB[PH]}': "${title}"`, (await card.count()) === 1 && title.startsWith(`${EQ} · `), { title });
    }
    if (OUT) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
      await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      await shot(p, { path: `${OUT}/U181_cause_carried_d1920.png` });
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
    }
    const one = (await p.locator('[data-testid=cause-carried] [data-testid=cause-one-roll]').first().innerText().catch(() => '')).trim();
    check(`①' one roll carried — said: "${one}" (검토 S7-95 §2)`, carRolls.length !== 1 || /그 롤의 모양만 봄/.test(one), { one });
    await p.getByTestId('cause-carried-back').first().click(); await p.waitForTimeout(6000);
    const of2 = (await p.getByTestId('cause-rolls-of').first().innerText().catch(() => '')).trim();
    check(`② [대상대로] → the line gone (${await p.getByTestId('cause-carried').count()}) · the equipment's rolls (${of2})`, (await p.getByTestId('cause-carried').count()) === 0 && /롤 \d+ \/ \d+/.test(of2), { of2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === (process.env.CARD ? 4 : 3) && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
