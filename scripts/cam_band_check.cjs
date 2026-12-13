// U-183 A (검토 S7-94a): the camera tab's roll band — a row per camera × axis · a cell per roll in time order (hatched when it
// cannot be read) · the pooled table's cells whose rolls differ dimmed + '롤마다 다름' · a sign that changes once in time:
// '… 부터 달라짐 · [앞의 롤만] [뒤의 롤만]' → the window's rolls (the explorer's pick as it is) · page errors 0.
// EQ=EQ033 (its rolls differ). Usage: [EQ=…] node … <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ033';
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
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    const sel0 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 180000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    const cells = p.getByTestId('cause-cam-band-cell');
    const n = await cells.count(), unread = await p.locator('[data-testid=cause-cam-band-cell][data-state="unread"]').count();
    const of = (await p.getByTestId('cause-rolls-of').first().innerText().catch(() => '')).trim(), nRolls = Number((of.match(/롤 (\d+) \//) ?? [])[1] ?? 0);
    check(`① the band: ${n} cells (8 rows × ${nRolls} rolls · ${of}) · unreadable hatched ${unread}`, n === 8 * nRolls && n > 0, { n, nRolls, unread });
    const mixed = (await p.getByTestId('cause-cam-mixed').first().innerText().catch(() => '')).replace(/\s+/g, ' '), dim = await p.locator('[data-testid=cause-rel-cell][data-mixed="1"]').count();
    check(`② the pooled table: ${dim} cells dimmed · "${mixed.slice(0, 70)}"`, dim > 0 && /롤마다 다름/.test(mixed), { dim, mixed });
    // (검토 S7-96 §2-1: the states — red = this camera alone · purple dots = several apart (EQ033's: spacing / turn — no camera flip))
    const st = await p.getByTestId('cause-cam-band-cell').evaluateAll((es) => es.reduce((m, e) => { const k = e.getAttribute('data-state') ?? ''; m[k] = (m[k] ?? 0) + 1; return m; }, {}));
    check(`②b the states: ${JSON.stringify(st)} — on ${EQ} no camera alone is red unless the judgement raised it (several apart is not red)`, (st.multi ?? 0) > 0 && (st.flip1 ?? 0) < (st.multi ?? 0), { st });
    const sp = p.getByTestId('cause-cam-split').first();
    const spText = (await sp.innerText().catch(() => '')).replace(/\s+/g, ' ');
    if (OUT) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
      await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      await shot(p, { path: `${OUT}/U183A_cam_band_d1920.png` });
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
    }
    await sp.getByTestId('cause-cam-split-after').click(); await p.waitForTimeout(6000);
    const of2 = (await p.getByTestId('cause-rolls-of').first().innerText().catch(() => '')).trim(), w2 = await p.getByTestId('cause-win-picked').count();
    const sel1 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    check(`③ "${spText.slice(0, 60)}" → [뒤의 롤만] → ${of2} · '창에서 고름' (${w2}) · the explorer's pick the same (${sel0 === sel1})`, /부터 (카메라 \d+ 대의 관계가 )?달라짐/.test(spText) && w2 === 1 && of2 !== of && sel0 === sel1, { spText, of2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
