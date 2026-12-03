// (걸음 15: done — no `?unfinished`.) 5단계 차례 3-가 (S5_차례3가_걸음0_매트릭스.md): the roll matrix as a 2판 window — step by step.
// Steps 1 ~ 3: on the 롤 분석 tab (big — the 개요 group) — one button (the ribbon's old-frame row gone). Step 4: the model's
// rolls drawn (rc8's MatrixPanel) · a row head picks that roll · a cell that bar (the frame's pick) · with the cards on one
// model the matrix is asked once.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2], OUT = process.argv[3]; // (OUT: a picture after step 4 — through shot_guard)
const { shot } = require('./shot_guard.cjs');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    const asked = { matrix: 0 };
    p.on('request', (r) => { if (/\/matrix\?/.test(r.url())) asked.matrix++; });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const named = await p.locator('.core-ribbon [data-cmd]').evaluateAll((l) => l.filter((e) => (e.textContent ?? '').trim() === '롤 매트릭스').map((e) => e.getAttribute('data-cmd')));
    check(`steps 1 ~ 3: 롤 매트릭스 on the 롤 분석 tab — one button (${named.join(' · ')})`, named.length === 1 && named[0] === 'open.rollmatrix', named);
    // 걸음 4: the model picked → the matrix (and the three cards: one question)
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(3, 0).click(); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const m0 = asked.matrix;
    for (const id of ['rollmatrix', 'rollsum', 'rollcmp', 'rollstats']) { await p.click(`.core-ribbon [data-cmd="open.${id}"]`); await p.waitForTimeout(400); }
    const body = p.getByTestId('matrix-body');
    await body.locator('[data-testid=mx-main]').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const rows = Number(await body.getAttribute('data-nrows'));
    check(`step 4: the model's rolls drawn (${rows} row names) · the matrix asked ${asked.matrix - m0} time(s) for the matrix and the three cards`, rows >= 5 && asked.matrix - m0 === 1, { rows, asked: asked.matrix - m0 });
    { // review S5-4 ⑥ ⑧: no button of the matrix's own in the window (− · + · 맞춤 · 선택 해제 — the frame's) · no help line
      const own = await body.locator('.mx button').count(), hint = await body.getByTestId('mx-hint').count();
      check(`S5-4 ⑥ ⑧: the matrix's own buttons ${own} · its help line ${hint} (the frame's tool row · menu · [?])`, own === 0 && hint === 0, { own, hint });
    }
    { // 걸음 12 (S4-24 §2 · S5-4 ⑦): dark — the matrix's panels on the theme's paper (not rc8's white) · no word under 12 px
      if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('.core-merged-right [data-cmd="theme"]'); await p.waitForTimeout(500); }
      const look = await body.evaluate((e) => {
        const bgs = [...e.querySelectorAll('.panel')].map((x) => getComputedStyle(x).backgroundColor);
        let small = 0; for (const el of e.querySelectorAll('*')) if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) small++;
        return { bgs, small };
      });
      check(`step 12: dark — the matrix's panels (${[...new Set(look.bgs)].join(' · ')}) not white · words under 12 px ${look.small}`, look.bgs.length > 0 && look.bgs.every((c) => c !== 'rgb(255, 255, 255)') && look.small === 0, look);
    }
    // a row head → that roll · a cell → that bar (the frame's pick — the explorer's foot names it)
    // (the model is the group's member: a roll · bar inside it becomes the current one — ARCH_02, as the explorer)
    const cur = () => p.locator('[role=treeitem][aria-current]').evaluateAll((l) => l.map((e) => (e.textContent ?? '').slice(0, 14)).join(','));
    const hb = await body.getByTestId('mx-head').boundingBox();
    await p.mouse.click(hb.x + 30, hb.y + 12 + 24 * 1); await p.waitForTimeout(900);
    const c1 = await cur(), r1 = await body.getAttribute('data-rolls');
    const mb = await body.getByTestId('mx-main').boundingBox();
    await p.mouse.click(mb.x + 10, mb.y + 12); await p.waitForTimeout(900);
    const c2 = await cur(), s2 = await body.getAttribute('data-sel');
    check(`step 4: a row head → its roll the current one, drawn chosen (${r1}) · a cell → its bar (${s2})`, /^R00101001@/.test(r1 ?? '') && /^EQ001\|CM03\|.+\|Bar\d+\|/.test(s2 ?? ''), { c1, r1, c2, s2 });
    if (OUT) await shot(p, { path: `${OUT}/S9f_matrix_rowhead_cell_d1920.png` }); // (검토 S7-84 §2 ③: what a person sees — the row head's roll current · the cell's bar)
    { // 걸음 5 (the marks): a row head clicked → drawn chosen — the time from the press to the mark (20 · p95 ≤ 150 ms)
      const hb3 = await body.getByTestId('mx-head').boundingBox(), ms = [];
      for (let k = 0; k < 20; k++) {
        const before = await body.getAttribute('data-rolls');
        const t0 = Date.now();
        await p.mouse.click(hb3.x + 30, hb3.y + 12 + 24 * (k % 5));
        await p.waitForFunction((b) => document.querySelector('[data-testid=matrix-body]')?.getAttribute('data-rolls') !== b, before, { timeout: 3000 }).catch(() => {});
        ms.push(Date.now() - t0);
      }
      ms.sort((x, y) => x - y);
      const p95 = ms[Math.floor(ms.length * 0.95) - 1];
      check(`step 5: a row head → the mark — p95 ${p95} ms of 20 (≤ 150)`, p95 <= 150, ms);
    }
    { // 걸음 6: the channels — Ctrl + a row head adds that roll to the group (the frame's pick with its modifiers) · the
      // pointer goes to the group and another matrix draws it (data-ptr) · a dragged region is the window's (its count) ·
      // a right click on a cell = the frame's quick menu for that bar (not the browser's, not rc8's press)
      await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click(); await p.waitForTimeout(300);
      await row(4, 0).click(); await p.waitForTimeout(1200); // (a roll: the group is that roll — the matrix shows its model)
      const hb2 = await body.getByTestId('mx-head').boundingBox();
      await p.keyboard.down('Meta'); await p.mouse.click(hb2.x + 30, hb2.y + 12 + 24 * 2); await p.keyboard.up('Meta'); await p.waitForTimeout(1000); // (mouse.click has no modifiers — the key held)
      const foot2 = (await p.getByTestId('explorer-foot').innerText()).replace(/\s+/g, ' ');
      const rolls2 = await body.getAttribute('data-rolls');
      check(`step 6: Ctrl + a row head adds its roll (foot "${foot2.slice(0, 30)}" · drawn ${rolls2})`, /^롤 2 /.test(foot2) && (rolls2 ?? '').split(',').length === 2, { foot2, rolls2 });
      // a second matrix (the cards' windows closed — the board has room): the pointer from the first
      // (by kind — rc5 #4: 프로파일 비교 is its own body now, not the cards': the three opened at step 1 · 검토 S7-84 §2)
      for (let k = 0; k < 3; k++) { const w = p.locator('section.core-win:is([data-kind=rollsum], [data-kind=rollcmp], [data-kind=rollstats])').first(); if (await w.count()) { await w.locator('[data-cmd="win.close"]').click(); await p.waitForTimeout(200); } }
      // (rc5 #1: the ribbon brings the open matrix forward — the second is its 새 창으로 복제, beside it)
      await p.locator('section.core-win:has([data-testid=matrix-body]) .core-win-name').first().click({ button: 'right' }); await p.waitForTimeout(150);
      await p.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click();
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(2000);
      const mxs = p.getByTestId('matrix-body');
      const m1 = await mxs.nth(0).getByTestId('mx-main').boundingBox();
      await p.mouse.move(m1.x + 10, m1.y + 12); await p.mouse.move(m1.x + 12, m1.y + 12); await p.waitForTimeout(500);
      const ptr = await mxs.nth(1).getByTestId('mx-main').getAttribute('data-ptr');
      await p.mouse.move(5, 500); await p.waitForTimeout(400);
      const ptr2 = await mxs.nth(1).getByTestId('mx-main').getAttribute('data-ptr');
      check(`step 6: the pointer over one matrix — the other draws it (${ptr}) · away — gone ("${ptr2}")`, /\|Bar\d+\|/.test(ptr ?? '') && ptr2 === '', { ptr, ptr2 });
      // a region dragged
      await p.mouse.move(m1.x + 10, m1.y + 10); await p.mouse.down(); await p.mouse.move(m1.x + 120, m1.y + 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
      const reg = Number(await mxs.nth(0).getAttribute('data-region'));
      check(`step 6: a region dragged — the window's (${reg} cells)`, reg > 3, reg);
      // a right click on a cell
      await p.mouse.click(m1.x + 300, m1.y + 12, { button: 'right' }); await p.waitForTimeout(500); // (outside the region just dragged — its own menu is step 9's)
      const qh = (await p.locator('[data-testid=quick-menu] .core-menu-head').textContent().catch(() => '')) ?? '';
      check(`step 6: a right click on a cell — the frame's quick menu for that bar ("${qh}") · the page stays`, /Bar ?\d+/.test(qh) && !/\/bar\//.test(p.url()), { qh, url: p.url() });
      await p.keyboard.press('Escape');
    }
    { // 걸음 8: what the pointer is over — the frame's tooltip (a cell: bar · roll · time · value …; a row head: the roll) ·
      // rc8's own box not drawn · a double click on a cell = the detail pane on that bar, the page stays
      const b0 = p.getByTestId('matrix-body').first();
      const g = await b0.getByTestId('mx-main').boundingBox();
      await p.mouse.move(g.x + 10, g.y + 12); await p.mouse.move(g.x + 12, g.y + 12); await p.waitForTimeout(700);
      const t1 = ((await p.locator('.core-tip').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' '), own = await b0.locator('.mx-tip').count();
      const hd = await b0.getByTestId('mx-head').boundingBox();
      await p.mouse.move(hd.x + 30, hd.y + 12); await p.mouse.move(hd.x + 32, hd.y + 13); await p.waitForTimeout(700);
      const t2 = ((await p.locator('.core-tip').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' '), title = await b0.getByTestId('mx-head').getAttribute('title');
      check(`step 8: a cell → the frame's tooltip ("${t1.slice(0, 40)}") · rc8's box ${own} · a row head → ("${t2.slice(0, 30)}") · no browser title (${title})`, /Bar ?\d+/.test(t1) && own === 0 && /^R\d{8}/.test(t2) && !title, { t1, own, t2, title });
      await p.mouse.dblclick(g.x + 10, g.y + 12); await p.waitForTimeout(1200);
      const dp = (await p.locator('[data-testid=detail]').textContent().catch(() => '')) ?? '';
      check(`step 8: a double click on a cell — the detail pane on that bar (${(dp.match(/Bar\s?\d+/) ?? [''])[0]}) · the page stays`, /Bar\s?\d+/.test(dp) && !/\/bar\//.test(p.url()), dp.slice(0, 100));
      await p.keyboard.press('Escape');
    }
    { // 걸음 10 (UI_02 2.2b — the grid map): the pointer over the matrix — → the next cell of the row · ↓ the next row ·
      // Esc lets the region go (the current one stays) · the [?] has the grid's lines
      const b0 = p.getByTestId('matrix-body').first();
      const g = await b0.getByTestId('mx-main').boundingBox();
      await p.mouse.click(g.x + 10, g.y + 12); await p.waitForTimeout(700);
      const s0 = await b0.getAttribute('data-sel');
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700); const s1 = await b0.getAttribute('data-sel');
      await p.keyboard.press('ArrowDown'); await p.waitForTimeout(700); const s2 = await b0.getAttribute('data-sel');
      const no = (u) => Number(/\|Bar(\d+)\|/.exec(u ?? '')?.[1] ?? NaN); // (a bar's number in its roll — the uid's 3rd part is the bar's start, not the roll)
      check(`step 10: → the next cell of the row (Bar${no(s0)} → Bar${no(s1)}) · ↓ the same place in the next row (Bar${no(s2)} — another bar)`, no(s1) === no(s0) + 1 && no(s2) === no(s1) && s2 !== s1, { s0, s1, s2 });
      await p.mouse.move(g.x + 10, g.y + 10); await p.mouse.down(); await p.mouse.move(g.x + 120, g.y + 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
      const r1 = Number(await b0.getAttribute('data-region')), c1 = await b0.getAttribute('data-sel');
      await p.keyboard.press('Escape'); await p.waitForTimeout(500);
      const r2 = Number(await b0.getAttribute('data-region')), c2 = await b0.getAttribute('data-sel');
      check(`step 10: Esc — the region let go (${r1} → ${r2}) · the current one stays (${c2 === c1})`, r1 > 0 && r2 === 0 && c2 === c1, { r1, r2, c1, c2 });
      await p.locator('.core-win', { has: b0 }).first().locator('[data-cmd="win.help"]').click(); await p.waitForTimeout(400);
      const help = (await p.locator('[data-testid=win-help]').textContent().catch(() => '')) ?? '';
      check(`step 10: the [?] has the grid's lines ("두 축을 함께" · "줄을 옮김")`, help.includes('두 축을 함께') && help.includes('줄을 옮김'), help.slice(0, 200));
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    }
    { // 걸음 9 (NOTE_1125 8.5 — U-129): the quick menu at five places (a cell · a row head · the column axis · a region · empty
      // space) — each at most 12 lines · the cell's first open line is the FP 차트 (Enter's — 8.4) · a region's "이것들을
      // 고름" makes its bars the set · 기간 풀기 off without a period (its reason)
      const b0 = p.getByTestId('matrix-body').first();
      const lines = () => p.locator('[data-testid=quick-menu] .core-menu-scroll > .core-menu-group > [role=menuitem]').evaluateAll((l) => l.map((e) => ({ id: e.getAttribute('data-cmd'), off: e.getAttribute('aria-disabled') === 'true', text: (e.textContent ?? '').trim() })));
      const at = async (x, y) => { await p.mouse.click(x, y, { button: 'right' }); await p.waitForTimeout(400); const l = await lines(); const head = (await p.locator('[data-testid=quick-menu] .core-menu-head').textContent().catch(() => '')) ?? ''; await p.keyboard.press('Escape'); await p.waitForTimeout(200); return { l, head }; };
      const g = await b0.getByTestId('mx-main').boundingBox(), hd = await b0.getByTestId('mx-head').boundingBox(), ax = await b0.getByTestId('mx-axis').boundingBox();
      // (a region dragged, then let go by its own menu line 영역을 놓음)
      await p.mouse.move(g.x + 10, g.y + 10); await p.mouse.down(); await p.mouse.move(g.x + 120, g.y + 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
      await p.mouse.click(g.x + 40, g.y + 30, { button: 'right' }); await p.waitForTimeout(400);
      const hadRegion = await p.locator('[data-testid=quick-menu] [data-cmd="matrix.regionClear"]').count();
      if (hadRegion) await (await menuLine(p, 'matrix.regionClear')).click(); else await p.keyboard.press('Escape');
      await p.waitForTimeout(400);
      const regionLeft = Number(await b0.getAttribute('data-region'));
      check(`step 9: 영역을 놓음 from the region's menu (${hadRegion}) — the region let go (${regionLeft})`, hadRegion === 1 && regionLeft === 0, { hadRegion, regionLeft });
      const cell = await at(g.x + 10, g.y + 12), rowm = await at(hd.x + 30, hd.y + 12), col = await at(ax.x + 12, ax.y + 6), empty = await at(g.x + g.width - 4, g.y + g.height - 4);
      await p.mouse.move(g.x + 10, g.y + 10); await p.mouse.down(); await p.mouse.move(g.x + 120, g.y + 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
      const reg = await at(g.x + 40, g.y + 30);
      const n = { cell: cell.l.length, row: rowm.l.length, col: col.l.length, region: reg.l.length, empty: empty.l.length };
      check(`step 9: a menu at each place — lines ${Object.entries(n).map(([k, v]) => `${k} ${v}`).join(' · ')} (≤ 12)`, Object.values(n).every((v) => v > 0 && v <= 12), n);
      const firstOpen = cell.l.find((x) => /^open\./.test(x.id ?? ''))?.text ?? '';
      check(`step 9: the cell's first open line is the FP 차트 ("${firstOpen}") · a region's head ("${reg.head}") with 이것들을 고름 · 영역을 놓음 · empty space 기간 풀기 off ("${(empty.l.find((x) => x.id === 'matrix.periodClear') ?? {}).off}")`,
        /FP 차트/.test(firstOpen) && reg.l.some((x) => x.id === 'pick.these') && reg.l.some((x) => x.id === 'matrix.regionClear') && empty.l.some((x) => x.id === 'matrix.periodClear' && x.off) && col.l.some((x) => x.id === 'pick.these'), { cell: cell.l, reg: reg.l, empty: empty.l, col: col.l });
      check(`S7-12 §1: a region's own lines first (${reg.l.slice(0, 2).map((x) => x.id).join(' · ')}) · a column's (${col.l[0]?.id})`,
        reg.l[0]?.id === 'pick.these' && reg.l[1]?.id === 'matrix.regionClear' && col.l[0]?.id === 'pick.these', { reg: reg.l.map((x) => x.id), col: col.l.map((x) => x.id) });
      // 이것들을 고름 → the region's bars are the set
      await p.mouse.click(g.x + 40, g.y + 30, { button: 'right' }); await p.waitForTimeout(400);
      await (await menuLine(p, 'pick.these')).click(); await p.waitForTimeout(800);
      const foot = (await p.getByTestId('explorer-foot').innerText()).replace(/\s+/g, ' ');
      check(`step 9: 이것들을 고름 — the region's bars are the set ("${foot.slice(0, 40)}")`, /^(\d+)개 선택|bar \d+/.test(foot) && !/^롤 1 /.test(foot), foot);
    }
    { // 걸음 7 (review S5-3 · fix 13): the period is the group's view — dragged on the matrix's period bar: the matrix and the
      // cards ask once in it (from · to) · 롤 요약's NG counts only in it · a plain press on the bar keeps it (rc8 cleared it)
      await p.click('.core-ribbon [data-cmd="open.rollsum"]'); await p.getByTestId('cards-body-sum').getByTestId('sum-ng').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500); // (step 6 closed the cards)
      const ng = async () => (await p.getByTestId('cards-body-sum').getByTestId('sum-ng').locator('.v').textContent().catch(() => '')) ?? '';
      const ng0 = await ng();
      const urls = [];
      const on = (r) => { if (/\/matrix\?/.test(r.url())) urls.push(r.url()); };
      p.on('request', on);
      const b1 = p.getByTestId('matrix-body').first();
      const pb = await b1.getByTestId('period-brush').boundingBox();
      await p.mouse.move(pb.x + pb.width * 0.05, pb.y + pb.height * 0.5); await p.mouse.down();
      await p.mouse.move(pb.x + pb.width * 0.35, pb.y + pb.height * 0.5, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(2500);
      const ng1 = await ng();
      const asked = urls.filter((u) => /from=/.test(u) && /to=/.test(u)).length;
      const from1 = await b1.locator('[data-testid=brush-range]').getAttribute('data-from').catch(() => null);
      await p.mouse.click(pb.x + pb.width * 0.7, pb.y + pb.height * 0.5); await p.waitForTimeout(1200);
      const from2 = await b1.locator('[data-testid=brush-range]').getAttribute('data-from').catch(() => null);
      p.off('request', on);
      check(`step 7: a period dragged — the matrix and the cards asked ${asked} time(s) in it · 롤 요약's NG ${ng0} → ${ng1} (fix 13) · a plain press keeps it (${from1} → ${from2})`,
        asked === 1 && ng1 !== ng0 && !!from1 && from1 === from2, { asked, urls: urls.slice(0, 3), ng0, ng1, from1, from2 });
      // review S5-4 ④: the period on the head of every window that asks in it — the matrix's · 롤 요약's — and its ×
      const headOf = (testid) => p.locator('.core-win', { has: p.getByTestId(testid).first() }).first().locator('.core-win-line').textContent().catch(() => '');
      const hm = ((await headOf('matrix-body')) ?? '').trim(), hs = ((await headOf('cards-body-sum')) ?? '').trim();
      check(`S5-4 ④: the period on the heads — matrix "${hm}" · 롤 요약 "${hs}"`, /^기간 \d\d\/\d\d/.test(hm) && /기간 \d\d\/\d\d/.test(hs), { hm, hs });
      // 기간 풀기 (the empty space's menu — S5-3: the way to clear it now that a press does not)
      const g9 = await b1.getByTestId('mx-main').boundingBox();
      await p.mouse.click(g9.x + g9.width - 4, g9.y + g9.height - 4, { button: 'right' }); await p.waitForTimeout(400);
      const pc = p.locator('[data-testid=quick-menu] [data-cmd="matrix.periodClear"]');
      const pcOff = await pc.getAttribute('aria-disabled');
      await pc.click(); await p.waitForTimeout(1500);
      const left = await b1.locator('[data-testid=brush-range]').count(), ng2 = await ng();
      check(`step 9 · 7: 기간 풀기 from the empty space's menu (on: ${pcOff !== 'true'}) — the period let go (range ${left}) · 롤 요약 back (${ng2})`, pcOff !== 'true' && left === 0 && ng2 === ng0, { pcOff, left, ng0, ng2 });
      // again, then the × on 롤 요약's head — let go from a card's window (the group's)
      await p.mouse.move(pb.x + pb.width * 0.05, pb.y + pb.height * 0.5); await p.mouse.down();
      await p.mouse.move(pb.x + pb.width * 0.35, pb.y + pb.height * 0.5, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(1500);
      const sumWin = p.locator('.core-win', { has: p.getByTestId('cards-body-sum') }).first();
      const x = sumWin.locator('[data-cmd="win.lineClear"]');
      const hasX = await x.count();
      if (hasX) { await x.click(); await p.waitForTimeout(1500); }
      const left2 = await b1.locator('[data-testid=brush-range]').count(), line2 = ((await sumWin.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
      check(`S5-4 ④: the × on 롤 요약's head (${hasX}) — the group's period let go (range ${left2} · head "${line2}")`, hasX === 1 && left2 === 0 && !/기간/.test(line2), { hasX, left2, line2 });
    }
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
