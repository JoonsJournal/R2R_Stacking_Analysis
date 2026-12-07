// 7단계 차례 0 걸음 2 (S7_차례0_걸음2_걸음0 §5 · review S7-2 §2 ② · U-153): the quick menu of an explorer row at each level, as the
// level table says — a line that cannot be had from what is picked is not listed (✕ · no off open line) · the other analyses
// one line each · 넘기기 ▸ carries the ways on: down from one roll (Bar 분석 — its bars), up from bars (롤 분석 — their roll),
// and to an analysis that is ↑ there (설비 분석 from a model · a roll; 원인 분석 from a bar) · a roll window opens from a bar
// (read one level up) · a mixed pick is said in the head. How many lines each menu has is said (not judged here). 7단계 차례 1:
// 현상 지도 A's ribbon · menu at D · E1 · E+ (S7-29 §3 ② — a work build: the kind is not done yet).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/menu_level_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const BAR = /^open\.(bar[a-z0-9]*|fpchart)$/, ROLL = /^open\.(fprun|roll[a-z]+)$/;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    // (the data: an equipment with one model · one with several — the app's own answer)
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id; return (await (await fetch(`/api/explorer?dataset=${ds}`)).json()); });
    const one = api.equipments.find((e) => e.products.length === 1), many = api.equipments.find((e) => e.products.length >= 2);
    const rowOf = (l, text) => p.locator(`[role=treeitem][aria-level="${l}"]`, { hasText: text }).first();
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    /** The menu of a row: its top lines, and the lines under each line that has some (one line per analysis · 넘기기). */
    const menuOf = async (loc) => {
      await loc.scrollIntoViewIfNeeded(); await loc.click({ button: 'right' }); await p.waitForTimeout(400);
      const q = '[data-testid=quick-menu]';
      const top = await p.locator(`${q} > * [data-cmd], ${q} [data-cmd]`).evaluateAll((l) => l.filter((e) => !e.closest('.core-submenu')).map((e) => ({ id: e.getAttribute('data-cmd'), off: e.getAttribute('aria-disabled') === 'true', tip: e.getAttribute('data-tip-off') ?? e.getAttribute('title') ?? '', text: (e.textContent ?? '').trim().slice(0, 40) })));
      const sub = {};
      for (const h of top.filter((x) => /^open\.in\.|^open\.other$|^pass$|^own$|^pick$|^edit$/.test(x.id))) {
        await p.locator(`${q} [data-cmd="${h.id}"]`).first().dispatchEvent('click'); await p.waitForTimeout(350);
        sub[h.id] = await p.locator(`${q} .core-submenu [data-cmd]`).evaluateAll((l) => l.map((e) => ({ id: e.getAttribute('data-cmd'), off: e.getAttribute('aria-disabled') === 'true', tip: e.getAttribute('data-tip-off') ?? e.getAttribute('title') ?? '', text: (e.textContent ?? '').trim().slice(0, 40) })));
      }
      const head = ((await p.locator('.core-menu-head').textContent().catch(() => '')) ?? '').trim();
      await p.keyboard.press('Escape'); await p.waitForTimeout(200); if (await p.locator(q).count()) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
      const all = [...top, ...Object.values(sub).flat()];
      return { head, top, sub, all, opens: all.filter((x) => BAR.test(x.id) || ROLL.test(x.id)), pass: (sub.pass ?? []).map((x) => x.id) };
    };
    const sizes = [];
    // (검토 S7-103 §2 · levels.ts barRow: with 대표 켬 (U-174) a Bar window is ○ above a bar — E1 · E+ (groups ≤ 4) · P by nRule)
    const REP_ON = await p.evaluate(async () => { try { const r = await fetch('/api/eqview/base/rep?dataset=' + (await (await fetch('/api/datasets')).json())[0].id); return r.ok; } catch { return false; } });
    const judge = (name, m, o) => {
      const bars = m.opens.filter((x) => BAR.test(x.id)).length, rolls = m.opens.filter((x) => ROLL.test(x.id)).map((x) => x.id), offOpen = m.opens.filter((x) => x.off && !(REP_ON && BAR.test(x.id) && /^대표 bar 없음/.test(x.tip ?? ''))).map((x) => x.id); // (검토 S7-103 §2: no representative (two shapes) — off by the rep rule, said)
      sizes.push(`${name} ${m.top.length}${Object.entries(m.sub).map(([k, v]) => ` · ${k.replace('open.in.tab.', '').replace('open.', '')} ${v.length}`).join('')}`);
      check(`${name}: Bar 분석 windows ${bars ? 'listed' : 'not listed'} (${bars}) · 롤 분석 windows ${rolls.length} · no open line listed off (${offOpen.length}) · 넘기기 — ${m.pass.join(' · ') || 'none'} · ${m.top.length} lines (≤ 12)`,
        m.top.length <= 12 && (o.bars ? bars >= 5 : bars === 0) && o.rolls(rolls) && offOpen.length === 0 && o.pass.every((x) => m.pass.includes(x)) && (o.noPass ?? []).every((x) => !m.pass.includes(x)), { bars, rolls, offOpen, offWhy: m.opens.find((x) => x.off)?.tip ?? m.opens.find((x) => x.off)?.text, pass: m.pass, top: m.top.map((x) => x.id) });
    };
    // E (several models): the roll matrix alone of 롤 분석 · E1 (one model): the roll windows · neither: a Bar window
    if (many) { await rowOf(2, many.equip).click(); await p.waitForTimeout(400);
      judge(`an equipment of ${many.products.length} models`, await menuOf(rowOf(2, many.equip)), { bars: REP_ON && many.products.length <= 4, rolls: (r) => (many.products.length <= 4 ? r.length >= 5 : r.length === 1 && r[0] === 'open.rollmatrix'), pass: [], noPass: ['baro.go.bar', 'baro.go.roll'] }); } // (U-166: 2 ~ 4 models — the roll windows split, listed · 5 or more — the matrix only)
    if (one) { await rowOf(2, one.equip).click(); await p.waitForTimeout(400);
      judge('an equipment of one model', await menuOf(rowOf(2, one.equip)), { bars: REP_ON, rolls: (r) => r.length >= 5, pass: [], noPass: ['baro.go.bar'] }); }
    // EP · R1 · R+ : under the first equipment (the pick let go first — a click inside a picked equipment only moves the current one)
    const unpick = async () => { await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(250); };
    await unpick();
    // 7단계 차례 1 (review S7-29 §3 ②): 현상 지도 A by the level table's row s7.A — D (nothing picked): its ribbon button on
    //  (the data set whole) · E1 (one equipment): off, and not in the row's menu · E+ (two): on, and in the menu, on
    // (걸음 4-3: the equipment × model grid's two kinds too — the same row s7.A)
    const MAPS = ['eqmap', 'eqmapb', 'eqcompare'];
    const mapOff = async () => { await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
      const out = {}; for (const k of MAPS) out[k] = (await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().getAttribute('aria-disabled')) === 'true'; return out; };
    const mapIn = (m, k) => m.all.some((x) => x.id === `open.${k}` && !x.off);
    const dOff = await mapOff();
    await row(2, 0).click(); await p.waitForTimeout(300);
    const e1Off = await mapOff(), e1 = await menuOf(row(2, 0));
    await row(2, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    const e2Off = await mapOff(), e2 = await menuOf(row(2, 0));
    for (const k of MAPS) { // (map B · the comparison: the ribbon only — not in a row's menu (twelve lines · map B from map A's cell))
      const inMenu = k === 'eqmap';
      check(`${k} by the level table (s7.A) — D: ribbon ${dOff[k] ? 'off' : 'on'} · E1: ribbon ${e1Off[k] ? 'off' : 'on'}, ${mapIn(e1, k) ? 'in' : 'not in'} the menu · E+: ribbon ${e2Off[k] ? 'off' : 'on'}, ${mapIn(e2, k) ? 'in' : 'not in'} the menu${inMenu ? '' : ' (ribbon only)'}`,
        !dOff[k] && e1Off[k] && !mapIn(e1, k) && !e2Off[k] && mapIn(e2, k) === inMenu, { dOff, e1Off, e2Off });
    }
    await unpick();
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(3, 0).click(); await p.waitForTimeout(400);
    judge('a model', await menuOf(row(3, 0)), { bars: REP_ON, rolls: (r) => r.length >= 5, pass: ['baro.go.eq'], noPass: ['baro.go.bar', 'baro.go.roll'] });
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await unpick(); await row(4, 0).click(); await p.waitForTimeout(400);
    const m1 = await menuOf(row(4, 0));
    judge('one roll', m1, { bars: REP_ON, rolls: (r) => r.length >= 5, pass: ['baro.go.bar', 'baro.go.eq'], noPass: ['baro.go.roll'] });
    check(`one roll: the other analyses one line each (${m1.top.filter((x) => /^open\.in\./.test(x.id)).map((x) => x.text).join(' · ')}) — none of an analysis with no line`,
      m1.top.some((x) => x.id === 'open.in.tab.roll') && m1.top.some((x) => x.id === 'open.in.tab.bar') === REP_ON && Object.entries(m1.sub).every(([, v]) => v.length > 0), m1.top.map((x) => x.id));
    await unpick(); await row(4, 0).click(); await p.waitForTimeout(300); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(400);
    const two = await p.locator('[role=treeitem][aria-selected=true]').count();
    check(`two rolls are picked (${two})`, two === 2, two);
    judge('two rolls of one model', await menuOf(row(4, 0)), { bars: REP_ON, rolls: (r) => r.length >= 5, pass: ['baro.go.eq'], noPass: ['baro.go.bar', 'baro.go.roll'] });
    // mixed: the second roll + a bar of the first — read as rolls, said in the head (the second roll picked before the first
    //  roll's bars are opened: its row is out of view after)
    await unpick(); await row(4, 1).click(); await p.waitForTimeout(300); await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(1200);
    const bar0 = p.locator('[role=treeitem][aria-level="5"]').first();
    await bar0.click({ modifiers: ['Meta'] }); await p.waitForTimeout(400);
    const mx = await menuOf(bar0);
    // B: a bar — the Bar windows · the roll windows too (U-153) · up through 넘기기
    await unpick(); await bar0.click(); await p.waitForTimeout(400);
    const mb = await menuOf(bar0);
    judge('a bar', mb, { bars: true, rolls: (r) => r.length >= 5, pass: ['baro.go.roll', 'baro.go.cause', 'baro.go.eq'], noPass: ['baro.go.bar'] }); // (검토 S7-138: 설비 분석 ↑ from a bar too)
    check(`a bar and another roll picked: the head says how it is read ("${mx.head.slice(0, 70)}")`, /섞여/.test(mx.head), mx.head);
    // 차례 7 걸음 1 (S7-47 §3 2): 넘기기 ▸ 원인 분석 from a bar — its roll becomes the pick and the 2판 window 원인 분석 opens (not
    //   the old frame) · then ▸ 설비 분석 from that roll — the 2판 설비 요약 opens and the pick stays (U-153)
    { const pressPass = async (loc, id) => { await loc.click({ button: 'right' }); await p.waitForTimeout(400);
        await p.locator('[data-testid=quick-menu] [data-cmd="pass"]').first().dispatchEvent('click'); await p.waitForTimeout(350);
        const label = ((await p.locator(`[data-testid=quick-menu] .core-submenu [data-cmd="${id}"]`).first().textContent()) ?? '').trim();
        await p.locator(`[data-testid=quick-menu] .core-submenu [data-cmd="${id}"]`).first().dispatchEvent('click'); await p.waitForTimeout(1500); return label; };
      const picked = async () => (await p.locator('[role=treeitem][aria-selected=true]').evaluateAll((l) => l.map((e) => `${e.getAttribute('aria-level')}:${(e.textContent ?? '').trim().split(/\s/)[0]}`))).join(',');
      const oldUrl0 = p.url();
      await unpick(); await bar0.click(); await p.waitForTimeout(400);
      const lc = await pressPass(bar0, 'baro.go.cause');
      const afterC = await picked(), causeWin = await p.getByTestId('cause-body').count(), stayed = p.url() === oldUrl0 && !(await p.locator('.legacy-frame, [data-testid=legacy]').count());
      const rollRow = p.locator('[role=treeitem][aria-level="4"][aria-selected=true]').first();
      const le = await pressPass(rollRow, 'baro.go.eq');
      const afterE = await picked(), eqWin = await p.getByTestId('eqsummary-body').count();
      check(`넘기기 ▸ "${lc}" from a bar: the pick ${afterC} (a roll) · 원인 분석 window ${causeWin} · stayed in the 2판 ${stayed} | ▸ "${le}" from that roll: 설비 요약 window ${eqWin} · the pick ${afterE} (unchanged)`,
        /이 bar 의 롤로/.test(lc) && /^4:/.test(afterC) && !afterC.includes(',') && causeWin >= 1 && stayed && /이 롤의 설비/.test(le) && eqWin >= 1 && afterE === afterC, { lc, afterC, causeWin, stayed, le, afterE, eqWin }); }
    console.log(`(said: the lines of each menu — top · under each line: ${sizes.join(' / ')})`);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
