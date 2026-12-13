// The 2판 explorer around the tree, stage 4 step 2 ②-b (UI_07 — the E-numbers still open after ②-a): the head's four
// buttons, the filter panel and chips, sort by time, collapse all, close and show again, width, what is kept, the foot's
// summary and [✕ 선택 해제], the data sets read again when their list changes, no data at all. Then the speed on the
// data set in use (REQ-탐색기-7 — 롤 874 · bar 27,749): opening, picking, scrolling. Headless Chrome against a built
// app (`?shell=v07`). Exit code 0 only when every check holds; the measured values are printed and written as JSON.
// Usage: NODE_PATH=frontend/node_modules node scripts/explorer_check.cjs <base url> [out json]
const { chromium } = require('playwright');
// (S4-61: a roll's NG bars are said apart — "롤 1 · bar 42 · NG 3")
const ngOf = (r) => (r.n_all > r.n_bars ? ` · NG ${r.n_all - r.n_bars}` : '');
const fs = require('fs');

const BASE = process.argv[2];
const OUT = process.argv[3];
const GRADE = { A: 1, B: 2, C: 3, D: 4, E: 5 };

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const measured = {};
  const open = async (c = ctx) => {
    const p = await c.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    return p;
  };
  const rows = (p) => p.evaluate(() => [...document.querySelectorAll('[role=treeitem]')].map((x) => ({
    level: Number(x.getAttribute('aria-level')), text: x.querySelector('.core-row-label')?.textContent ?? '', open: x.getAttribute('aria-expanded'),
    mark: x.querySelector('.core-row-mark')?.textContent ?? '', count: x.querySelector('.core-row-count')?.textContent ?? '', key: x.getAttribute('data-key'),
  })));
  const row = (p, level, n) => p.locator(`[role=treeitem][aria-level="${level}"]`).nth(n);
  const btn = (p, id) => p.locator(`.core-explorer [data-cmd="explorer.${id}"]`);
  const chips = (p) => p.locator('[data-testid=explorer-chips] .core-chip').allTextContents();
  const foot = (p) => p.locator('[data-testid=explorer-foot] .t-body').first().textContent();
  try {
    const a = await open();
    const api = await a.evaluate(async () => {
      const ds = await (await fetch('/api/datasets')).json();
      const id = ds.find((d) => d.default).id;
      return { id, list: ds.length, tree: await (await fetch(`/api/explorer?dataset=${id}`)).json() };
    });

    // E-37 · E-87: the head's four buttons, each with a name
    const names = await a.locator('.core-explorer-tools button').evaluateAll((xs) => xs.map((x) => x.getAttribute('aria-label')));
    check('E-37 · E-87: the head has four buttons, each named (필터 · 정렬 · 모두 접기 · 탐색기 닫기)', names.length === 4 && names.every(Boolean), names);

    // E-33 · E-27 · E-32 · E-31: the panel (a dialog) — grade B or worse
    await btn(a, 'filter').click(); await a.waitForTimeout(200);
    check('E-33 · E-87: the filter panel is a dialog with the grade and bar-count groups', await a.locator('[data-testid=explorer-panel][role=dialog] [role=group]').count() === 2);
    await a.click('[data-filter="grade:C"]'); await a.waitForTimeout(300);
    check('E-32: something filtered → the filter button pressed', (await btn(a, 'filter').getAttribute('aria-pressed')) === 'true');
    check('E-31: the chip says it', (await chips(a)).some((c) => c.includes('등급') && c.includes('C 이하')), await chips(a));
    await a.keyboard.press('Escape'); await a.waitForTimeout(150); // focus is in the panel (the choice just pressed)
    check('E-33: Esc closes the panel (the chips stay)', await a.locator('[data-testid=explorer-panel]').count() === 0 && (await chips(a)).length === 1);
    await btn(a, 'filter').click(); await a.waitForTimeout(100); await btn(a, 'filter').click(); await a.waitForTimeout(150);
    check('E-33: the filter button closes it too', await a.locator('[data-testid=explorer-panel]').count() === 0);
    // which equipment has any roll at C or worse — only those stay (E-29)
    const keepEq = api.tree.equipments.filter((e) => e.products.some((p) => p.rolls.some((r) => r.worst && GRADE[r.worst] >= 3))).length;
    // count equipment rows over the whole (virtual) list by scrolling
    const allRows = async (p) => {
      const seen = new Map();
      const h = await p.evaluate(() => document.querySelector('[role=tree]').scrollHeight);
      for (let y = 0; y <= h; y += 600) {
        await p.evaluate((y) => { document.querySelector('[role=tree]').scrollTop = y; }, y); await p.waitForTimeout(60);
        for (const r of await rows(p)) seen.set(r.key, r);
      }
      await p.evaluate(() => { document.querySelector('[role=tree]').scrollTop = 0; }); await p.waitForTimeout(60);
      return [...seen.values()];
    };
    const filteredEqs = (await allRows(a)).filter((x) => x.level === 2);
    check('E-29: filtering hides equipment left without rolls (counted against the server)', filteredEqs.length === keepEq && keepEq < api.tree.equipments.length, { shown: filteredEqs.length, expected: keepEq });
    const firstEq = [...api.tree.equipments].sort((x, y) => x.equip.localeCompare(y.equip, 'ko', { numeric: true }))
      .find((e) => e.products.some((p) => p.rolls.some((r) => r.worst && GRADE[r.worst] >= 3)));
    const passing = firstEq.products.reduce((n, p) => n + p.rolls.filter((r) => r.worst && GRADE[r.worst] >= 3).length, 0);
    const eqRow = (await rows(a)).find((x) => x.level === 2);
    check('E-29 · E-5: while filtering, an equipment counts the rolls that pass (against the server)', eqRow.text === firstEq.equip && eqRow.count === `롤 ${passing}`, { row: eqRow, passing });
    // open the first equipment and model: every roll there is C or worse
    await row(a, 2, 0).locator('.core-fold').click(); await a.waitForTimeout(200);
    await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    const rollMarks = (await rows(a)).filter((x) => x.level === 4).map((x) => x.mark);
    check('E-27: only rolls whose lowest grade is C or worse', rollMarks.length > 0 && rollMarks.every((m) => GRADE[m] >= 3), rollMarks);
    // the chip's ✕ lets it go
    await a.locator('[data-testid=explorer-chips] .core-chip-x').first().click(); await a.waitForTimeout(300);
    check('E-31: the chip ✕ lets that filter go (button no longer pressed)', (await chips(a)).length === 0 && (await btn(a, 'filter').getAttribute('aria-pressed')) === 'false');

    // E-28: bars 50 or more
    await btn(a, 'filter').click(); await a.click('[data-filter="bars:50"]'); await btn(a, 'filter').click(); await a.waitForTimeout(300);
    const counts = (await rows(a)).filter((x) => x.level === 4).map((x) => Number(x.count.replace(/\D/g, '')));
    check('E-28: only rolls with 50 bars or more', counts.length > 0 && counts.every((n) => n >= 50), counts);
    await a.locator('[data-testid=explorer-chips] .core-chip-x').first().click(); await a.waitForTimeout(200);

    // E-26: a name opens the path to what matches (a roll code — its equipment and model open by themselves)
    await a.fill('[data-testid=explorer-filter]', ''); await btn(a, 'collapse').click(); await a.waitForTimeout(200);
    const target = api.tree.equipments[5].products[0].rolls[0].roll.split('@')[0];
    await a.fill('[data-testid=explorer-filter]', target); await a.waitForTimeout(400);
    const auto = await rows(a);
    check('E-26: a roll name opens its path for the view (no click)', auto.some((x) => x.level === 4 && x.text === target), auto.map((x) => `${x.level}:${x.text}`).slice(0, 6));
    await a.fill('[data-testid=explorer-filter]', ''); await a.waitForTimeout(300);
    check('E-26: the path opened for the view is not kept (the filter gone → closed again)', !(await rows(a)).some((x) => x.level === 4 && x.text === target));

    // E-34: no result → the words and [필터 풀기] (text · grade · bars · sort back)
    await btn(a, 'filter').click(); await a.click('[data-filter="grade:D"]'); await btn(a, 'filter').click();
    await a.fill('[data-testid=explorer-filter]', 'zzzz-none'); await a.waitForTimeout(300);
    check('E-34: no result — the words', await a.locator('[data-testid=tree-none]').isVisible());
    await a.click('[data-testid=tree-none] button'); await a.waitForTimeout(300);
    check('E-34: [필터 풀기] lets everything go (text · chips)', (await a.inputValue('[data-testid=explorer-filter]')) === '' && (await chips(a)).length === 0 && (await rows(a)).filter((x) => x.level === 2).length > 3);

    // E-38: collapse all
    await row(a, 2, 0).locator('.core-fold').click(); await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    await btn(a, 'collapse').click(); await a.waitForTimeout(200);
    const afterCollapse = await rows(a);
    check('E-38: collapse all — the data set stays open, nothing below the equipment', afterCollapse[0].open === 'true' && !afterCollapse.some((x) => x.level >= 3), afterCollapse.slice(0, 4));

    // E-78 · E-79: the foot — a roll picked, then [✕ 선택 해제]
    await row(a, 2, 0).locator('.core-fold').click(); await row(a, 3, 0).locator('.core-fold').click(); await a.waitForTimeout(300);
    const r0 = api.tree.equipments[0].products.slice().sort((x, y) => x.product.localeCompare(y.product, 'ko', { numeric: true }))[0].rolls.slice().sort((x, y) => x.roll.localeCompare(y.roll, 'ko', { numeric: true }))[0];
    await row(a, 4, 0).click(); await a.waitForTimeout(200);
    check('E-78: the foot says what is chosen ("롤 1 · bar N" — N from the server)', (await foot(a)) === `롤 1 · bar ${r0.n_bars}${ngOf(r0)}`, await foot(a));
    { // (S4-61 · 검토 S4-30 (나): the roll's line stays "bar N"; its NG bars in the count's tooltip — "bar 45 — 정상 42 · NG 3")
      const cnt = a.locator('[role=treeitem][aria-level="4"] .core-row-count').first();
      const words = (await cnt.textContent())?.trim();
      await cnt.hover(); await a.waitForTimeout(900);
      const tipWords = ((await a.locator('.core-tip').textContent().catch(() => '')) ?? '').trim();
      const ng = r0.n_all - r0.n_bars;
      check(`S4-61: the roll's line "${words}" · its tooltip "${tipWords}"`, words === `bar ${r0.n_bars}` && (ng ? tipWords === `bar ${r0.n_all} — 정상 ${r0.n_bars} · NG ${ng}` : tipWords === ''), { words, tipWords, ng });
      await a.mouse.move(5, 5); await a.waitForTimeout(300);
    }
    // S4-12: the window head names what it draws — the same words as the foot's right ("EQ · model"), not the data set
    await a.click('.core-rbtn[data-cmd^="open."]'); await a.waitForTimeout(300);
    const head = await a.locator('.core-win-target').first().textContent();
    const right = await a.locator('[data-testid=explorer-foot] .t-label').first().textContent();
    check('S4-12: the window head\'s target is the set\'s name (EQ · model), not the data set\'s', (head === right || right.startsWith(head + ' · 대표 ')) && /^EQ\d+ · /.test(head), { head, right }); // (검토 S7-103 §2: 대표 켬(U-174) — the foot's right adds '· 대표 bar: …' after the set's name)
    await a.click('.core-win [data-cmd="win.close"]');
    await a.click('[data-cmd="explorer.unpick"]'); await a.waitForTimeout(200);
    check('E-79: [✕ 선택 해제] empties it', (await foot(a)) === '선택한 것이 없습니다' && (await a.locator('[role=treeitem].picked').count()) === 0, await foot(a));

    // E-3: equipment and rolls carry their unit colour, bars and models plain
    const iconColors = await a.evaluate(() => {
      const c = (lvl) => { const r = document.querySelector(`[role=treeitem][aria-level="${lvl}"] .core-row-icon`); return r ? getComputedStyle(r).color : null; };
      return { eq: c(2), model: c(3), roll: c(4), text: getComputedStyle(document.querySelector('[role=treeitem][aria-level="3"] .core-row-label')).color };
    });
    check('E-3: equipment and roll icons in their unit colours, a model\'s in the text colour', iconColors.eq !== iconColors.text && iconColors.roll !== iconColors.text && iconColors.eq !== iconColors.roll && iconColors.model === iconColors.text, iconColors);

    // E-23 · E-80: drag the width — kept after a reload; E-22: the filter kept, the text not
    const grip = await a.locator('[data-testid=explorer-grip]').boundingBox();
    const w0 = (await a.locator('.core-explorer').boundingBox()).width;
    await a.mouse.move(grip.x + 3, grip.y + 200); await a.mouse.down(); await a.mouse.move(grip.x + 83, grip.y + 200, { steps: 5 }); await a.mouse.up(); await a.waitForTimeout(200);
    const w1 = (await a.locator('.core-explorer').boundingBox()).width;
    check('E-80: dragging the grip widens the explorer (from 260 at 1920 — Q7)', Math.abs(w0 - 260) < 2 && w1 > w0 + 60, { w0, w1 });
    // S4-11 · Q7: dragged 220 ~ 420 — far right stops at 420, far left at 220
    const g2 = await a.locator('[data-testid=explorer-grip]').boundingBox();
    await a.mouse.move(g2.x + 3, g2.y + 200); await a.mouse.down(); await a.mouse.move(g2.x + 600, g2.y + 200, { steps: 5 }); await a.mouse.up(); await a.waitForTimeout(150);
    const wMax = (await a.locator('.core-explorer').boundingBox()).width;
    const g3 = await a.locator('[data-testid=explorer-grip]').boundingBox();
    await a.mouse.move(g3.x + 3, g3.y + 200); await a.mouse.down(); await a.mouse.move(g3.x - 600, g3.y + 200, { steps: 5 }); await a.mouse.up(); await a.waitForTimeout(150);
    const wMin = (await a.locator('.core-explorer').boundingBox()).width;
    check('S4-11 · Q7: the width runs 220 ~ 420', Math.abs(wMax - 420) < 2 && Math.abs(wMin - 220) < 2, { wMax, wMin });
    const g4 = await a.locator('[data-testid=explorer-grip]').boundingBox();
    await a.mouse.move(g4.x + 3, g4.y + 200); await a.mouse.down(); await a.mouse.move(g4.x + 103, g4.y + 200, { steps: 5 }); await a.mouse.up(); await a.waitForTimeout(150);
    const w1b = (await a.locator('.core-explorer').boundingBox()).width;
    await btn(a, 'filter').click(); await a.click('[data-filter="bars:20"]'); await btn(a, 'filter').click();
    await a.fill('[data-testid=explorer-filter]', 'EQ0'); await a.waitForTimeout(300);
    await a.reload({ waitUntil: 'networkidle' }); await a.waitForTimeout(1200);
    const w2 = (await a.locator('.core-explorer').boundingBox()).width;
    check('E-23: the width is kept', Math.abs(w2 - w1b) < 2, { w1b, w2 });
    check('E-22: the filter is kept, the name text is not', (await chips(a)).some((c) => c.includes('20개 이상')) && (await a.inputValue('[data-testid=explorer-filter]')) === '', await chips(a));
    await a.locator('[data-testid=explorer-chips] .core-chip-x').first().click(); await a.waitForTimeout(200);

    // E-39 · E-24 · E-85: close — the board widens; 보기 › 탐색기 shows it again; kept over a reload
    const boardW0 = (await a.locator('.core-board-wrap').boundingBox()).width;
    await btn(a, 'close').click(); await a.waitForTimeout(200);
    const boardW1 = (await a.locator('.core-board-wrap').boundingBox()).width;
    check('E-39: closing hides the explorer and the board takes the room', (await a.locator('.core-explorer').count()) === 0 && boardW1 > boardW0 + 150, { boardW0, boardW1 });
    await a.reload({ waitUntil: 'networkidle' }); await a.waitForTimeout(1000);
    check('E-24: hidden is kept over a reload', (await a.locator('.core-explorer').count()) === 0);
    await a.click('[role=tab]:has-text("보기")'); await a.waitForTimeout(150);
    await a.click('[data-cmd="cmd.explorer"]'); await a.waitForTimeout(300);
    check('E-85: 보기 › 탐색기 shows it again', (await a.locator('.core-explorer').count()) === 1);
    await a.close();

    // E-30: by time — the server's answer with the first model's roll times reversed (in the data set in use every
    // model's rolls are named in time order, so name order and time order would agree)
    const ctx30 = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    let model = null;
    await ctx30.route('**/api/explorer?*', async (route) => {
      const r = await route.fetch(); const tree = await r.json();
      const e0 = [...tree.equipments].sort((x, y) => x.equip.localeCompare(y.equip, 'ko', { numeric: true }))[0];
      const p0 = [...e0.products].sort((x, y) => x.product.localeCompare(y.product, 'ko', { numeric: true }))[0];
      const starts = p0.rolls.map((x) => x.start).sort();
      const byName = [...p0.rolls].sort((x, y) => x.roll.localeCompare(y.roll, 'ko', { numeric: true }));
      byName.forEach((x, i) => { x.start = starts[starts.length - 1 - i]; });
      model = { byName: byName.map((x) => x.roll.split('@')[0]), byTime: [...byName].reverse().map((x) => x.roll.split('@')[0]) };
      await route.fulfill({ response: r, json: tree });
    });
    const s30 = await open(ctx30);
    await s30.locator('[role=treeitem][aria-level="2"]').nth(0).locator('.core-fold').click(); await s30.waitForTimeout(200);
    await s30.locator('[role=treeitem][aria-level="3"]').nth(0).locator('.core-fold').click(); await s30.waitForTimeout(300);
    const byNameShown = (await rows(s30)).filter((x) => x.level === 4).map((x) => x.text.replace(/ [★◆◇]$/, '')); // (검토 S7-103 §2: 대표 켬 — a roll's mark after its name)
    await btn(s30, 'sort').click(); await s30.waitForTimeout(300);
    const byTimeShown = (await rows(s30)).filter((x) => x.level === 4).map((x) => x.text.replace(/ [★◆◇]$/, '')); // (검토 S7-103 §2: 대표 켬 — a roll's mark after its name)
    check("E-30: rolls by name, then by time (the roll's first bar — the times from the server)", !!model && model.byName.length > 1 && byNameShown.join() === model.byName.join() && byTimeShown.join() === model.byTime.join(),
      { byNameShown, byTimeShown, model });
    check('E-30 · E-31 · E-32: the sort button pressed, the chip "시간순"; sorting is not "filtered"',
      (await btn(s30, 'sort').getAttribute('aria-pressed')) === 'true' && (await chips(s30)).includes('시간순') && (await btn(s30, 'filter').getAttribute('aria-pressed')) === 'false', await chips(s30));
    await btn(s30, 'sort').click(); await s30.waitForTimeout(200);
    await ctx30.close();

    // E-13: the data sets' list changes → read again (another set appears below) — the server's answer is changed here
    const c = await open();
    const otherRows = async () => (await allRows(c)).filter((x) => x.level === 1).length;
    const before13 = await otherRows();
    await c.route('**/api/datasets', async (route) => {
      const r = await route.fetch(); const list = await r.json();
      list.push({ id: 'ffffffffff', name: '새로 받은 자료', n_bars: 3, default: false });
      await route.fulfill({ response: r, json: list });
    });
    await c.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await c.waitForTimeout(800);
    const after13 = await otherRows();
    check('E-13: a changed list of data sets is read again (one more row below)', after13 === before13 + 1, { before13, after13, api: api.list });
    await c.close();

    // E-18: no data at all — the words and the two ways
    const ctx2 = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx2.route('**/api/datasets', (route) => route.fulfill({ json: [] }));
    const e = await open(ctx2);
    const empty = await e.locator('[data-testid=explorer-empty]').textContent().catch(() => null);
    check('E-18: no data — "받아 둔 자료가 없습니다" + [DB 연결] [파일 불러오기]', !!empty && empty.includes('받아 둔 자료가 없습니다') && empty.includes('DB 연결') && empty.includes('파일 불러오기'), empty);
    await ctx2.close();

    // REQ-탐색기-7 — the speed on the data set in use: first rows · open every equipment and model · pick · scroll
    const ctx3 = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    const s = await ctx3.newPage();
    s.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    const t0 = Date.now();
    await s.goto(`${BASE}/?shell=v07`);
    await s.waitForSelector('[role=treeitem][aria-level="2"]', { timeout: 20000 });
    measured.firstRowsMs = Date.now() - t0;
    // open: each click until its rows are painted (the next frame after the row says expanded)
    const opens = [];
    const clickOpen = async (loc) => {
      const ms = await loc.evaluate(async (el) => {
        const t = performance.now();
        el.querySelector('.core-fold').click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return performance.now() - t;
      });
      opens.push(ms);
    };
    for (let guard = 0; guard < 2000; guard++) {
      const shut = s.locator('[role=treeitem][aria-expanded="false"]:is([aria-level="2"],[aria-level="3"])').first();
      if (await shut.count()) { await clickOpen(shut); continue; }
      const moved = await s.evaluate(() => { const t = document.querySelector('[role=tree]'); const y = t.scrollTop; t.scrollTop = y + t.clientHeight - 60; return t.scrollTop !== y; });
      if (!moved) break;
      await s.waitForTimeout(30);
    }
    const q = (xs, p) => { const v = [...xs].sort((x, y) => x - y); return v[Math.min(v.length - 1, Math.floor(p * v.length))]; };
    measured.openClicks = opens.length;
    measured.openMedianMs = +q(opens, 0.5).toFixed(1); measured.openP95Ms = +q(opens, 0.95).toFixed(1); measured.openMaxMs = +Math.max(...opens).toFixed(1);
    measured.rowsAllOpen = await s.evaluate(() => Math.round(document.querySelector('[role=tree]').scrollHeight / 28));
    check('REQ-탐색기-7: every equipment and model opened (149 + 357 — the rolls 874 shown)', opens.length === 149 + 357, opens.length);
    // scroll the whole open tree with the wheel: frame times
    await s.evaluate(() => { document.querySelector('[role=tree]').scrollTop = 0; });
    const box = await s.locator('[role=tree]').boundingBox();
    await s.mouse.move(box.x + 100, box.y + 300);
    await s.evaluate(() => { window.__f = []; let last = performance.now(); const tick = (t) => { window.__f.push(t - last); last = t; if (window.__f.length < 100000) window.__rf = requestAnimationFrame(tick); }; window.__rf = requestAnimationFrame(tick); });
    for (let i = 0; i < 120; i++) { await s.mouse.wheel(0, 400); await s.waitForTimeout(16); }
    const frames = await s.evaluate(() => { cancelAnimationFrame(window.__rf); return window.__f.slice(2); });
    measured.scrollFrames = frames.length; measured.scrollFrameP95Ms = +q(frames, 0.95).toFixed(1); measured.scrollFrameMaxMs = +Math.max(...frames).toFixed(1);
    measured.domRowsWhileOpen = await s.locator('[role=treeitem]').count();
    // pick: a click on a roll · then Ctrl + A — every roll (874)
    await s.evaluate(() => { document.querySelector('[role=tree]').scrollTop = 0; }); await s.waitForTimeout(100);
    const rollRow = s.locator('[role=treeitem][aria-level="4"]').first();
    measured.pickOneMs = +(await rollRow.evaluate(async (el) => { const t = performance.now(); el.querySelector('.core-row-label').click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t; })).toFixed(1);
    await rollRow.click(); await s.waitForTimeout(100); // (a real click — the tree takes the keys)
    const tA = Date.now();
    await s.keyboard.press('Control+a');
    await s.waitForFunction(() => document.querySelector('[data-testid=explorer-foot] .t-body')?.textContent?.startsWith('롤 874'), null, { timeout: 20000 }).catch(() => {});
    measured.pickAllRollsMs = Date.now() - tA;
    const footAll = await s.locator('[data-testid=explorer-foot] .t-body').first().textContent();
    check('REQ-탐색기-7: Ctrl + A on a roll picks all 874 (the foot counts their 27,749 bars · S4-61: NG 2,613 apart)', /^롤 874 · bar 27,?749 · NG 2,?613$/.test(footAll), footAll);
    // a roll's bars: the biggest roll's open (server read included)
    const tB = Date.now();
    await rollRow.locator('.core-fold').click();
    await s.waitForSelector('[role=treeitem][aria-level="5"]', { timeout: 20000 });
    measured.openRollBarsMs = Date.now() - tB;
    await ctx3.close();
    // the values received (REVIEW_S4_6): open p95 ≤ 100 ms · scroll frame p95 ≤ 33 ms · Ctrl + A ≤ 200 ms · DOM rows ≤ shown + 16
    measured.rowsShown = Math.ceil(box.height / 28);
    check('REQ-탐색기-7 (받은 값): opening p95 ≤ 100 ms · scrolling frame p95 ≤ 33 ms · Ctrl + A ≤ 200 ms · DOM rows ≤ shown + 16',
      measured.openP95Ms <= 100 && measured.scrollFrameP95Ms <= 33 && measured.pickAllRollsMs <= 200 && measured.domRowsWhileOpen <= measured.rowsShown + 16, measured);

    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  console.log('measured', JSON.stringify(measured));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(measured, null, 1));
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
