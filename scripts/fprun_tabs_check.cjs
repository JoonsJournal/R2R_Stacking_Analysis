// Review S4-45 (stage 4 차례 4 걸음 8): two 2판 tabs of one browser — one work space, a window of the FP 연속 차트 in each
// on the same chosen rolls (the same sync group): what is pointed at in tab A is drawn in tab B's window (the pointer — a
// signal) · the point chosen in A shows in B (the group's view — kept) · the zoom while A's wheel turns is followed by
// B (a live value) and the rest is kept once. Headless Chrome against a built app.
// Usage: NODE_PATH=frontend/node_modules node scripts/fprun_tabs_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    const tab = async (pick) => {
      const p = await ctx.newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
      await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      if (pick) {
        const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
        await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
        await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
      }
      if (!(await p.locator('[data-testid=fprun-body]').count())) await p.click('.core-rbtn[data-cmd="open.fprun"]');
      await p.locator('[data-testid=fprun-body] [data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
      await p.waitForTimeout(1500);
      return p;
    };
    const A = await tab(true);
    const B = await tab(false); // (the chosen rolls are the work space's — B opens its window on them)
    const bodyA = A.locator('[data-testid=fprun-body]').first(), bodyB = B.locator('[data-testid=fprun-body]').first();
    const plot = await bodyA.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    // the pointer: A points · B's marks canvas draws it
    await A.bringToFront();
    for (let i = 0; i < 8; i++) { await A.mouse.move(plot.x + plot.width * (0.3 + 0.02 * i), plot.y + plot.height * 0.5); await A.waitForTimeout(40); }
    await A.waitForTimeout(400);
    const pa = await bodyA.locator('[data-testid=fprun-marks]').first().getAttribute('data-pointer');
    const pb = await bodyB.locator('[data-testid=fprun-marks]').first().getAttribute('data-pointer');
    check(`the pointer of tab A is drawn in tab B's window (${pb})`, pa && pb && pa.split('|').slice(0, 2).join('|') === pb.split('|').slice(0, 2).join('|'), { pa, pb });
    // the chosen point: kept in the group's view — B shows it
    await A.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await A.waitForTimeout(1200);
    const ca = await A.locator('.core-win', { has: A.locator('[data-testid=fprun-body]') }).first().locator('[data-note=point]').textContent().catch(() => null);
    const cb = await B.locator('.core-win', { has: B.locator('[data-testid=fprun-body]') }).first().locator('[data-note=point]').textContent().catch(() => null);
    check('the point chosen in tab A shows in tab B\'s window', ca && ca === cb, { ca, cb });
    // the zoom while A's wheel turns: B follows (live), and the rest is the same
    await A.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
    const zk = await A.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
    await A.keyboard.down(zk);
    for (let i = 0; i < 10; i++) { await A.mouse.wheel(0, -60); await A.waitForTimeout(30); }
    await A.keyboard.up(zk);
    await A.waitForTimeout(120);
    const za = await bodyA.locator('[data-testid=fprun]').getAttribute('data-zoom');
    const zb = await bodyB.locator('[data-testid=fprun]').getAttribute('data-zoom');
    await A.waitForTimeout(900);
    const zb2 = await bodyB.locator('[data-testid=fprun]').getAttribute('data-zoom');
    check(`the zoom while A's wheel turns is followed by tab B (live) and kept (${zb2})`, za && za === zb && zb2 === za, { za, zb, zb2 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
