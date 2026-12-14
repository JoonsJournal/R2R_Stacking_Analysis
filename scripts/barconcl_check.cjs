// 6단계 결론 — first light: barconcl opens on the group's bar · its list is the app's answer (GET /bars/u/{uid}/conclusion)
// fragment by fragment, in order · the engine-criteria mark (U-140 — PRECHECK_6 §4 ① (나)) on exactly the rules that judge by
// the engine's usual or class (R0 · R3 · R4 · R8's ratio) and the note with them · a layer fragment pressed → the group's layer
// (its NUMBER) → the layer detail window says that very number (it converts to its place itself) · PageDown: the next bar.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barconcl_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
const ENGINE = (f) => ['R0', 'R3', 'R4'].includes(f.rule) || (f.rule === 'R8' && /배$/.test(f.text));
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-4: this check reads the old conclusion list — the one pages off)
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(m.text().slice(0, 160)); }); // (a bar without layers: 409 — the frame says so)
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barconcl"]');
    const body = p.getByTestId('barconcl-body').first(); await body.getByTestId('barconcl-list').waitFor({ timeout: 60000 }); await p.waitForTimeout(300);
    const shownOf = () => body.locator('li[data-rule]').evaluateAll((l) => l.map((x) => ({ rule: x.dataset.rule, text: x.querySelector('button')?.textContent, engine: x.dataset.engine === '1', layer: x.querySelector('button')?.dataset.layer ?? null })));
    const apiOf = (u, d) => p.evaluate(async ([u, d]) => (await fetch(`/api/bars/u/${encodeURIComponent(u)}/conclusion?dataset=${d}`)).json(), [u, d]);
    const uid = await body.getAttribute('data-uid'), ds = await body.getAttribute('data-ds');
    const shown = await shownOf(), api = await apiOf(uid, ds);
    check(`opens on the roll's first bar (${uid?.split('|')[3]}) · ${shown.length} fragments = the app's answer in order (${shown.map((x) => x.rule).join(' ')})`,
      /Bar1\|/.test(uid ?? '') && shown.length > 0 && JSON.stringify(shown.map((x) => [x.rule, x.text])) === JSON.stringify(api.fragments.map((f) => [f.rule, f.text])), { shown: shown.slice(0, 3), api: api.fragments.slice(0, 3) });
    { // 6단계 설명 사슬 (S6_설명사슬_설계 · review S6-7 §5): the chain under the conclusion explains the fragment pressed
      const chainOf = async () => { await body.getByTestId('chain').waitFor({ timeout: 30000 }).catch(() => {}); await body.getByTestId('chain-conclusion').waitFor({ timeout: 30000 }).catch(() => {});
        return { of: await body.getByTestId('chain').getAttribute('data-of').catch(() => null), title: (await body.locator('[data-testid=chain] .panel-title').first().textContent().catch(() => '')) ?? '', eng: await body.getByTestId('barconcl-chain-engine').count() }; };
      check(`nothing chosen, no grade change on this bar → one line how ("${((await body.getByTestId('barconcl-chain-pick').textContent().catch(() => '')) ?? '').slice(0, 24)}…")`, (await body.getByTestId('barconcl-chain-pick').count()) === 1, null);
      const segF = body.locator('[data-testid=barconcl-frag][data-kind=segment]').first(); const segText = await segF.textContent();
      await segF.click(); const c1 = await chainOf();
      check(`a segment pressed ("${segText}") → the chain explains that segment ("${c1.title}")`, c1.of === 'segment' && /추세 구간/.test(c1.title), c1);
      const idxF = body.locator('li[data-engine="1"] [data-testid=barconcl-frag][data-kind=index]').first(); const idxText = await idxF.textContent();
      await idxF.click(); await p.waitForTimeout(300); const c2 = await chainOf();
      check(`an engine-criteria index pressed ("${idxText}") → the chain explains that index · '엔진 기준' in its head too (${c2.eng})`, c2.of === 'index' && c2.eng === 1, c2);
    }
    { // review S6-4 §3: the engine mark says where the group-relative usual is · pressed → the shape-index window on this bar
      const tag = body.getByTestId('barconcl-engine').first(); const tip = (await tag.getAttribute('title')) ?? '';
      await tag.click(); const bi = p.getByTestId('barindex-body').first(); await bi.waitFor({ timeout: 30000 }).catch(() => {});
      const biUid = await bi.getAttribute('data-uid').catch(() => null);
      check(`the engine mark's tooltip points to the shape index ("${tip.split('\n').pop()}") · pressed → that window on this bar (${biUid?.split('|')[3]})`, /형상 지수 창/.test(tip) && biUid === uid, { tip, biUid });
      await p.locator('.core-win:has([data-testid=barindex-body]) [data-cmd="win.close"]').click().catch(() => {}); await p.waitForTimeout(300);
    }
    // through the roll's bars: the engine marks on exactly the engine's rules · the note with them; the first bar with a layer fragment kept
    await p.locator('.core-win:has([data-testid=barconcl-body]) .core-win-head').click();
    let seen = 0, wrong = [], withLayer = null, notes = 0;
    for (let k = 0; k < 45; k++) {
      const u = await body.getAttribute('data-uid');
      await body.getByTestId('barconcl-list').waitFor({ timeout: 30000 }).catch(() => {});
      const s = await shownOf();
      if (s.length) {
        const a = await apiOf(u, ds); seen++;
        const want = a.fragments.map(ENGINE), got = s.map((x) => x.engine);
        if (JSON.stringify(want) !== JSON.stringify(got)) wrong.push(u.split('|')[3]);
        const note = (await body.getByTestId('barconcl-note').count()) === 1;
        if (note !== want.some(Boolean)) wrong.push(`${u.split('|')[3]} note`);
        if (note) notes++;
        if (!withLayer && s.some((x) => x.layer != null)) withLayer = u;
        if (withLayer && seen > 12) break;
      }
      await p.keyboard.press('PageDown');
      await p.waitForFunction((x) => document.querySelector('[data-testid=barconcl-body]')?.getAttribute('data-uid') !== x, u, { timeout: 30000 }).catch(() => {});
      await p.waitForTimeout(250);
    }
    check(`the engine mark on exactly R0 · R3 · R4 · R8's ratio, the note with them (${seen} bars · ${notes} with the note · wrong ${wrong.length})`, seen > 5 && notes > 0 && wrong.length === 0, wrong.slice(0, 5));
    // a layer fragment: the group's layer → the layer detail window
    check(`a bar with a layer fragment found (${withLayer?.split('|')[3]})`, !!withLayer, null);
    if (withLayer) {
      while ((await body.getAttribute('data-uid')) !== withLayer) { await p.keyboard.press('PageUp'); await p.waitForTimeout(400); }
      await body.getByTestId('barconcl-list').waitFor({ timeout: 30000 });
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barlayer"]'); await W.arrange(p, 'side'); // (rc5 탭 = 창: the conclusion and the layer detail side by side)
      const ld = p.getByTestId('barlayer-body').first(); await ld.getByTestId('layer-detail').waitFor({ timeout: 60000 });
      // (the new window pages the same roll — bring it to the same bar)
      await p.locator('.core-win:has([data-testid=barlayer-body]) .core-win-head').click();
      for (let k = 0; k < 45 && (await ld.getAttribute('data-uid')) !== withLayer; k++) { await p.keyboard.press('PageDown'); await p.waitForTimeout(300); }
      const frag = body.locator('[data-testid=barconcl-frag][data-layer]').first();
      const L = await frag.getAttribute('data-layer'), text = await frag.textContent();
      await frag.click(); await p.waitForTimeout(1200);
      const title = (await ld.locator('[data-testid=layer-detail] .panel-title').first().textContent()) ?? '';
      check(`"${text}" pressed → the group's layer ${L} → the layer detail "${title}" (place ${await ld.getAttribute('data-k')})`, title === `층 ${L} 상세` && (await ld.getAttribute('data-layer')) === L, { L, title });
      await body.getByTestId('chain-conclusion').waitFor({ timeout: 30000 }).catch(() => {});
      const of3 = await body.getByTestId('chain').getAttribute('data-of').catch(() => null), t3 = (await body.locator('[data-testid=chain] .panel-title').first().textContent().catch(() => '')) ?? '';
      check(`… and the chain explains that grade change ("${t3}")`, of3 === 'grade' && t3.includes(`${L}층`), { of3, t3 });
      { // 걸음 12 (S6-9 §3): ①'s camera map drawn at 240 px (rc8: 120) · its words 12 px on screen (drawn, not magnified)
        const m = body.getByTestId('chain-cam-map').first(); await m.scrollIntoViewIfNeeded().catch(() => {});
        const w = Math.round((await m.boundingBox())?.width ?? 0);
        // (the drawn size — the box's height and the computed style cannot tell: Chrome's least font size lifts 8 to 12)
        const fs = await m.evaluate((svg) => [...svg.querySelectorAll('text')].map((t) => Number(t.getAttribute('font-size'))));
        check(`①'s camera map at 240 px (${w}) · its ${fs.length} words 12 px (${[...new Set(fs)].join(', ')} px)`, w === 240 && fs.length > 0 && fs.every((h) => h === 12), { w, fs });
      }
    }
    { // review S6-8 §4: a fresh page, nothing chosen — paged to a bar with a grade change → the chain explains that bar's first
      // grade change by itself (the picture: dark · 1920 — the chain under the conclusion)
      const p2 = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
      await p2.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p2.waitForTimeout(800);
      if (await p2.locator('[data-testid=start]').count()) await p2.click('[data-testid=start] [data-cmd="dialog.close"]');
      if ((await p2.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') await p2.click('[data-cmd="theme"]');
      const r2 = (l, n) => p2.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await r2(2, 0).locator('.core-fold').click(); await p2.waitForTimeout(500); await r2(3, 0).locator('.core-fold').click(); await p2.waitForTimeout(500); await r2(4, 0).click(); await p2.waitForTimeout(300); await rollToBars(p2); /* (걸음 2-4: bars through 넘기기) */
      await p2.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p2.click('.core-ribbon [data-cmd="open.barconcl"]');
      const bd = p2.getByTestId('barconcl-body').first(); await bd.getByTestId('barconcl-list').waitFor({ timeout: 60000 });
      await p2.locator('.core-win:has([data-testid=barconcl-body]) .core-win-head').click();
      let r1 = null;
      for (let k = 0; k < 12 && !r1; k++) {
        const u = await bd.getAttribute('data-uid'); await p2.keyboard.press('PageDown');
        await p2.waitForFunction((x) => document.querySelector('[data-testid=barconcl-body]')?.getAttribute('data-uid') !== x, u, { timeout: 30000 }).catch(() => {});
        await bd.getByTestId('barconcl-list').waitFor({ timeout: 30000 }).catch(() => {}); await p2.waitForTimeout(400);
        r1 = await bd.locator('li[data-rule="R1"] [data-testid=barconcl-frag]').first().getAttribute('data-layer').catch(() => null);
      }
      await bd.getByTestId('chain-conclusion').waitFor({ timeout: 30000 }).catch(() => {}); await p2.waitForTimeout(500);
      const of = await bd.getByTestId('chain').getAttribute('data-of').catch(() => null), tt = (await bd.locator('[data-testid=chain] .panel-title').first().textContent().catch(() => '')) ?? '';
      check(`a fresh page, paged to ${(await bd.getAttribute('data-uid'))?.split('|')[3]} (first grade change ${r1}층) → the chain explains it by itself ("${tt}")`, r1 != null && of === 'grade' && tt.includes(`${r1}층`), { r1, of, tt });
      if (process.env.SHOT) { await p2.mouse.move(5, 5); await shot(p2, { path: process.env.SHOT }); }
    }
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
