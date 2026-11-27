// S5-21b 경과 시간 (5단계 차례 7 걸음 3): the 2판 roll matrix's column basis 경과 시간 — the tool row's 열 기준 offers it,
// the question carries col_mode=time, the column means give way to the reason, a cell's tooltip says its start · how long ·
// the pause before it, and back to bar 순번 the means are there again.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_time_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = [];
    p.on('request', (r) => { if (/\/matrix\?/.test(r.url())) asked.push(new URL(r.url()).searchParams.get('col_mode')); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const lv = (l) => p.locator(`[role=treeitem][aria-level="${l}"]`);
    await lv(2).nth(0).locator('.core-fold').click(); await p.waitForTimeout(400); await lv(3).nth(0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    const body = p.getByTestId('matrix-body').first(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(5000);
    const w = p.locator('.core-win').first();
    const col = w.locator('.core-win-tools [data-cmd="opt.rollmatrix.col"]');
    check(`열 기준 on the tool row (${await col.count()})`, (await col.count()) === 1, null);
    await col.click(); await p.waitForTimeout(300);
    const item = p.locator('[data-list="opt.rollmatrix.col"] [data-cmd="opt.rollmatrix.col.time"]');
    const itemText = ((await item.textContent().catch(() => '')) ?? '').trim();
    await item.click(); await p.waitForTimeout(5000);
    const off = ((await body.getByTestId('mx-prof-off').textContent().catch(() => '')) ?? '');
    check(`경과 시간 ("${itemText}") → asked col_mode=time (${asked.slice(-1)}) · the means give way: "${off.slice(0, 40)}"`, /경과 시간/.test(itemText) && asked.includes('time') && /열 평균 없음/.test(off), { asked, off });
    // a cell's tooltip: the frame's (its body's canvas — hover the middle of the first row)
    const cv = body.locator('[data-testid=mx-main]').first(); const bx = await cv.boundingBox();
    let tip = '';
    for (const fx of [0.05, 0.1, 0.2, 0.3]) {
      await p.mouse.move(bx.x + bx.width * fx, bx.y + 12, { steps: 2 }); await p.waitForTimeout(700);
      tip = ((await p.locator('.core-tip').first().textContent({ timeout: 300 }).catch(() => '')) ?? '');
      if (/걸린/.test(tip)) break;
    }
    check(`a cell's tooltip: start · how long ("${tip.replace(/\s+/g, ' ').slice(0, 70)}")`, /시작 \d\d:\d\d · 걸린 /.test(tip), tip.slice(0, 200));
    await p.mouse.move(2, 2);
    { // S5-27 §3: the ticks follow the span — the whole rolls (hours, the longest pauses in) vs zoomed in (⌘+wheel)
      const ax = body.locator('[data-testid=mx-axis]').first();
      const whole = Number(await ax.getAttribute('data-tick-step'));
      await p.mouse.move(bx.x + bx.width * 0.2, bx.y + bx.height * 0.3); await p.keyboard.down('Meta');
      for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -400); await p.waitForTimeout(150); }
      await p.keyboard.up('Meta'); await p.waitForTimeout(800);
      const zoomed = Number(await ax.getAttribute('data-tick-step'));
      const set = [5, 10, 15, 30, 60, 120, 240, 480, 960, 1440];
      check(`경과 시간's ticks follow the span (whole ${whole} min → zoomed ${zoomed} min)`, set.includes(whole) && set.includes(zoomed) && zoomed < whole, { whole, zoomed });
      await p.mouse.move(2, 2);
    }
    await col.click(); await p.waitForTimeout(300);
    await p.locator('[data-list="opt.rollmatrix.col"] [data-cmd="opt.rollmatrix.col.bar"]').click(); await p.waitForTimeout(4000);
    check(`back to bar 순번: the means again (${await body.getByTestId('mx-prof-off').count()})`, (await body.getByTestId('mx-prof-off').count()) === 0, asked.slice(-3)); // (the bar answer is the result store's from before — no new request)
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
