// 5단계 차례 4 걸음 4 (S5_차례4_걸음0_풀링_마진.md · review S5-8 §2): 풀링 추세 in a 2판 window. The 롤 분석 tab has one
// 풀링 추세 (the old-frame row gone) · a model picked → rc8's panel in the window, its chart from the frame's answer (no select
// of its own · its head "롤 n개 — 고른 롤과 무관") · the index from the window's tool row → asked again with it · the group's
// period (the matrix's bar) → its head says it and its × lets it go · two models → paged (PageDown — the second model).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/pooled_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = []; p.on('request', (r) => { if (/\/pooled\?/.test(r.url())) asked.push(new URL(r.url()).searchParams.get('metric')); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const tabCmds = await p.locator('.core-ribbon [data-cmd]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), (e.textContent ?? '').trim()]));
    const named = tabCmds.filter(([, w]) => w === '풀링 추세');
    check(`steps 1 ~ 4: the 롤 분석 tab has one 풀링 추세 (${named.map(([c]) => c).join(' · ')}) — the old-frame row gone`, named.length === 1 && named[0][0] === 'open.rollpooled', named);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    await p.click('.core-ribbon [data-cmd="open.rollpooled"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    const body = p.getByTestId('pooled-body'), win = p.locator('.core-win', { has: body });
    await body.locator('.recharts-surface').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const g = await body.evaluate((e) => ({ selects: e.querySelectorAll('select').length, chips: [...e.querySelectorAll('.chip')].map((c) => c.textContent), lines: e.querySelectorAll('.recharts-line').length }));
    const head = ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    check(`step 4: rc8's panel drawn from the frame's answer — no select of its own (${g.selects}) · ${g.chips[0]} · its head "${head}"`, g.selects === 0 && g.lines >= 1 && /확정 창/.test(g.chips[0] ?? '') && /고른 롤과 무관/.test(head), g);
    { // 걸음 8: the chart's hover — the frame's tooltip (the window · value · 95 % CI), not Recharts' own box
      const sv = await body.locator('.recharts-surface').first().boundingBox();
      let tipTx = '';
      for (let x = 0.2; x < 0.9 && !tipTx; x += 0.1) { await p.mouse.move(sv.x + sv.width * x, sv.y + sv.height * 0.5); await p.waitForTimeout(900); tipTx = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '').trim(); }
      const own = await body.evaluate((e) => (e.querySelector('.recharts-tooltip-wrapper')?.textContent ?? '').trim());
      check(`step 8: the hover says "${tipTx.slice(0, 60)}" in the frame's tooltip · Recharts' box empty ("${own}")`, /95% CI/.test(tipTx) && own === '', { tipTx, own });
      await p.mouse.move(5, 5); await p.waitForTimeout(300);
    }
    // the index from the window's tool row
    const n0 = asked.length;
    await win.locator('.core-win-tools [data-cmd="opt.rollpooled.metric"]').click();
    await p.locator('[data-list="opt.rollpooled.metric"] [data-cmd="opt.rollpooled.metric.tilt"]').click(); await p.waitForTimeout(2500);
    check(`step 4: the index from the tool row — asked with it (${asked.slice(n0).join(' · ')}) · the body's (${await body.getAttribute('data-pm')})`, asked.slice(n0).includes('tilt') && (await body.getAttribute('data-pm')) === 'tilt', asked);
    // the group's period from the matrix's bar
    const mx = p.getByTestId('matrix-body'); await mx.getByTestId('mx-main').waitFor({ timeout: 30000 });
    const pb = await mx.getByTestId('period-brush').boundingBox();
    await p.mouse.move(pb.x + pb.width * 0.05, pb.y + pb.height / 2); await p.mouse.down(); await p.mouse.move(pb.x + pb.width * 0.5, pb.y + pb.height / 2, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(2000);
    const head2 = ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    await win.locator('[data-cmd="win.lineClear"]').click(); await p.waitForTimeout(1500);
    const head3 = ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    check(`step 4: the group's period on its head ("${head2}") · its × lets it go ("${head3}")`, /기간/.test(head2) && !/기간/.test(head3), { head2, head3 });
    // two models: paged
    await p.locator('[role=treeitem][aria-level="2"]').nth(1).locator('.core-fold').click(); await p.waitForTimeout(300);
    await p.locator('[role=treeitem][aria-level="3"]').nth(1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(1500);
    const m1 = await body.getAttribute('data-model');
    await body.click({ position: { x: 20, y: 20 } }); await p.keyboard.press('PageDown'); await p.waitForTimeout(2000);
    const m2 = await body.getAttribute('data-model');
    check(`Q4: two models — paged (${m1} → PageDown → ${m2})`, !!m1 && !!m2 && m1 !== m2, { m1, m2 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
