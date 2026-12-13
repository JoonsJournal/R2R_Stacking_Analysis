// U-176 ① (검토 S7-87b §2 · S7-90): Sankey A · A′ on — in a release build (not 'unfinished'), the cause window's Sankey tab on
// three equipments of the big data draws the A layer (where · what shape: drawn, or folded with [그래도 펼쳐 보기]) beside B, or
// says why not (no family · an old answer) · no page error. The equipments: EQS=EQ001,EQ002 or the first three with 8+ rolls.
// Usage: [EQS=…] [SMALL=EQ066:CM02] [VIEW=1366x768] node scripts/sankey_a_check.cjs <base> [outDir — the first drawn one's picture, the explorer hidden]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const [VW, VH] = (process.env.VIEW || '1920x1065').split('x').map(Number), D = `d${VW}`; // (VIEW=1366x768 — the pictures named by width)
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: VW, height: VH } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const seen = [];
  try {
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const unfinished = await p.evaluate(() => /unfinished=1/.test(location.search));
    let eqs = (process.env.EQS || '').split(',').filter(Boolean);
    if (!eqs.length) {
      eqs = await p.evaluate(async () => {
        const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
        const e = await (await fetch(`/api/equipments?dataset=${d}`)).json(); const list = Array.isArray(e) ? e : e.equipments ?? [];
        return list.filter((x) => (x.rolls ?? []).length >= 8).slice(0, 3).map((x) => x.equip_id);
      });
    }
    let pictured = false;
    for (const eq of eqs) {
      await W.closeAll(p);
      await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
      await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
      await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
      await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
      await p.getByTestId('cause-tab-sankey').first().waitFor({ timeout: 180000 }).catch(() => {});
      if (!(await p.getByTestId('cause-tab-sankey').count())) { seen.push({ eq, a: 'no-answer' }); continue; }
      await p.getByTestId('cause-tab-sankey').first().click(); await p.waitForTimeout(1500);
      const a = p.getByTestId('sankey-a').first();
      const kind = (await a.count()) ? ((await a.evaluate((e) => e.tagName.toLowerCase())) === 'svg' ? 'drawn' : 'folded') : (await p.getByTestId('sankey-none').count()) ? 'no-family' : (await p.getByTestId('sankey-old').count()) ? 'old' : 'none';
      const bands = await p.getByTestId('sankey-a-band').count();
      seen.push({ eq, a: kind, bands, expand: await p.getByTestId('sankey-a-expand').count(), short: await p.locator('[data-testid=sankey-a-node] text[data-short]').count(),
        gap: await p.evaluate(() => { const a = document.querySelector('svg[data-testid=sankey-a]')?.getBoundingClientRect(), s = document.querySelector('[data-testid=sankey-svg]')?.getBoundingClientRect(); return a && s && s.top >= a.bottom ? Math.round(s.top - a.bottom) : null; }) });
      if (OUT && !pictured && kind === 'drawn') {
        await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
        await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); // (the frame's line — '창을 닫았습니다' — goes by itself; not over the head)
        if (VW < 1600) { await p.getByTestId('sankey-svg').first().scrollIntoViewIfNeeded(); await p.waitForTimeout(400); } // (1366: A's foot and B's head in the picture — the gap between them)
        await shot(p, { path: `${OUT}/U176_sankeyA_${D}.png` }); pictured = true;
        await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
      }
    }
    // (S7-91 §2: the folded one — SMALL=EQ:MODEL, a model whose split is small: A folded with [그래도 펼쳐 보기] · pressed → drawn)
    const [sEq, sModel] = (process.env.SMALL || '').split(':');
    if (sEq && sModel) {
      await W.closeAll(p);
      await p.getByPlaceholder('이름으로 거르기').fill(sEq); await p.waitForTimeout(800);
      await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(600);
      await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: sModel }).first().click(); await p.waitForTimeout(400);
      await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
      await p.getByTestId('cause-tab-sankey').first().waitFor({ timeout: 180000 }).catch(() => {});
      await p.getByTestId('cause-tab-sankey').first().click(); await p.waitForTimeout(1500);
      const a = p.getByTestId('sankey-a').first();
      const folded = (await a.count()) && (await a.evaluate((e) => e.tagName.toLowerCase())) !== 'svg', btn = await p.getByTestId('sankey-a-expand').count();
      if (OUT && folded) {
        await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
        await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); // (the frame's line — '창을 닫았습니다' — goes by itself; not over the head)
        await shot(p, { path: `${OUT}/U176_sankeyA_small_${D}.png` });
        await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
      }
      if (btn) { await p.getByTestId('sankey-a-expand').first().click(); await p.waitForTimeout(1200); }
      const after = (await p.getByTestId('sankey-a').count()) ? await p.getByTestId('sankey-a').first().evaluate((e) => e.tagName.toLowerCase()) : 'none';
      check(`${sEq} · ${sModel} (small): A folded (${!!folded}) with [그래도 펼쳐 보기] (${btn}) → pressed: drawn (${after}) · ${await p.getByTestId('sankey-a-band').count()} bands`, folded && btn === 1 && after === 'svg', { folded, btn, after });
    }
    console.log(JSON.stringify(seen));
    check(`a release build (not 'unfinished': ${!unfinished})`, !unfinished, null);
    // (검토 S7-132: every equipment says 'no family' — the data has nothing for A to draw: skipped with the reason (exit 75), not failed)
    if (seen.length && seen.every((x) => x.a === 'no-family') && !errors.length) { console.log(`skip 설비 ${seen.length} 모두 계열 없음(${seen.map((x) => x.eq).join(' · ')}) — 이 데이터에 Sankey A 가 그릴 것이 없음`); await b.close(); process.exit(75); }
    check(`${eqs.length} equipments: A drawn or folded on ${seen.filter((x) => x.a === 'drawn' || x.a === 'folded').length} · (${seen.map((x) => `${x.eq} ${x.a}${x.bands ? ` ${x.bands} bands` : ''}`).join(' · ')})`,
      eqs.length === 3 && seen.filter((x) => x.a === 'drawn' || x.a === 'folded').length >= 2 && seen.every((x) => x.a !== 'none'), seen);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length >= 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
