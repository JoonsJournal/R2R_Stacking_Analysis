// F3 (rc1 field · review S5-14d §2): the FP 차트 (one bar's) is not opened for an equipment or a model (it went down to every
// bar under it and waited forever) — its command is off with its reason, at once; a roll still opens it (its bars paged).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fpchart_limit_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
    const cmd = p.locator('.core-ribbon [data-cmd="open.fpchart"]').first();
    for (const [lvl, name] of [[2, 'an equipment'], [3, 'a model']]) {
      if (lvl === 3) { await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); }
      await row(lvl, 0).click(); await p.waitForTimeout(400);
      const off = await cmd.getAttribute('aria-disabled'), why = (await cmd.getAttribute('data-tip-off')) ?? (await cmd.getAttribute('title')) ?? '';
      check(`${name} picked: FP 차트 off at once with its reason ("${why.slice(0, 50)}")`, off === 'true' && why.length > 0, { off, why });
    }
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(200);
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(4, 0).click(); await p.waitForTimeout(400);
    await p.waitForTimeout(2500);
    const rw = (await cmd.getAttribute('data-tip-off')) ?? '';
    // (7단계 차례 0 — U-142: the FP 차트 takes bars only; a roll goes down through 넘기기 › Bar 분석으로 — its bars, then on)
    // (검토 S7-103 §2 · levels.ts barRow: with 대표 켬 (U-174) a Bar window opens on a roll — its representative bar)
    const REP_ON = await p.evaluate(async () => { try { const ds = await (await fetch('/api/datasets')).json(); return (await fetch('/api/eqview/base/rep?dataset=' + ds[0].id)).ok; } catch { return false; } });
    if (REP_ON) check(`대표 켬 — a roll picked: FP 차트 on (${await cmd.getAttribute('aria-disabled')})`, (await cmd.getAttribute('aria-disabled')) !== 'true', rw);
    else check(`a roll picked: FP 차트 off — "bar 를 고르세요" (${await cmd.getAttribute('aria-disabled')} · "${rw}")`, (await cmd.getAttribute('aria-disabled')) === 'true' && /bar 를 고르세요/.test(rw), rw);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="baro.go.bar"]').first().click(); await p.waitForTimeout(2500);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(300);
    check(`its bars picked through 넘기기: FP 차트 on (${await cmd.getAttribute('aria-disabled')})`, (await cmd.getAttribute('aria-disabled')) !== 'true', await cmd.getAttribute('data-tip-off'));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
