// 검토 S7-88 §2-1: the bodies that measured their own width while they scrolled — 설비 × 요인 · 설비 순위 · 겹쳐 보기 — stay
// still: room-taking scroll bars (Windows'), 1366 and narrowed to 820, the drawing's size over 3 s one value. Usage: <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const KINDS = [{ id: 'eqfactors', tab: 'tab.eq', el: '[data-testid=eqfactors-body] svg' }, { id: 'eqrank', tab: 'tab.eq', el: '[data-testid=cmp-ranking]' },
  { id: 'rolloverlay', tab: 'tab.roll', el: '[data-testid=overlay-canvas]', rolls: true }];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  for (const k of KINDS) {
    const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    p.on('pageerror', (e) => errors.push(`${k.id}: ${String(e).slice(0, 160)}`));
    try {
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
      await p.addStyleTag({ content: '::-webkit-scrollbar { width: 15px; height: 15px; background: #ccc } ::-webkit-scrollbar-thumb { background: #888 }' });
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      await W.closeAll(p);
      if (k.rolls) { const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
        await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
        await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300); }
      await p.click(`.core-ribbon-tabs [data-tab="${k.tab}"]`); await p.waitForTimeout(200);
      await p.locator(`.core-ribbon [data-cmd="open.${k.id}"]`).first().click();
      await p.waitForSelector(k.el, { timeout: 60000 }); await p.waitForTimeout(2000);
      const size = () => p.evaluate((s) => { const g = document.querySelector(s); return g ? `${g.getAttribute('width')}x${g.getAttribute('height')}` : null; }, k.el);
      const sample = async () => { const seen = new Set(); for (let i = 0; i < 30; i++) { seen.add(await size()); await p.waitForTimeout(100); } return [...seen]; };
      const a = await sample();
      await p.setViewportSize({ width: 820, height: 640 }); await p.waitForTimeout(2500);
      const z = await sample();
      check(`${k.id}: 1366 → ${a.join(' · ')} · 820 → ${z.join(' · ')}`, a.length === 1 && z.length === 1 && a[0] && z[0], { a, z });
    } catch (e) { errors.push(`${k.id}: the script stopped: ${String(e).split('\n')[0].slice(0, 160)}`); }
    await p.context().close();
  }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === KINDS.length && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
