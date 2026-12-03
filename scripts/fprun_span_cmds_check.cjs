// rc5 #6 ⑦ (S9f 7 · rc8 RollFpRun's span chip): the FP 연속 차트's span buttons as the window's commands (its menu):
// ① no span — the five off (with a reason) ② a span inside one bar — 이어 보기 · 값 맞춤 · 원인 · xlsx on, 재생 off with
// rc8's animation reason (not in 2판 yet) ③ 이 구간 이어 보기 → the window's '이어 보기' note ④ 구간 xlsx → the frame's job line
// ⑤ page errors 0. Usage: node scripts/fprun_span_cmds_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { menuLine } = require('./lib/menuLine.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const IDS = ['spanStitch', 'spanFit', 'spanPlay', 'spanCause', 'spanXlsx'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await W.closeAll(p);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(200);
    await W.openN(p, 'fprun', 1);
    const body = p.locator('[data-testid=fprun-body]').first();
    await body.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2000);
    const win = p.locator('.core-win:has([data-testid=fprun-body])').first();
    const plot = async () => body.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    const openMenu = async () => { const c = await plot(); await p.mouse.click(c.x + c.width * 0.105, c.y + c.height * 0.5, { button: 'right' }); await p.waitForTimeout(400); }; // (on the span — as fprun_options does)
    // (one menu for the five — Esc would let the span go too; the menu is closed by a press on its own head)
    const menuState = async () => { const st = {}; await openMenu();
      for (const id of IDS) { const it = await menuLine(p, `fprun.${id}`); st[id] = (await it.count()) ? ((await it.getAttribute('aria-disabled')) === 'true' ? 'off' : 'on') : 'none'; }
      await p.mouse.click(5, 1070); await p.waitForTimeout(300); return st; };
    const run = async (id) => { await openMenu(); await (await menuLine(p, `fprun.${id}`)).click(); await p.waitForTimeout(1500); };
    const s0 = await menuState();
    check(`① no span — ${JSON.stringify(s0)}`, IDS.every((id) => s0[id] === 'off'), s0);
    const cv = await body.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    const x = (f) => cv.x + cv.width * f, y = cv.y + cv.height / 2;
    await p.mouse.move(x(0.10), y); await p.mouse.down(); await p.mouse.move(x(0.11), y, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(900); // (a span inside the first bar)
    const s1 = await menuState();
    check(`② a span inside one bar — ${JSON.stringify(s1)}`, s1.spanStitch === 'on' && s1.spanFit === 'on' && s1.spanCause === 'on' && s1.spanXlsx === 'on' && s1.spanPlay === 'off', s1);
    await run('spanXlsx'); await p.waitForTimeout(1500);
    const line = await p.evaluate(() => document.body.innerText.match(/[^\n]*xlsx[^\n]*/)?.[0] ?? '');
    check(`④ 구간 xlsx → the frame's job line ("${line.slice(0, 60)}")`, /xlsx/.test(line), { line });
    await run('spanStitch');
    const note = await win.locator('[data-note=stitch]').count();
    check(`③ 이 구간 이어 보기 → the window's '이어 보기' note (${note})`, note === 1, { note });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
