// Review S5-21a: the 2판 FP run chart's 가로축 — rc8's 실제 시각 on the window's tool row and its quick menu (not the
// ribbon's tab only). With the model EQ001 › CM03 (5 rolls): ① the tool row and the quick menu offer it ② 실제 시각 puts
// every bar (NG bars too) at its own time — the x of its start = (t0 − first t0) / (last t1 − first t0) × width, rc8's
// R14 rule (the same code in both frames) — so a pause between bars is a gap ③ the head names the pauses (⏸ n분) as rc8
// ④ back to 이어 붙이기: the bars where they were.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/xmode_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    let run = null;
    p.on('response', async (r) => { if (/\/fp-run\?/.test(r.url()) && !/x0=/.test(r.url()) && r.status() === 200) { try { run = await r.json(); } catch { /* (aborted) */ } } });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const w = p.locator('.core-win').first(), body = p.getByTestId('fprun-body').first();
    await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(5000);
    const row = body.locator('[data-testid=fprun-chart] canvas').first();
    const barX = async () => JSON.parse((await row.getAttribute('data-bar-x')) ?? '[]');
    const join = await barX();
    // ① the tool row · the quick menu
    const tool = w.locator('.core-win-tools [data-cmd="opt.fprun.xmode"]');
    const pl = await row.boundingBox();
    await p.mouse.click(pl.x + pl.width * 0.5, pl.y + pl.height * 0.5, { button: 'right' }); await p.waitForTimeout(400);
    const inMenu = await (await menuLine(p, 'opt.fprun.xmode')).count(); // (걸음 2-5 ②: under '이 창의 표시' when the menu is over twelve)
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check(`① 가로축 on the tool row (${await tool.count()}) and in the quick menu (${inMenu})`, (await tool.count()) === 1 && inMenu > 0, { inMenu });
    // ② 실제 시각
    await tool.click(); await p.locator('[data-list="opt.fprun.xmode"] [data-cmd="opt.fprun.xmode.time"]').click(); await p.waitForTimeout(4000);
    const mode = await body.locator('[data-testid=fprun]').first().getAttribute('data-xmode');
    const time = await barX();
    const W = pl.width, bars = run?.bars ?? [];
    const t = (s) => Date.parse(s);
    const t0 = bars.length ? t(bars[0].t0) : 0, span = bars.length ? t(bars[bars.length - 1].t1) - t0 : 1;
    const want = bars.map((x) => [x.uid, ((t(x.t0) - t0) / span) * W]);
    const at = new Map(time);
    const off = want.map(([u, x]) => Math.abs((at.get(u) ?? -1e9) - x));
    const worst = off.length ? Math.max(...off) : null;
    const gaps = bars.filter((x, i) => i > 0 && x.gap_before_min).length;
    const ngs = bars.filter((x) => x.ng).length;
    check(`② 실제 시각 (data-xmode ${mode}): every bar at its time — ${bars.length} bars (NG ${ngs}) · the worst off ${worst?.toFixed(1)} px · pauses ${gaps}`,
      mode === 'time' && bars.length > 5 && time.length === bars.length && worst != null && worst < 3 && gaps > 0, { worst, n: bars.length, got: time.length });
    const sameAsJoin = time.every(([u, x]) => Math.abs(x - (new Map(join).get(u) ?? -1e9)) < 0.5);
    check('   the bars moved off the joined places (a pause is a gap)', !sameAsJoin, null);
    // ③ the head names the pauses as rc8 (its canvas — the time head)
    const headTag = await body.locator('[data-testid=fprun-head]').first().evaluate((e) => e.tagName);
    check(`③ the head is rc8's time head (${headTag})`, headTag === 'CANVAS', headTag);
    // ④ back
    await w.locator('.core-win-tools [data-cmd="opt.fprun.xmode"]').click(); await p.locator('[data-list="opt.fprun.xmode"] [data-cmd="opt.fprun.xmode.join"]').click(); await p.waitForTimeout(3000);
    const back = await barX();
    check('④ back to 이어 붙이기: the bars where they were', JSON.stringify(back) === JSON.stringify(join), { join: join.slice(0, 3), back: back.slice(0, 3) });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
