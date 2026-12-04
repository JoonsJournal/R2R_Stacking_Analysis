// 검토 S7-97a 동기화 나 · 동기화 대조표 X2 (대표 켬): a model picked → 층 상세 on its representative bar · a cell pressed in the roll
// matrix (another bar of that model) → '지금 묶음' that bar and 층 상세 draws it (not the representative again) · the model picked
// again in the explorer → the lead let go · 층 상세 back on the representative · page errors 0. Big copy: GROUP=EQ077|CM03.
// Usage: [GROUP=EQ077|CM03] node scripts/rep_follow_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], GROUP = process.env.GROUP || 'EQ077|CM03';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const [eq, model] = GROUP.split('|');
  const pickModel = async () => {
    await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
    const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().click(); await p.waitForTimeout(1200);
  };
  const uid = async () => p.getByTestId('barlayer-body').first().getAttribute('data-uid').catch(() => null);
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const rep = await p.evaluate(async (grp) => { const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
      return (await (await fetch(`/api/eqview/base/rep?dataset=${d}`)).json()).groups[grp]?.bar?.uid ?? null; }, GROUP);
    await pickModel();
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click(); await p.getByTestId('mx-head').first().waitFor({ timeout: 180000 });
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barlayer"]').first().click(); await p.waitForTimeout(4000);
    await W.arrange(p, 'side'); await p.waitForTimeout(3000);
    const u0 = await uid();
    check(`① ${GROUP} picked → 층 상세 on the representative (${u0})`, !!rep && u0 === rep, { u0, rep });
    const m = await p.evaluate(() => { const c = [...document.querySelectorAll('[data-testid=matrix-body] canvas.mx-canvas, [data-testid=matrix-body] canvas')].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 300).sort((a, z) => z.width * z.height - a.width * a.height)[0]; return c ? { x: c.x, y: c.y, w: c.width, h: c.height } : null; });
    await p.mouse.click(m.x + m.w * 0.3, m.y + 10); await p.waitForTimeout(3000);
    const u1 = await uid(), led = await p.locator('[role=tree] [role=treeitem][aria-level="5"][data-lead]').count();
    check(`② a matrix cell pressed → 층 상세 ${u1} (not the representative) · a bar is '지금 묶음' (${led})`, !!u1 && u1 !== rep && led === 1, { u1, rep, led });
    await pickModel(); await p.waitForTimeout(2000);
    const u2 = await uid();
    check(`③ the model picked again → the representative again (${u2})`, u2 === rep, { u2, rep });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
