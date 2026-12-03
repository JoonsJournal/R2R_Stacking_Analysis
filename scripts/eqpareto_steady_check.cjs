// 검토 S7-87d §3: 손실 Pareto (and 프로파일 비교's drawing) stay still — in narrow windows (1366 · two side by side · the window
// narrowed till the line above the drawing takes two lines) the svg's width · height never change over 3 s (sampled 30 times).
// The flicker was the body measuring itself while it scrolled. The answer is served with long factor names (the site's). Usage: node scripts/eqpareto_steady_check.cjs <base> [w]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], VW = Number(process.argv[3] || 1366);
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: VW, height: 768 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  // (the site's factor names are long — the line above the drawing wraps; dev data's are short: the answer served with long names)
  await p.route(/\/eqview\/pareto\?/, async (route) => { const r = await route.fetch(); const j = await r.json();
    for (const f of j.factors ?? []) f.name = `${f.name} — 현장처럼 긴 요인 이름(설비 · 롤 · 위치 · 카메라)`; await route.fulfill({ response: r, json: j }); });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    // (Windows' scrollbars take room — a Mac's float over: the loop shows only with room-taking bars, as on site)
    await p.addStyleTag({ content: '::-webkit-scrollbar { width: 15px; height: 15px; background: #ccc } ::-webkit-scrollbar-thumb { background: #888 }' });
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.eqpareto"]').first().click();
    await p.waitForSelector('[data-testid=eqpareto-bar]', { timeout: 60000 }); await p.waitForTimeout(1500);
    const svgOf = (sel) => p.evaluate((s) => { const g = document.querySelector(s); return g ? `${g.getAttribute('width')}x${g.getAttribute('height')}` : null; }, sel);
    const sample = async (sel) => { const seen = new Set(); for (let i = 0; i < 30; i++) { seen.add(await svgOf(sel)); await p.waitForTimeout(100); } return [...seen]; };
    const one = await sample('[data-testid=eqpareto-body] svg');
    check(`손실 Pareto alone at ${VW} — the svg's size over 3 s: ${one.join(' · ')}`, one.length === 1 && one[0], { one });
    // narrowed till the line above the drawing takes two lines (the site's long factor names do that at full width)
    await p.setViewportSize({ width: 820, height: 640 }); await p.waitForTimeout(2500);
    const lines = await p.evaluate(() => { const l = document.querySelector('[data-testid=eqpareto-line]'); if (!l) return 0; const lh = parseFloat(getComputedStyle(l).lineHeight) || 16; return Math.round(l.getBoundingClientRect().height / lh); });
    const two = await sample('[data-testid=eqpareto-body] svg');
    check(`narrowed to 820 (the line above: ${lines} line(s)) — the svg's size over 3 s: ${two.join(' · ')}`, two.length === 1 && two[0], { two, lines });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
