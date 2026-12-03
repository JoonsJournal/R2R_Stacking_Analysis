// 6단계 FP 모두 — first light: barfpall opens on the group's bar · every camera a column · its series asked of the window's data
// set (dataset= · 200) · a layer chosen on the FP run chart (the group's NUMBER) → every column marks that very number (data-sel
// — the host gave rc8 its place) · a column clicked where its tip says "N층" → the group's layer is N (place → number) · a
// column's title → the group's FP chart window · PageDown: the next bar.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barfpall_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [], asked = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    p.on('response', (r) => { if (/\/fp-series/.test(r.url())) asked.push({ url: r.url(), status: r.status() }); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barfpall"]');
    const body = p.getByTestId('barfpall-body').first(); await body.getByTestId('fp-all-col').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(800);
    { // (S7-58 · NOTE_1201b §1): rc8's chart row left the body — the tool · 전체 보기 · 값 맞춤 on the window's tool row
      const inBody = await body.getByTestId('fpall-tools').count();
      const row = { tool: await p.locator('.core-win-tools [data-cmd="opt.barfpall.tool.pan"]').count(), full: await p.locator('.core-win-tools [data-cmd="barfpall.full"]').count(), fit: await p.locator('.core-win-tools [data-cmd="barfpall.fit"]').count() };
      check(`S7-58: the body's chart row ${inBody} · the tool row: 이동 ${row.tool} · 전체 보기 ${row.full} · 값 맞춤 ${row.fit}`, inBody === 0 && row.tool === 1 && row.full === 1 && row.fit === 1, { inBody, ...row });
    }
    const ds = await body.getAttribute('data-ds'), cols = await body.getByTestId('fp-all-col').count();
    check(`opens on the roll's first bar (${(await body.getAttribute('data-uid'))?.split('|')[3]}) · ${cols} camera columns · asked of the window's data set (${asked.length} · ${[...new Set(asked.map((a) => a.status))]})`,
      /Bar1\|/.test((await body.getAttribute('data-uid')) ?? '') && cols >= 4 && asked.length > 0 && asked.every((a) => a.url.includes(`dataset=${ds}`) && a.status === 200), asked.slice(0, 2));
    { // 6단계 걸음 7 (S6_걸음0 §2): the options are the frame's — rc8's own row keeps only its pointer tools (no parity · no overlay /
      // split · no value kind there) · the frame's tool row: value kind (asked of the server) · overlay / split · parity (the group's)
      const W = '.core-win:has([data-testid=barfpall-body])';
      const pick = async (key, id) => { const one = p.locator(`${W} [data-cmd="opt.barfpall.${key}.${id}"]`); if (await one.count()) { await one.first().click(); return; }
        await p.locator(`${W} [data-cmd="opt.barfpall.${key}"]`).first().click(); await p.waitForTimeout(250); await p.locator(`[data-cmd="opt.barfpall.${key}.${id}"]`).last().click(); };
      const rc8 = { parity: await body.getByTestId('fpall-parity').count(), layout: await body.getByTestId('fp-all-overlay').count() };
      const n0 = asked.length;
      await pick('value', 'actual'); await p.waitForTimeout(1500);
      const va = asked.slice(n0).filter((a) => /value=actual/.test(a.url));
      await pick('layout', 'split'); await p.waitForTimeout(800);
      const lay = await body.getByTestId('fp-all').getAttribute('data-layout'), colsSplit = await body.getByTestId('fp-all-col').count();
      await pick('parity', 'odd'); await p.waitForTimeout(800);
      const par = [...new Set(await body.getByTestId('fp-all-col').evaluateAll((l) => l.map((c) => c.dataset.parity)))];
      check(`rc8's row: no parity · no overlay/split (${rc8.parity} · ${rc8.layout}) · the frame's row: 보정값 asked (${va.length} · ${va[0]?.status}) · 나누기 (${lay} · ${colsSplit} columns) · 홀수층 (${par})`,
        rc8.parity === 0 && rc8.layout === 0 && va.length > 0 && va.every((a) => a.status === 200 && a.url.includes(`dataset=${ds}`)) && lay === 'split' && colsSplit >= 8 && par.length === 1 && par[0] === 'odd', { rc8, va: va.slice(0, 1), lay, colsSplit, par });
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const b2 = p.getByTestId('barfpall-body').first(); await b2.getByTestId('fp-all-col').first().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800);
      const kept = { lay: await b2.getByTestId('fp-all').getAttribute('data-layout').catch(() => null), val: ((await p.locator(`${W} [data-cmd="opt.barfpall.value"]`).first().textContent().catch(() => '')) ?? '').trim() };
      check(`kept by the frame — after a reload: 나누기 (${kept.lay}) · 값 종류 "${kept.val}"`, kept.lay === 'split' && /보정값/.test(kept.val), kept);
      await pick('layout', 'overlay').catch(() => {}); await pick('parity', 'all').catch(() => {}); await pick('value', 'rel').catch(() => {}); await p.waitForTimeout(800);
    }
    { const n = await body.getByTestId('datum-band-note').count(); const tx = n ? await body.getByTestId('datum-band-note').first().textContent() : '';
      // (S6-13 §2: the band's range is the bar's own — its Datum's n layers, in the machine's numbers past its dummies)
      const bd = await p.evaluate(async ([u, d]) => { const r = await (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all${d ? `&dataset=${d}` : ''}`)).json(); return { n: r.datum?.n ?? null, dummy: r.dummy ?? 0 }; },
        [await body.getAttribute('data-uid'), await body.getAttribute('data-ds')]);
      const want = bd.n ? `Datum 층 ${1 + bd.dummy}~${bd.n + bd.dummy}` : 'Datum 층';
      check(`걸음 12 (S6-5 §2 · S6-6 §4 ④ · S6-13 §2): the grey band named ("${(tx ?? '').trim()}") — the bar's own (n ${bd.n} · dummies ${bd.dummy} → "${want}")`, n === 1 && (tx ?? '').trim().endsWith(want), { n, bd }); }
    { // 6단계 걸음 12 (S6-6 §4 ①): each column's title names its corner (the columns run 1 · 3 · 4 · 2)
      const titles = await body.getByTestId('fp-all-col').evaluateAll((l) => l.map((c) => c.querySelector('svg text[style*="cursor: pointer"]')?.textContent ?? ''));
      check(`the column titles name the corner (${titles.join(' / ')})`, titles.length >= 4 && titles.every((x) => /^FP\d · (TL|TR|BL|BR|ML|MR)/.test(x)), titles);
    }
    { // 걸음 12 (S6-6 §4 ③): the '층' word and the top tick apart (their boxes do not meet)
      const o = await body.getByTestId('fp-all-col').first().evaluate((c) => { const nm = c.querySelector('[data-testid=fp-axis-name]').getBoundingClientRect(); const ts = [...c.querySelectorAll('svg text[text-anchor=end]')].map((t) => t.getBoundingClientRect()).sort((a, b) => a.top - b.top)[0];
        return { name: [nm.left, nm.top, nm.right, nm.bottom], tick: [ts.left, ts.top, ts.right, ts.bottom] }; });
      const meet = !(o.name[2] <= o.tick[0] || o.tick[2] <= o.name[0] || o.name[3] <= o.tick[1] || o.tick[3] <= o.name[1]);
      check(`'층' and the top tick apart ('층' bottom ${Math.round(o.name[3])} · tick top ${Math.round(o.tick[1])})`, !meet, o);
    }
    // the group's layer from the FP run chart
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]'); await W.arrange(p, 'side'); // (rc5 탭 = 창: a window put behind as a tab is not drawn — the two side by side, as a person reads both)
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(cv.x + cv.width * 0.02, cv.y + cv.height / 2); await p.waitForTimeout(1500);
    const L = await body.getAttribute('data-layer');
    const sels = await body.getByTestId('fp-all-col').evaluateAll((l) => l.map((c) => c.dataset.sel));
    check(`a layer chosen on the FP run chart (${L}) → every column marks ${L} (${[...new Set(sels)].join(', ')})`, L != null && sels.length >= 4 && sels.every((x) => x === L), sels);
    // a column clicked where its tip says "N층"
    const col = await body.getByTestId('fp-all-col').first().locator('svg').first().boundingBox();
    const at = { x: col.x + col.width / 2, y: col.y + col.height * 0.35 };
    await p.mouse.move(at.x, at.y); await p.waitForTimeout(400);
    const tip = (await body.getByTestId('fp-tip').first().textContent().catch(() => '')) ?? '', N = /^(\d+)층/.exec(tip)?.[1];
    await p.mouse.click(at.x, at.y); await p.waitForTimeout(800);
    const L2 = await body.getAttribute('data-layer'), sels2 = await body.getByTestId('fp-all-col').evaluateAll((l) => l.map((c) => c.dataset.sel));
    // (rc8's FpChart: the tip (mouse move) and the click (the chart nav's unit) round to neighbouring layers — 0 … 3 apart at
    // ~1.2 px a layer, the same with or without the host; the host's place → number is shown exactly by barprof · barcause ·
    // bar3d — the same barShared host. Here: the click reaches the group and every column marks it.)
    check(`a column clicked where its tip says "${tip.slice(0, 12)}…" → the group's layer ${L2} (was ${L} · within rc8's rounding of ${N}) · every column marks it`, N != null && L2 != null && L2 !== L && Math.abs(Number(L2) - Number(N)) <= 3 && sels2.every((x) => x === L2), { tip, N, L2, sels2 });
    // a column's title → the FP chart window
    const n0 = await p.getByTestId('fpchart-body').count();
    await body.getByTestId('fp-all-col').first().locator('svg text[style*="cursor: pointer"]').first().dispatchEvent('click').catch(() => {}); await p.waitForTimeout(1500);
    check(`a column's title → the group's FP chart window (${n0} → ${await p.getByTestId('fpchart-body').count()})`, (await p.getByTestId('fpchart-body').count()) > n0, null);
    const u0 = await body.getAttribute('data-uid');
    await p.locator('.core-win:has([data-testid=barfpall-body]) .core-win-head').click(); await p.keyboard.press('PageDown');
    await p.waitForFunction((u) => document.querySelector('[data-testid=barfpall-body]')?.getAttribute('data-uid') !== u, u0, { timeout: 30000 }).catch(() => {});
    check(`PageDown → another bar (${u0?.split('|')[3]} → ${(await body.getAttribute('data-uid'))?.split('|')[3]})`, (await body.getAttribute('data-uid')) !== u0, null);
    { // (looked at: rc8's words come with the old settings — the window as the first thing a page opens (the measuring scene):
      // no raw label keys · the charts take the window's height)
      const q = new URLSearchParams('layout=one&kind=barfpall&ktab=tab.bar&pick=1');
      const p2 = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
      // (the old settings answered late — the race made certain: a window that does not wait for them keeps rc8's raw keys)
      await p2.route(/\/api\/settings(\?|$)/, async (r) => { await new Promise((x) => setTimeout(x, 4000)); await r.continue(); });
      await p2.goto(`${BASE}/?shell=v07&unfinished=1&${q}`, { waitUntil: 'networkidle' }); await p2.waitForTimeout(500);
      await require(require('path').resolve(__dirname, 'v07_scenes.cjs'))(p2, q);
      const b2 = p2.getByTestId('barfpall-body').first(); await b2.getByTestId('fp-all-col').first().waitFor({ timeout: 60000 }); await p2.waitForTimeout(1500);
      const words = await b2.innerText(); const raw = [...new Set(words.match(/\b(value|parity|tool|show|full|series)_[a-z_]+\b/g) ?? [])];
      const ch = (await b2.getByTestId('fp-all-col').first().boundingBox()).height, wh = (await b2.boundingBox()).height;
      check(`opened first on a page: rc8's words, not its keys (raw keys ${raw.length}${raw.length ? ` — ${raw.slice(0, 3)}` : ''}) · a column ${Math.round(ch)} px of the window's ${Math.round(wh)}`, raw.length === 0 && ch > wh * 0.6, { raw, ch, wh });
    }
    { // 걸음 12 (S6-6 §4 ②): columns fit their own values (rc8) — the app setting '모든 줄을 같은 눈금으로' (interaction.equal_scale)
      // gives them one span in the 2판 window too: the setting answered as on (in this page only — the server's file untouched)
      const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }); const q = await ctx.newPage();
      await q.route(/\/api\/settings(\?.*)?$/, async (r) => { const res = await r.fetch(); const j = await res.json(); j.interaction = { ...(j.interaction ?? {}), equal_scale: true }; await r.fulfill({ response: res, json: j }); });
      await q.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await q.waitForTimeout(800);
      if (await q.locator('[data-testid=start]').count()) { await q.click('[data-testid=start] [data-cmd="dialog.close"]'); await q.waitForTimeout(150); }
      const rw = (l, n) => q.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await rw(2, 0).locator('.core-fold').click(); await q.waitForTimeout(500); await rw(3, 0).locator('.core-fold').click(); await q.waitForTimeout(500); await rw(4, 0).click(); await q.waitForTimeout(300); await rollToBars(q); /* (걸음 2-4: bars through 넘기기) */
      await q.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await q.click('.core-ribbon [data-cmd="open.barfpall"]');
      const bq = q.getByTestId('barfpall-body').first(); await bq.getByTestId('fp-all-col').first().waitFor({ timeout: 60000 }); await q.waitForTimeout(1200);
      const on = ((await bq.locator('.small.muted.row').first().textContent().catch(() => '')) ?? '').match(/가로 폭 [0-9.]+ µm 공통/)?.[0] ?? '';
      const off = ((await body.locator('.small.muted.row').first().textContent().catch(() => '')) ?? '').match(/가로 폭 [0-9.]+ µm 공통/)?.[0] ?? '';
      check(`columns: their own span by default (${off || 'no common span'}) · the setting '모든 줄을 같은 눈금으로' on → one span ("${on}")`, !off && !!on, { on, off });
      await ctx.close();
    }
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
