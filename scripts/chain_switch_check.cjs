// 검토 S7-78 §3 (밤 12/2 scenario_walk 의 404): 품질 사슬 on one model (no roll picked) · the pick moved to a model of
// another equipment, again and again — while the roll matrix of the new model is on its way the store shows the old one
// (`old`): its first roll must not be asked with the new model. ① no quality-chain answer other than 200 over the moves ·
// ② the window draws the last model's chain (data-roll of its rolls) · page errors 0.
// Usage: node scripts/chain_switch_check.cjs <base>   (a data set with several equipment)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [], bad = [];
let asked = 0;
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  p.on('response', (r) => { if (r.url().includes('/quality-chain')) { asked += 1; if (r.status() !== 200) bad.push(`${r.status()} ${decodeURIComponent(r.url().split('/api/')[1] ?? r.url()).slice(0, 120)}`); } });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const eqs = p.locator('[role=treeitem][aria-level="2"]');
    const modelOf = async (i) => { const e = eqs.nth(i); if ((await e.getAttribute('aria-expanded')) !== 'true') { await e.locator('.core-fold').click(); await p.waitForTimeout(400); }
      return e.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]'); };
    await (await modelOf(0)).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon [data-cmd="open.rollchain"]'); await p.waitForTimeout(4000);
    const seq = [3, 1, 5, 2, 7, 4];
    let last = '';
    for (const i of seq) { const m = await modelOf(i); last = ((await m.innerText()) ?? '').split('\n')[0]; await m.click(); await p.waitForTimeout(1200); }
    await p.waitForTimeout(6000);
    check(`① ${seq.length} moves between equipment · quality-chain asked ${asked} · not 200: ${bad.length}`, asked > 0 && bad.length === 0, bad.slice(0, 4));
    const head = ((await p.locator('section.core-win[data-kind=rollchain] .core-win-head').first().innerText()) ?? '').replace(/\s+/g, ' ');
    check(`② the window on the last model ("${last}") · head "${head.slice(0, 60)}"`, head.includes(last.trim().slice(0, 4)), { last, head });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
