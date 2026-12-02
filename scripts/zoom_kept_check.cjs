// The group's zoom kept by the FP run chart (its kind's keep — `{ v, for }`) as 롤 경향 · 품질 사슬 read it: beside an FP run
// chart in one group, the chart zoomed (⌘+wheel) → the window stays (before: `.join` on the kept object — the page went
// blank) · no page error · its bar axis follows the zoom (its head's bars change).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/zoom_kept_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const KINDS = [['rolltrend', 'trend-body', 'rt-head'], ['rollchain', 'chain-body', 'chain-head']];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  for (const [kind, tid, head] of KINDS) {
    const errors = [];
    try {
      const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await row(3, 0).click(); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
      await p.click(`.core-ribbon [data-cmd="open.${kind}"]`);
      const body = p.getByTestId(tid); await body.getByTestId(head).waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
      await p.click('.core-ribbon [data-cmd="open.fprun"]'); const fb = p.getByTestId('fprun-body'); await fb.waitFor({ timeout: 120000 }); await p.waitForTimeout(6000);
      // (검토 S7-71 §3 ② — 뜻을 바로잡음: the head's axis read as numbers — its bars in view; the FP run chart's zoom is kept for
      //  its own rolls, so a window of other rolls keeps its whole axis — it does not take another window's zoom)
      const axisNow = () => body.getByTestId(head).evaluate((e) => ({ n: Number(e.getAttribute('data-n')), first: Number(e.getAttribute('data-first')), last: Number(e.getAttribute('data-last')) }));
      const a0 = await axisNow();
      const cv = fb.locator('canvas'); let box = null;
      for (let i = 0; i < await cv.count(); i++) { const bx = await cv.nth(i).boundingBox(); if (bx && bx.height > 100) { box = bx; break; } }
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.keyboard.down('Meta'); await p.mouse.wheel(0, -400); await p.keyboard.up('Meta'); await p.waitForTimeout(2500);
      const alive = await body.count();
      const a1 = alive ? await axisNow() : null;
      check(`${kind}: the FP run chart beside it zoomed — the window stays (${alive}) · no page error · its head's axis the whole of its rolls (bars ${a1?.first} … ${a1?.last} of ${a1?.n} · before ${a0.first} … ${a0.last})`,
        alive === 1 && errors.length === 0 && !!a1 && a1.n > 0 && a1.first === 0 && a1.last === a1.n - 1 && a1.first === a0.first && a1.last === a0.last, { errors, a0, a1 });
      await p.close();
    } catch (e) { check(`${kind}: the script ran to the last step`, false, [String(e).split('\n')[0], ...errors]); }
  }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
