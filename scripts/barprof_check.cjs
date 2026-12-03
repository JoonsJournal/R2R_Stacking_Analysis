// 6단계 층 성분 — first light: barprof opens on the group's bar (rc8's LayerProfiles — its columns) · a layer chosen on the FP
// run chart (the group's — a NUMBER) → every column's head says that very number ("543층 …" — the host turned it into this
// bar's place) · then the profile clicked exactly at that layer's own height → the group's layer is that number again (the
// host's set: place → number; sending the place would give one less) · PageDown: the next bar.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barprof_check.cjs <base url>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { rollToBars, openDetail } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barprof"]');
    const body = p.getByTestId('barprof-body').first(); await body.getByTestId('layer-profiles').waitFor({ timeout: 60000 }); await p.waitForTimeout(800);
    const cols = await body.locator('[data-testid^=profile-][data-points]').count();
    check(`opens on the roll's first bar (${(await body.getAttribute('data-uid'))?.split('|')[3]}) · ${cols} profile columns`, /Bar1\|/.test((await body.getAttribute('data-uid')) ?? '') && cols >= 4, cols);
    { const n = await body.getByTestId('datum-band-note').count(); const tx = n ? await body.getByTestId('datum-band-note').first().textContent() : '';
      // (S6-13 §2: the band's range is the bar's own — its Datum's n layers, in the machine's numbers past its dummies)
      const bd = await p.evaluate(async ([u, d]) => { const r = await (await fetch(`/api/bar?uid=${encodeURIComponent(u)}&ref=datum&mode=all${d ? `&dataset=${d}` : ''}`)).json(); return { n: r.datum?.n ?? null, dummy: r.dummy ?? 0 }; },
        [await body.getAttribute('data-uid'), await body.getAttribute('data-ds')]);
      const want = bd.n ? `Datum 층 ${1 + bd.dummy}~${bd.n + bd.dummy}` : 'Datum 층';
      check(`걸음 12 (S6-5 §2 · S6-6 §4 ④ · S6-13 §2): the grey band named ("${(tx ?? '').trim()}") — the bar's own (n ${bd.n} · dummies ${bd.dummy} → "${want}")`, n === 1 && (tx ?? '').trim().endsWith(want), { n, bd }); }
    { // 6단계 걸음 7 (S6_걸음0 §2): the coordinates · the moving average — this window's options (rc8 read them from the old store)
      const W = '.core-win:has([data-testid=barprof-body])';
      const absNote = () => body.getByTestId('profile-actual-note').count();
      const n0 = await absNote();
      await p.locator(`${W} [data-cmd="opt.barprof.coord"]`).first().click(); await p.waitForTimeout(250); await p.locator('[data-cmd="opt.barprof.coord.abs"]').last().click(); await p.waitForTimeout(800);
      const n1 = await absNote();
      await openDetail(p); // (the detail pane opens — U-43 — its option tab: the focused window's options)
      await p.locator(`${W} .core-win-head`).click(); await p.waitForTimeout(300); await p.locator('[role=tab][data-tab=option]').click(); await p.waitForTimeout(400);
      const ma = p.locator('[data-testid=detail-options] input[data-opt="ma"]').first(); await ma.fill('51'); await ma.press('Enter'); await p.waitForTimeout(800);
      const maText = await body.locator('[data-testid=layer-profiles]').getAttribute('data-ma'); // (S7-58: the row left the body — the count on the profiles)
      check(`좌표 → 보정값: the profiles' note for the actual coordinates (${n0} → ${n1}) · 이동 평균 → 51 (the profile bar says ${maText}층)`, n0 === 0 && n1 > 0 && maText === '51', { n0, n1, maText });
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      await body.getByTestId('layer-profiles').waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800);
      const kept = { note: await absNote(), ma: await body.locator('[data-testid=layer-profiles]').getAttribute('data-ma') };
      check(`kept by the frame — after a reload: 보정값 (${kept.note}) · ${kept.ma}층`, kept.note > 0 && kept.ma === '51', kept);
      await p.locator(`${W} [data-cmd="opt.barprof.coord"]`).first().click(); await p.waitForTimeout(250); await p.locator('[data-cmd="opt.barprof.coord.rel"]').last().click(); await p.waitForTimeout(500);
      { const m2 = p.locator('[data-testid=detail-options] input[data-opt="ma"]').first(); if (await m2.count()) { await m2.fill('31'); await m2.press('Enter'); await p.waitForTimeout(500); } }
    }
    // the group's layer from the FP run chart
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]'); await W.arrange(p, 'side'); // (rc5 탭 = 창: a window put behind as a tab is not drawn — the two side by side, as a person reads both)
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    { // review S6-4 §5 · PRECHECK_6 §2 ③: the pointer's layer is the group's (not rc8's old store) — both ways
      const headsNow = async () => (await body.locator('[data-testid^=profile-][data-points] .lp-head .small').allTextContents()).filter((h) => /^\d+층/.test(h));
      await p.mouse.move(cv.x + cv.width * 0.02, cv.y + cv.height / 2); await p.waitForTimeout(800);
      const g1 = await body.getAttribute('data-hover'), h1 = await headsNow();
      check(`the FP run chart hovered → the group's pointer ${g1} → the profile's heads say it ("${h1[0]}")`, g1 != null && h1.length >= 4 && h1.every((h) => h.startsWith(`${g1}층`)), { g1, h1: h1.slice(0, 2) });
      const col0 = await body.locator('[data-testid^=profile-][data-points]').first().boundingBox();
      await p.mouse.move(col0.x + col0.width / 2, col0.y + col0.height * 0.3, { steps: 4 }); await p.waitForTimeout(800);
      const g2 = await body.getAttribute('data-hover'), h2 = await headsNow();
      check(`the profile hovered → the group's pointer ${g2} (was ${g1}) · its heads the same ("${h2[0]}")`, g2 != null && g2 !== g1 && h2.length >= 4 && h2.every((h) => h.startsWith(`${g2}층`)), { g1, g2, h2: h2.slice(0, 2) });
      await p.mouse.move(5, 5); await p.waitForTimeout(500);
    }
    await p.mouse.click(cv.x + cv.width * 0.02, cv.y + cv.height / 2); await p.waitForTimeout(1500);
    const L = await body.getAttribute('data-layer');
    const heads = (await body.locator('[data-testid^=profile-][data-points] .lp-head .small').allTextContents()).filter((h) => /^\d+층/.test(h)); // (the layer's line — not the ' · Datum' sub-line)
    check(`a layer chosen on the FP run chart (${L}) → every column's head says "${L}층 …" (${heads.length} columns · e.g. "${heads[0]}")`, L != null && heads.length >= 4 && heads.every((h) => h.startsWith(`${L}층`)), heads.slice(0, 3));
    // the profile clicked at that layer's own height → the group's layer is that number again
    const lp = body.getByTestId('layer-profiles'); const ky = Number(await lp.getAttribute('data-k-y'));
    const col = await body.locator('[data-testid^=profile-][data-points]').first().boundingBox(); const top = (await lp.boundingBox()).y;
    // (first the group moved to another layer — so a click that reached only the old store would show as unchanged)
    await p.mouse.click(cv.x + cv.width * 0.03, cv.y + cv.height / 2); await p.waitForTimeout(1200);
    const Lmid = await body.getAttribute('data-layer');
    await p.mouse.click(col.x + col.width / 2, top + ky); await p.waitForTimeout(1000);
    const L2 = await body.getAttribute('data-layer');
    check(`the group moved to ${Lmid} · then the profile clicked at layer ${L}'s own height → the group's layer ${L2}`, Lmid != null && Lmid !== L && L2 === L, { L, Lmid, L2, ky });
    const u0 = await body.getAttribute('data-uid'), n0 = Number(/\|Bar(\d+)\|/.exec(u0 ?? '')?.[1]);
    await p.locator('.core-win:has([data-testid=barprof-body]) .core-win-head').click(); await p.keyboard.press('PageDown');
    await p.waitForFunction((u) => document.querySelector('[data-testid=barprof-body]')?.getAttribute('data-uid') !== u, u0, { timeout: 30000 }).catch(() => {});
    const u1 = await body.getAttribute('data-uid'), n1 = Number(/\|Bar(\d+)\|/.exec(u1 ?? '')?.[1]);
    check(`PageDown → the next bar (Bar${n0} → Bar${n1})`, n1 === n0 + 1, { u0, u1 });
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
