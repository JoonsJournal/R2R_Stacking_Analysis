// rc8 판 6 (START_rc8 §2 · 시안 S7b G6_Impact): the 영향 보기 window on the big copy — EQ (EQ104 at first: its cause answers made) ·
// its first model → open.impact → the head large · ① 한눈표 panel (a row a phenomenon · a cell a result · the plate's marks) ·
// 우선순위 · 차이 폭포 said '없음' · 짝지은 견줌 · bar 크기의 산포 · a cell pressed → its pairs in ③ · page errors 0 · a picture (OUT).
// Usage: [EQ=EQ104] [MODEL=CM09] [MAKE=0] node scripts/g6_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ104';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1300 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.fill('[data-testid=explorer-filter]', EQ); await p.waitForTimeout(800);
    const eq = p.locator('[role=treeitem][aria-level="2"]', { hasText: EQ }).first(); await eq.locator('.core-fold').click(); await p.waitForTimeout(500);
    const eb = await eq.boundingBox(), kids = p.locator('[role=treeitem][aria-level="3"]'); let m = null;
    for (let i = 0; i < await kids.count(); i++) { const bx = await kids.nth(i).boundingBox(); if (bx && eb && bx.y > eb.y) { m = kids.nth(i); break; } }
    if (process.env.MODEL) { const mm = p.locator('[role=treeitem][aria-level="3"]', { hasText: process.env.MODEL }).first(); if (await mm.count()) m = mm; } // (a model by name — roll count matters for the marks)
    await m.click(); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.impact"]').first().click();
    let body = p.getByTestId('impact-body').last();
    await p.waitForFunction(() => !!document.querySelector('[data-testid=impact-body][data-state]'), null, { timeout: 900000 }); await p.waitForTimeout(1200);
    if (process.env.MAKE !== '0' && (await body.getAttribute('data-state')) === 'missing') { // (12/15: on by default — the cause answers live in the server's memory, so a restarted server (the night) has none; MAKE=0 off) // (the window's own way: [원인 분석 ▸] → the cause answers made → 영향 보기 again)
      await body.getByTestId('impact-cause').click();
      await p.locator('[data-testid=c1], [data-testid=cause-found]').first().waitFor({ timeout: 900000 }); await p.waitForTimeout(2000);
      await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.impact"]').first().click(); await p.waitForTimeout(1500);
      await p.waitForFunction(() => [...document.querySelectorAll('[data-testid=impact-body]')].some((x) => x.getAttribute('data-state') === 'ready'), null, { timeout: 900000 }).catch(() => {});
    }
    const body2 = p.locator('[data-testid=impact-body][data-state=ready]').last();
    if (await body2.count()) body = body2;
    const st = await body.getAttribute('data-state');
    check(`${EQ}: the answer is ready (${st})`, st === 'ready', { st });
    if (st === 'ready') {
      const ids = ['g6-title', 'g6-glance', 'g6-priority', 'g6-pairs', 'g6-fall', 'g6-size'], n = await Promise.all(ids.map((t) => body.getByTestId(t).count()));
      const rows = await body.getByTestId('impact-row').count(), cells = await body.getByTestId('impact-cell').count();
      check(`panels ${n.join('')} · rows ${rows} · cells ${cells}`, n.every((x) => x === 1) && rows > 0 && cells > 0, { n, rows, cells });
      await body.getByTestId('impact-cell').first().click(); await p.waitForTimeout(1200);
      const pairs = await body.getByTestId('g6-pairs').locator('[data-testid=impact-pairs]').count();
      check(`a cell pressed → ③ shows its pairs (${pairs})`, pairs === 1, { pairs });
      const over = await body.evaluate((el) => { const r = el.getBoundingClientRect(); let k = 0; el.querySelectorAll('[data-plate-box], svg, table').forEach((x) => { const q = x.getBoundingClientRect(); if (q.width && q.right > r.right + 1) k++; }); return k; });
      check(`nothing past the window's right edge (${over})`, over === 0, { over });
      if (OUT) { await p.setViewportSize({ width: 1920, height: 1800 }); await p.waitForTimeout(1200); await shot(body, { path: `${OUT}/S8_g6_${EQ}_d1920.png` }); }
    }
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
