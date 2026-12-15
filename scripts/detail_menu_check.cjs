// Slice ③-가 (UI_08 1장 · UI_07 E-48 · E-60 ~ E-79): the detail pane, the quick menu of a row, the explorer's run
// button and Enter (the default open command — off with the resolve's reason), Esc one step at a time from the frame.
// Headless Chrome against a built app (`?shell=v07`). Exit code 0 only when every check holds.
// Usage: NODE_PATH=frontend/node_modules node scripts/detail_menu_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { menuLine } = require('./lib/menuLine.cjs');
// (S4-61: a roll's NG bars are said apart — "롤 1 · bar 42 · NG 3")
const ngOf = (r) => (r.n_all > r.n_bars ? ` · NG ${r.n_all - r.n_bars}` : '');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const page = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    return p;
  };
  const row = (p, level, n) => p.locator(`[role=treeitem][aria-level="${level}"]`).nth(n);
  const foot = (p) => p.locator('[data-testid=explorer-foot] .t-body').first().textContent();
  const detail = (p) => p.locator('[data-testid=detail]');
  const head = (p) => p.locator('[data-testid=detail-head]').textContent();
  const menuIds = (p) => p.locator('[data-testid=quick-menu] [role=menuitem]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-cmd')));
  // (걸음 2-5 ②: a menu over twelve lines has its pick lines under one line '선택' — opened first when a pick line is asked for)
  const line = (p, id) => { const at = p.locator(`[data-testid=quick-menu] [data-cmd="${id}"]`); return {
    async open() { const fold = /^pick\./.test(id) ? 'pick' : /^(copy\.|baro\.)/.test(id) ? 'edit' : /^detail\./.test(id) ? 'detail' : null; /* (검토 S7-104 §2: 상세 ▸) */ if (!(await at.count()) && fold && (await p.locator(`[data-testid=quick-menu] [data-cmd="${fold}"]`).count())) { await (await menuLine(p, `${fold}`)).dispatchEvent('click'); await p.waitForTimeout(300); } return at; },
    async textContent() { return (await this.open()).first().textContent(); },
    async getAttribute(n) { return (await this.open()).first().getAttribute(n); },
    async click(o) { return (await this.open()).first().click(o); },
    async count() { return (await this.open()).count(); } }; };
  const windows = async (p) => (await W.wins(p)).length; // (rc5 #1: a hidden tab has no .core-win — the tab row counts)
  try {
    const a = await page();
    const api = await a.evaluate(async () => {
      const ds = await (await fetch('/api/datasets')).json();
      const id = ds.find((d) => d.default).id;
      return (await (await fetch(`/api/explorer?dataset=${id}`)).json());
    });
    const byName = (x, y) => x.localeCompare(y, 'ko', { numeric: true });
    const e0 = [...api.equipments].sort((x, y) => byName(x.equip, y.equip))[0];
    const p0 = [...e0.products].sort((x, y) => byName(x.product, y.product))[0];
    const r0 = [...p0.rolls].sort((x, y) => byName(x.roll, y.roll))[0];

    // ── the run button and Enter (E-75 · E-48 · Q10) ──
    const run = a.locator('.core-run-btn');
    check('E-75: nothing chosen — the run button is off with the reason ("먼저 탐색기에서 고르세요")',
      (await run.getAttribute('aria-disabled')) === 'true' && (await run.getAttribute('data-tip-off')) === '먼저 탐색기에서 고르세요', await run.getAttribute('data-tip-off'));
    await row(a, 2, 0).locator('.core-fold').click(); await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    await row(a, 4, 0).click(); await a.waitForTimeout(200);
    check('E-75: a roll chosen — on, named by the command ("FP 연속 차트 열기")', (await run.getAttribute('aria-disabled')) === null && (await run.textContent()) === 'FP 연속 차트 열기', await run.textContent());
    const w0 = await windows(a);
    await run.click(); await a.waitForTimeout(300);
    check('E-75: pressing it opens a window on the set', (await windows(a)) === w0 + 1, { w0, after: await windows(a) });
    await row(a, 4, 0).click(); await a.keyboard.press('Enter'); await a.waitForTimeout(300);
    check('E-48: Enter in the tree runs the same command — U-172 ②: the FP 연속 차트 open comes forward (no second one)', (await windows(a)) === w0 + 1 && (await a.locator('section.core-win.active').getAttribute('data-kind')) === 'fprun', { w0, after: await windows(a) });
    // over the kind's limit (20 rolls, refuse): off with the resolve's words
    const eqs = [...api.equipments].sort((x, y) => byName(x.equip, y.equip));
    let need = 0, k = 0;
    while (need <= 20 && k < eqs.length) { need += eqs[k].products.reduce((n, p) => n + p.rolls.length, 0); k++; }
    await a.click('.core-explorer [data-cmd="explorer.collapse"]'); await a.waitForTimeout(200);
    for (let i = 0; i < k; i++) {
      const eqRow = a.locator('[role=treeitem][aria-level="2"]', { hasText: eqs[i].equip }).first();
      await eqRow.locator('.core-fold').click(); await a.waitForTimeout(150);
    }
    for (let guard = 0; guard < 60; guard++) {
      const shut = a.locator('[role=treeitem][aria-level="3"][aria-expanded="false"]').first();
      if (!(await shut.count())) break;
      await shut.locator('.core-fold').click(); await a.waitForTimeout(80);
    }
    await row(a, 4, 0).click(); await a.keyboard.press('Meta+a'); await a.waitForTimeout(300);
    const offWords = await run.getAttribute('aria-disabled');
    const tipText = await run.getAttribute('data-tip-off');
    const picked = await foot(a);
    // (the FP run chart takes one model's rolls — U-49: rolls of several models are refused before their number counts;
    // "more than 20" is the resolve's unit tests — no model here has 20 rolls)
    check(`E-75 · E-77 · U-49: rolls of several models — off, in the kind's words ("설비 하나 · 제품 모델 하나의 롤만 …")`, offWords === 'true' && (tipText ?? '').startsWith('설비 하나 · 제품 모델 하나의 롤만 함께 봅니다 (U-49)'), { offWords, tipText, picked, need });

    // ── the quick menu (E-60 ~ E-72) ──
    await a.click('.core-explorer [data-cmd="explorer.collapse"]'); await a.waitForTimeout(150);
    await row(a, 2, 0).locator('.core-fold').click(); await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    await a.click('[data-cmd="explorer.unpick"]'); await a.waitForTimeout(100); // (a click on a chosen one only moves the current — #28)
    await row(a, 4, 1).click(); await a.waitForTimeout(150); // roll 2 chosen
    const before = await foot(a);
    await row(a, 4, 0).click({ button: 'right' }); await a.waitForTimeout(200);
    check('E-60: a right click opens the menu and does not change what is chosen', (await a.locator('[data-testid=quick-menu]').count()) === 1 && (await foot(a)) === before, { before, after: await foot(a) });
    const mh = await a.locator('.core-menu-head').textContent();
    check('E-61: the head is the row\'s whole name (roll · equipment · model)', mh === `${r0.roll.split('@')[0]} · ${e0.equip} · ${p0.product}`, mh);
    const ids = await menuIds(a);
    // (걸음 2-2 · 2-3: the other analyses one line each — open.in.<tab> — and 넘기기 ▸ ('pass') after the open lines, before the pick lines)
    const groupOf = (id) => (id.startsWith('open.') || id.startsWith('side.') || id === 'detail.show' || id === 'detail' || id === 'baro.filter' || id === 'fprun.spanZoom' ? 0 : id === 'pass' ? 0.5 : id.startsWith('pick.') || id === 'pick' ? 1 : id === 'copy.name' || id.startsWith('baro.') || id === 'edit' ? 2 : 3);
    // (night 12/15: S8-8 R-3 put [⤢ 확대] (fprun.spanZoom) in the menu's open group — place.menu 'open' — this list had not got it)
    check('E-72: groups in order — open → 넘기기 → pick → edit → other', ids.length >= 8 && ids.includes('pass') && ids.every((id, i) => i === 0 || groupOf(ids[i - 1]) <= groupOf(id)), ids);
    check('E-62: "FP 연속 차트 열기" with Enter beside it · "상세 보기" with "두 번 클릭"',
      (await line(a, 'open.fprun').textContent()) === 'FP 연속 차트 열기Enter' && (await line(a, 'detail.show').textContent()) === '상세 보기두 번 클릭', [await line(a, 'open.fprun').textContent(), await line(a, 'detail.show').textContent()]);
    check('E-69 · E-70: hide and delete stay, off, with their reasons (U-46 · U-45)',
      (await line(a, 'baro.hide').getAttribute('aria-disabled')) === 'true' && (await line(a, 'baro.delete').getAttribute('aria-disabled')) === 'true');
    check('the add line says "선택에 더하기" for a row not chosen', (await line(a, 'pick.toggle').textContent()) === '선택에 더하기', await line(a, 'pick.toggle').textContent());
    await a.keyboard.press('ArrowDown'); await a.waitForTimeout(80);
    const focusedLine = await a.evaluate(() => document.activeElement?.getAttribute('data-cmd'));
    check('the menu takes ↓ (the second line gets the focus)', focusedLine === ids[1], { focusedLine, ids: ids.slice(0, 3) });
    await a.keyboard.press('Escape'); await a.waitForTimeout(150);
    check('Esc ①: closes the menu — the focus goes back to the tree, the set as it was',
      (await a.locator('[data-testid=quick-menu]').count()) === 0 && (await a.evaluate(() => !!document.activeElement?.closest('[role=tree]'))) && (await foot(a)) === before);
    // the open line runs on the pressed row: the set becomes it, a window opens
    const w1 = await windows(a);
    await row(a, 4, 0).click({ button: 'right' }); await line(a, 'open.fprun').click(); await a.waitForTimeout(300);
    check('E-62: the open line opens on the pressed row (the set becomes it) — the FP 연속 차트 open comes forward (U-172 ②)', (await windows(a)) === w1 && (await foot(a)) === `롤 1 · bar ${r0.n_bars}${ngOf(r0)}`, { foot: await foot(a), w1, now: await windows(a) });
    // E-65 (review S4-11) → rc5 #1: "새 창으로 열기" — a new window of that row's default kind even when one is open, shown
    const n0 = await windows(a);
    await row(a, 4, 0).click({ button: 'right' }); await line(a, 'open.newWin').click(); await a.waitForTimeout(400);
    const n1 = await windows(a), sel = await a.locator('[data-area=tabs] [aria-selected=true]').getAttribute('data-tab-win').catch(() => null);
    const last = (await W.wins(a)).filter((x) => x.at === 'tab').map((x) => x.id);
    check('E-65: "새 창으로 열기" opens one more window (in use · shown) though one of the kind is open', n1 === n0 + 1 && !!sel && (await a.locator('section.core-win.active').getAttribute('data-win')) === sel, { n0, n1, sel, last });
    // pick below: a model's rolls (against the server)
    await row(a, 3, 0).click({ button: 'right' }); await line(a, 'pick.below').click(); await a.waitForTimeout(300);
    check('E-66: "아래 모두 선택" on a model picks its rolls', (await foot(a)).startsWith(`롤 ${p0.rolls.length} · bar ${p0.rolls.reduce((n, r) => n + r.n_bars, 0)}`), await foot(a));
    // equipment: the properties line is off ("다음 판에서")
    await row(a, 2, 0).click({ button: 'right' }); await a.waitForTimeout(150);
    check('E-71: on equipment "속성 (상세 창)" is off', (await line(a, 'detail.props').getAttribute('aria-disabled')) === 'true');
    await a.keyboard.press('Escape');
    // copy the name: said either way (U-96)
    await row(a, 4, 0).click({ button: 'right' }); await line(a, 'copy.name').click(); await a.waitForTimeout(400);
    const said = await a.locator('.core-say-float').textContent().catch(() => '');
    check('E-68: copying the name says whether it worked', /복사했습니다 — R|복사하지 못했습니다/.test(said ?? ''), said);
    // keyboard: Shift + F10 on the focused row
    await row(a, 4, 0).click(); await a.keyboard.press('Shift+F10'); await a.waitForTimeout(200);
    check('K-6: Shift + F10 opens the focused row\'s menu', (await a.locator('[data-testid=quick-menu]').count()) === 1);
    await a.keyboard.press('Escape');
    // clear: off when nothing is chosen
    await a.click('[data-cmd="explorer.unpick"]'); await a.waitForTimeout(150);
    await row(a, 4, 0).click({ button: 'right' }); await a.waitForTimeout(150);
    check('E-67: "선택 해제" off when nothing is chosen', (await line(a, 'pick.clear').getAttribute('aria-disabled')) === 'true');
    await a.keyboard.press('Escape');
    // E-74: the name field keeps the browser's own menu
    await a.click('[data-testid=explorer-filter]', { button: 'right' }); await a.waitForTimeout(150);
    check('E-74: no quick menu on the name field', (await a.locator('[data-testid=quick-menu]').count()) === 0);
    await a.keyboard.press('Escape'); await a.mouse.click(900, 600);

    // ── Esc: what is on top first, newest first, then one step at a time; the set is never emptied ──
    await row(a, 4, 0).click(); await a.waitForTimeout(100);
    await a.click('.core-explorer [data-cmd="explorer.filter"]'); await a.waitForTimeout(100);
    await row(a, 4, 1).click({ button: 'right' }); await a.waitForTimeout(150);
    await a.keyboard.press('Escape'); await a.waitForTimeout(100);
    const step1 = { menu: await a.locator('[data-testid=quick-menu]').count(), panel: await a.locator('[data-testid=explorer-panel]').count() };
    await a.keyboard.press('Escape'); await a.waitForTimeout(100);
    const step2 = { menu: await a.locator('[data-testid=quick-menu]').count(), panel: await a.locator('[data-testid=explorer-panel]').count() };
    await a.keyboard.press('Escape'); await a.keyboard.press('Escape'); await a.waitForTimeout(150);
    check('ARCH_05 6.7: Esc closes the newest on top (the menu), then the next (the panel); more Esc never empties the set',
      step1.menu === 0 && step1.panel === 1 && step2.panel === 0 && (await foot(a)).startsWith('롤 1'), { step1, step2, foot: await foot(a) });

    // ── the detail pane (UI_08 1장) ──
    check('D-1: closed at first', (await detail(a).count()) === 0);
    await a.keyboard.press('Meta+.'); await a.waitForTimeout(200);
    const tabs = await a.locator('[data-testid=detail] [role=tab]').evaluateAll((xs) => xs.map((x) => [x.textContent, x.getAttribute('aria-selected')]));
    check('D-26 · ② 라: an aside with four tabs (대상 · 선택 항목 · 결과 · 옵션), one selected', (await detail(a).getAttribute('aria-label')) === '상세 창'
      && tabs.map((x) => x[0]).join() === '대상,선택 항목,결과,옵션' && tabs.filter((x) => x[1] === 'true').length === 1, tabs);
    check('D-6: it follows the set — the head names it ("롤 1 · bar N · EQ · model")', ((h) => h === `롤 1 · bar ${r0.n_bars}${ngOf(r0)} · ${e0.equip} · ${p0.product}` || h.startsWith(`롤 1 · bar ${r0.n_bars}${ngOf(r0)} · ${e0.equip} · ${p0.product} · 대표 `))(await head(a)), await head(a)); // (검토 S7-103 §2: 대표 켬 — '· 대표 bar: …' after it)
    // (rc5 #5 · 검토 S7-83 §2: with a roll window drawn '대상' is its roll summary card — roll_target_check holds that; these
    // D-steps are the frame's own rows for the explorer's pick: the FP windows opened above closed first)
    await W.closeAll(a); await a.waitForTimeout(400);
    const rowsText = await a.locator('[data-testid=detail-body] .core-detail-rows').textContent();
    const [code, when] = r0.roll.split('@');
    check('D-22 · S4-15: the target tab — the roll\'s summary (its code and its time on two lines · bars · grade)', rowsText.includes(`롤${code}`) && rowsText.includes(when.replace('T', ' ')) && rowsText.includes(String(r0.n_bars)), rowsText);
    // S4-15: a value is cut only at its marks — a bar's uid (no mark in it, wider than the column) stays one line, ends
    // in "…", and the tooltip holds all of it
    await a.click('[data-cmd="explorer.unpick"]'); await a.waitForTimeout(100); // (a click inside a chosen roll only moves the current — #28)
    await row(a, 4, 0).locator('.core-fold').click(); await a.waitForTimeout(600);
    await row(a, 5, 0).click(); await a.waitForTimeout(250);
    const uid = await a.evaluate(() => {
      const dd = [...document.querySelectorAll('[data-testid=detail] .core-detail-rows dd')].find((x) => (x.textContent ?? '').includes('|Bar'));
      const ps = dd ? [...dd.querySelectorAll('.core-piece')] : [];
      return dd ? { lines: Math.round(dd.getBoundingClientRect().height / 20), cut: ps.some((x) => x.scrollWidth > x.clientWidth + 1), tip: dd.getAttribute('data-tip') } : null;
    });
    check('S4-15: a long value without marks stays one line, cut with "…", the whole in the tooltip', !!uid && uid.lines === 1 && uid.cut && (uid.tip ?? '').includes('|Bar'), uid);
    await row(a, 4, 0).locator('.core-fold').click(); await a.waitForTimeout(200);
    await row(a, 4, 0).click(); await a.waitForTimeout(200);
    const path = await a.locator('.core-detail-path').textContent();
    check('D-10: the path — equipment › model › roll', path === `${e0.equip} › ${p0.product} › ${r0.roll.split('@')[0]}`, path);
    await a.locator('.core-detail-path button', { hasText: p0.product }).click(); await a.waitForTimeout(200);
    check('D-10: pressing a step picks it', (await head(a)).includes(p0.product) && (await foot(a)) !== `롤 1 · bar ${r0.n_bars}${ngOf(r0)}`, await head(a));
    // tabs by keys
    await a.locator('[data-testid=detail] [role=tab][aria-selected=true]').focus(); await a.keyboard.press('ArrowRight'); await a.waitForTimeout(150);
    check('D-26: → moves to the next tab (선택 항목)', (await a.locator('[data-testid=detail] [role=tab][aria-selected=true]').textContent()) === '선택 항목');
    // a roll: the result tab says where the diagnosis is (Q4) — (a click inside the chosen model only moves the current
    // one, #28 — so let it go first)
    await a.click('[data-cmd="explorer.unpick"]'); await a.waitForTimeout(100);
    await row(a, 4, 0).click(); await a.waitForTimeout(150);
    await a.click('[data-testid=detail] [data-tab=result]'); await a.waitForTimeout(150);
    const result = await a.locator('[data-testid=detail-body]').textContent();
    // (S4-25 §2 (나): with a window that shows its own conclusion followed, that line first — then the rest in the old frame)
    check('Q4: a roll\'s result tab — the old frame and [진단 열기] (not emptied silently; a window\'s own conclusion first when it shows one)', (result.includes('진단은 옛 틀에서') || (result.includes('이 창의 결론') && result.includes('옛 틀에서'))) && result.includes('진단 열기'), result);
    // several (D-23): the sum and each
    await row(a, 4, 1).click({ modifiers: ['Meta'] }); await a.waitForTimeout(150);
    await a.click('[data-testid=detail] [data-tab=target]'); await a.waitForTimeout(150);
    const sum = await a.locator('[data-testid=detail-body]').textContent();
    check('D-23: two rolls — a sum line and each', sum.startsWith('합롤 2 · bar') && sum.includes(r0.roll.split('@')[0]), sum.slice(0, 80));
    // pin (Q2): pinned keeps what it showed; a new pick does not move it; unpinned follows again
    const pinnedHead = await head(a);
    await a.click('[data-cmd="detail.pin"]'); await a.waitForTimeout(100);
    await row(a, 4, 2).click(); await a.waitForTimeout(150);
    const whilePinned = await head(a);
    const pressed = await a.getAttribute('[data-cmd="detail.pin"]', 'aria-pressed');
    await a.click('[data-cmd="detail.pin"]'); await a.waitForTimeout(150);
    check('D-7 · Q2: pinned — a new pick does not move it (aria-pressed); unpinned — it follows again', whilePinned === pinnedHead && pressed === 'true' && (await head(a)) !== pinnedHead,
      { pinnedHead, whilePinned, pressed, after: await head(a) });
    // pinned with a window in use, that window closed → said + [고정 풀기]
    if (!(await a.locator('.core-win:not(.core-win-empty)').count())) { await a.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await a.click('.core-ribbon [data-cmd="open.fprun"]'); await a.waitForTimeout(1500); } // (the windows were closed for the D-steps)
    await a.locator('.core-win:not(.core-win-empty)').first().click(); await a.waitForTimeout(100);
    await a.click('[data-cmd="detail.pin"]');
    await a.locator('.core-win:not(.core-win-empty)').first().locator('[data-cmd="win.close"]').click(); await a.waitForTimeout(200);
    await a.click('[data-testid=detail] [data-tab=result]'); await a.waitForTimeout(150);
    const closedSay = await a.locator('[data-testid=detail-body]').textContent();
    check('Q2: the pinned window closed — said, with [고정 풀기]', closedSay.includes('고정한 창이 닫혔습니다') && closedSay.includes('고정 풀기'), closedSay);
    await a.locator('[data-testid=detail-body] button', { hasText: '고정 풀기' }).click(); await a.waitForTimeout(100);
    // width (Q1): 300 at 1920 · 260 ~ 560 · kept
    const w300 = (await detail(a).boundingBox()).width;
    const g = await a.locator('[data-testid=detail-grip]').boundingBox();
    await a.mouse.move(g.x + 3, g.y + 300); await a.mouse.down(); await a.mouse.move(g.x - 600, g.y + 300, { steps: 5 }); await a.mouse.up(); await a.waitForTimeout(150);
    const wMax = (await detail(a).boundingBox()).width;
    const g2 = await a.locator('[data-testid=detail-grip]').boundingBox();
    await a.mouse.move(g2.x + 3, g2.y + 300); await a.mouse.down(); await a.mouse.move(g2.x + 600, g2.y + 300, { steps: 5 }); await a.mouse.up(); await a.waitForTimeout(150);
    const wMin = (await detail(a).boundingBox()).width;
    const g3 = await a.locator('[data-testid=detail-grip]').boundingBox();
    await a.mouse.move(g3.x + 3, g3.y + 300); await a.mouse.down(); await a.mouse.move(g3.x - 100, g3.y + 300, { steps: 5 }); await a.mouse.up(); await a.waitForTimeout(150);
    const wKept = (await detail(a).boundingBox()).width;
    check('Q1: width 300 at first · dragged 260 ~ 560', Math.abs(w300 - 300) < 2 && Math.abs(wMax - 560) < 2 && Math.abs(wMin - 260) < 2, { w300, wMax, wMin });
    await a.reload({ waitUntil: 'networkidle' }); await a.waitForTimeout(1200);
    check('D-1 · D-9: open and width kept over a reload', (await detail(a).count()) === 1 && Math.abs((await detail(a).boundingBox()).width - wKept) < 2, { wKept });
    // D-8: Esc closes it when the focus is in it and nothing else is let go (the current one first — 6.7 ④ ⑦); ✕ closes
    await a.locator('[data-testid=detail-body]').focus();
    let escs = 0;
    while ((await detail(a).count()) && escs < 4) { await a.keyboard.press('Escape'); await a.waitForTimeout(120); escs++; }
    check('D-8: Esc with the focus in it — lets go the current one first, then closes it; the set stays', (await detail(a).count()) === 0 && escs >= 2 && (await foot(a)) !== '선택한 것이 없습니다',
      { escs, foot: await foot(a) });
    await a.keyboard.press('Control+.'); await a.waitForTimeout(150);
    await a.click('[data-cmd="detail.close"]'); await a.waitForTimeout(150);
    check('D-8: ✕ closes it', (await detail(a).count()) === 0);
    // double click a row (D-2): the pane opens on it
    await a.click('[data-cmd="explorer.unpick"]'); await a.click('.core-explorer [data-cmd="explorer.collapse"]'); await a.waitForTimeout(150);
    await row(a, 2, 0).locator('.core-fold').click(); await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    await row(a, 4, 0).dblclick(); await a.waitForTimeout(200);
    check('D-2: a double click opens the pane on that row', (await detail(a).count()) === 1 && (await head(a)).startsWith('롤 1'), await head(a).catch(() => null));

    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
