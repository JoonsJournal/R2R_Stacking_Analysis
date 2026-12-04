// U-174 · 검토 S7-96b §1-1 #6: the pictures of the representative bar · roll with the switches on (the rc6 branch) — the explorer's
// ★ ◆ ◇ · 성분 비교's [대표 bar ▸] · a Bar window's head line ('대표 bar — …') · (the roll matrix and the '대상' tab: rep_mx_check).
// Every picture through shot_guard (a data set name with a kept-out word visible → no picture). GROUP=EQ077|CM03 (the big copy).
// Usage: [GROUP=EQ077|CM03] [VIEW=1366x768] node scripts/rep_shots.cjs <base> <outDir>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], GROUP = process.env.GROUP || 'EQ077|CM03';
const [VW, VH] = (process.env.VIEW || '1920x1065').split('x').map(Number);
const errors = [];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: VW, height: VH } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const [eq, model] = GROUP.split('|');
  const pickModel = async () => {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
    const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); // (the explorer keeps what was open — unfold only when folded)
    if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
    const m = p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first();
    if ((await m.getAttribute('aria-expanded')) === 'false') { await m.locator('.core-fold').click(); await p.waitForTimeout(600); }
    await m.click(); await p.waitForTimeout(800);
  };
  const done = [];
  const quiet = () => p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); // (a notice gone before a picture)
  try {
    await pickModel();
    await quiet();
    await shot(p.locator('[role=tree]').first(), { path: `${OUT}/rep_explorer_marks_d${VW}.png` }); done.push('explorer');
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.partcmp"]').first().click();
    await p.getByTestId('partcmp-rep').first().waitFor({ timeout: 180000 }); await p.waitForTimeout(2000);
    await quiet();
    await shot(p.getByTestId('partcmp-legend').first(), { path: `${OUT}/rep_partcmp_button_d${VW}.png` }); done.push('partcmp');
    await pickModel();
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(300); await p.locator('.core-ribbon [data-cmd="open.barlayer"]').first().click();
    await p.getByTestId('rep-line').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
    await quiet();
    await shot(p.locator('.core-win').last(), { path: `${OUT}/rep_bar_headline_d${VW}.png` }); done.push('bar window');
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`pictures: ${done.join(' · ')}`); console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(done.length === 3 && !errors.length ? 0 : 1);
})();
