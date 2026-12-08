// 7단계 차례 3 걸음 5 (S7_차례3_걸음5_걸음0_관리도): 관리도 in a 2판 window (a work build, ?unfinished):
//   ① an equipment with 8 rolls or more → drawn in ≤ 1 s · its points = the server's /eqview/control (rc8's timeline roll
//      values, time order) · centre · limits drawn · the rolls outside filled
//   ② 지표 → 휨 (Bow): the server's Bow answer · its change point drawn as a dashed line (where the server has one)
//   ③ a point: the tooltip · a click picks it in the window (the explorer's pick stays) · a right click = the roll's menu
//   ④ an equipment with fewer than 8 rolls → '롤이 8 개 이상 있어야 합니다 (지금 n)'
//   ⑤ the timeline's change points: each drawn row's dashed lines = the server's /eqview/changes (C 이하 비율)
//   ⑥ (with a scratch copy) an equipment record pressed → its before / after line = the server's /eqview/beforeafter (the
//      words by its interval · '앞뒤가 다름 ≠ 그 조치 때문') · the two sides' means drawn · the record removed after
//   ⑦ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/eqcontrol_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3] || null, SCRATCH = process.argv[4] || null; // (SCRATCH: a copy of the data set where a record may be written — ⑥)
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
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.default).id);
    const counts = await p.evaluate(async (d) => Object.fromEntries((await (await fetch(`/api/timeline?metric=le_c&detail=roll&dataset=${d}`)).json()).equipments.map((e) => [e.equip_id, e.rolls.length])), ds);
    const eqs = Object.keys(counts).sort();
    const many = eqs.find((e) => counts[e] >= 10) ?? eqs.find((e) => counts[e] >= 8), few = eqs.find((e) => counts[e] < 8);
    const pickEq = async (e) => { // (the explorer's name filter brings the row into view — the tree draws the rows in view only)
      await p.getByPlaceholder('이름으로 거르기').fill(e); await p.waitForTimeout(400);
      await p.locator(`[role=treeitem][aria-level="2"]:has-text("${e}")`).first().click(); await p.waitForTimeout(200);
      await p.getByPlaceholder('이름으로 거르기').fill(''); await p.waitForTimeout(200); };
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await pickEq(many); await p.waitForTimeout(300);
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqcontrol"]').first().click();
    await p.waitForSelector('[data-testid=eqcontrol-pt]', { timeout: 30000 });
    const sec = (Date.now() - t0) / 1000;
    const server = async (m) => p.evaluate(async ([e, m0, d]) => (await (await fetch(`/api/eqview/control?eq=${e}&metric=${m0}&dataset=${d}`)).json()), [many, m, ds]);
    const drawn = () => p.evaluate(() => ({ rolls: [...document.querySelectorAll('[data-testid=eqcontrol-pt]')].map((c) => c.dataset.roll), out: document.querySelectorAll('[data-testid=eqcontrol-pt][data-out="1"]').length,
      centre: !!document.querySelector('[data-testid=eqcontrol-centre]'), days: document.querySelectorAll('[data-testid=eqcontrol-day]').length, yt: document.querySelectorAll('[data-testid=eqcontrol-ytick]').length, ucl: !!document.querySelector('[data-testid=eqcontrol-ucl]'), cp: !!document.querySelector('[data-testid=eqcontrol-cp]'),
      line: document.querySelector('[data-testid=eqcontrol-line]')?.textContent ?? '', help: document.querySelector('[data-testid=eqcontrol-help]')?.getAttribute('title') ?? '' }));
    const s1 = await server('le_c'), d1 = await drawn();
    check(`① ${many} (${counts[many]} rolls): drawn in ${sec.toFixed(2)} s · points ${d1.rolls.length} = the server's ${s1.points.length} (same rolls, order) · centre ${d1.centre} · limits ${d1.ucl} · outside ${d1.out} = ${s1.out.length} · date ticks ${d1.days} · value ticks ${d1.yt} (S7-40 §2)`,
      sec <= 1 && JSON.stringify(d1.rolls) === JSON.stringify(s1.points.map((x) => x.roll)) && d1.centre && d1.ucl && d1.out === s1.out.length && d1.days >= 1 && d1.yt >= 3, { d1, n: s1.points.length });
    await p.locator('.core-win:has([data-testid=eqcontrol-body]) .core-win-tools [data-cmd="opt.eqcontrol.metric"]').first().click(); // (검토 S7-145 §2: the first metric is 최종 마진 now — the pick by its command) await p.waitForTimeout(200);
    await p.locator('[data-cmd="opt.eqcontrol.metric.Bow"], [role=menuitemradio]:has-text("휨 (Bow)"), [role=menuitem]:has-text("휨 (Bow)"), [role=option]:has-text("휨 (Bow)"), .core-win button:has-text("휨 (Bow)")').first().click();
    await p.waitForFunction(() => document.querySelector('[data-testid=eqcontrol-body]')?.getAttribute('data-metric') === 'Bow', null, { timeout: 10000 }).catch(() => {});
    await p.waitForSelector('[data-testid=eqcontrol-pt]', { timeout: 15000 }); await p.waitForTimeout(300);
    const s2 = await server('Bow'), d2 = await drawn();
    check(`② 휨 (Bow): points = the server's (${JSON.stringify(d2.rolls) === JSON.stringify(s2.points.map((x) => x.roll))}) · change point drawn ${d2.cp} = the server has one ${!!s2.change} · "${d2.line.slice(0, 90)}"`,
      JSON.stringify(d2.rolls) === JSON.stringify(s2.points.map((x) => x.roll)) && d2.cp === !!s2.change && /한계 밖 = 그 설비의 평소와 다름/.test(d2.help), { d2, change: s2.change });
    if (OUT) await shot(p, { path: `${OUT}/S7_3_5_eqcontrol_d1920.png` });
    const pt = p.locator('[data-testid=eqcontrol-pt]').nth(2), bb = await pt.boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.waitForTimeout(400);
    const tipT = await p.locator('[role=tooltip], .core-tip').first().innerText().catch(() => '');
    const sel0 = await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts();
    await pt.click(); await p.waitForTimeout(300);
    const picked = await p.locator('[data-testid=eqcontrol-pt][data-picked="1"]').count(), sel1 = await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts();
    await pt.click({ button: 'right' }); await p.waitForTimeout(400);
    const menu = await p.locator('[data-testid=quick-menu]').innerText().catch(() => ''); await p.keyboard.press('Escape');
    check(`③ a point: tooltip "${tipT.split('\n')[0]}" · click → picked ${picked} · explorer pick unchanged ${JSON.stringify(sel0) === JSON.stringify(sel1)} · menu 롤 분석 ${/롤 분석/.test(menu)}`,
      !!tipT && picked === 1 && JSON.stringify(sel0) === JSON.stringify(sel1) && /롤 분석/.test(menu), { tipT, picked, menu: menu.slice(0, 120) });
    await pickEq(few); await p.waitForTimeout(800);
    const fewT = await p.locator('[data-testid=eqcontrol-body][data-few="1"]').innerText().catch(() => '');
    check(`④ ${few} (${counts[few]} rolls) → "${fewT}"`, new RegExp(`롤이 8 개 이상 있어야 합니다 \\(지금 ${counts[few]}\\)`).test(fewT), fewT);
    // ⑤ the timeline's change points
    await p.locator('.core-win [aria-label="닫기"], .core-win [data-cmd="win.close"]').first().click().catch(() => {});
    await p.locator('[data-testid=explorer] [data-cmd="sel.clear"], button[aria-label="선택 지우기"]').first().click().catch(() => {});
    await p.keyboard.press('Escape');
    await p.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
    await p.waitForSelector('[data-testid=eqtimeline-body] [data-testid=tl-row]', { timeout: 30000 }); await p.waitForTimeout(1200);
    const tl = await p.evaluate(async (d) => { const ch = (await (await fetch(`/api/eqview/changes?metric=le_c&dataset=${d}`)).json()).changes;
      return [...document.querySelectorAll('[data-testid=eqtimeline-body] [data-testid=tl-row]')].map((r) => ({ eq: r.dataset.equip, drawn: r.querySelectorAll('[data-testid=tl-change]').length, want: ch[r.dataset.equip] ? 1 : 0 })); }, ds);
    const bad = tl.filter((x) => x.drawn !== x.want);
    check(`⑤ the timeline: ${tl.length} rows · dashed change lines ${tl.reduce((a, x) => a + x.drawn, 0)} = the server's ${tl.reduce((a, x) => a + x.want, 0)} (C 이하 비율) · off ${bad.length}`, tl.length > 0 && bad.length === 0, bad.slice(0, 3));
    if (SCRATCH) { // ⑥ (걸음 3 · H)
      const w = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
      w.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await w.goto(`${SCRATCH}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await w.waitForTimeout(1200);
      if (await w.locator('[data-testid=start]').count()) { await w.click('[data-testid=start] [data-cmd="dialog.close"]'); await w.waitForTimeout(200); }
      const made = await w.evaluate(async () => { const d = (await (await fetch('/api/datasets')).json()).find((x) => x.default).id;
        const c = await (await fetch(`/api/eqview/control?eq=EQ033&metric=Bow&dataset=${d}`)).json(); const mid = c.points[Math.floor(c.points.length / 2)].t0;
        const rec = await (await fetch(`/api/equipments/EQ033/equip-records?dataset=${d}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at: mid.slice(0, 16), kind: 'maintenance', memo: 'eqcontrol_check 시험 기록' }) })).json();
        return { d, id: rec.id, at: rec.at }; });
      await w.getByPlaceholder('이름으로 거르기').fill('EQ033'); await w.waitForTimeout(400);
      await w.locator('[role=treeitem][aria-level="2"]').first().click(); await w.getByPlaceholder('이름으로 거르기').fill(''); await w.waitForTimeout(300);
      await w.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await w.locator('.core-ribbon [data-cmd="open.eqcontrol"]').first().click();
      await w.waitForSelector('[data-testid=eqcontrol-pt]', { timeout: 30000 });
      await w.locator('.core-win-tools [data-cmd="opt.eqcontrol.metric"]').first().click(); await w.waitForTimeout(200);
      await w.locator('[data-cmd="opt.eqcontrol.metric.Bow"], [role=menuitemradio]:has-text("휨 (Bow)")').first().click(); await w.waitForTimeout(800);
      await w.locator('[data-testid=eqcontrol-record-hit]').first().click({ force: true });
      await w.waitForFunction(() => document.querySelector('[data-testid=eqcontrol-ba-line]')?.getAttribute('data-judged') !== '', null, { timeout: 20000 }).catch(() => {});
      const line = await w.locator('[data-testid=eqcontrol-ba-line]').innerText().catch(() => '');
      const api = await w.evaluate(async (m) => (await (await fetch(`/api/eqview/beforeafter?eq=EQ033&metric=Bow&n=4&at=${encodeURIComponent(m.at)}&dataset=${m.d}`)).json()), made);
      const want = !api.judged ? (api.why === 'near' ? '판단 불가(기록이 가까움)' : '판단 불가') : (api.ci_lo <= 0 && api.ci_hi >= 0) ? '가르지 못함' : (api.better === 'higher' ? api.diff > 0 : api.diff < 0) ? '좋아짐' : '나빠짐';
      const bands = await w.locator('[data-testid=eqcontrol-ba] line').count();
      if (OUT) await shot(w, { path: `${OUT}/S7_4_3_beforeafter_d1920.png` });
      await w.evaluate(async (m) => { await fetch(`/api/equipments/EQ033/equip-records/${m.id}?dataset=${m.d}`, { method: 'DELETE' }); }, made);
      check(`⑥ a record (EQ033 · ${made.at}) pressed → "${line.replace(/\n/g, ' ').slice(0, 110)}" — the server: ${want} (롤 ${api.n_before} 대 ${api.n_after}) · bands ${bands} · removed after`,
        line.includes(want) && line.includes('앞뒤가 다름 ≠ 그 조치 때문') && (!api.judged || bands === 2), { line, api });
      await w.context().close(); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === (SCRATCH ? 6 : 5) && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
