// REVIEW S6-27 §1 ① (rc3 앞): a 롤 분석 window says the server's reason when its question is refused (4xx with a string
// detail — 68f1f870, baro/server.ts), as the Bar windows do for a bar of too few layers. The real roll path (the data set
// deleted under an open window) is not made on the gate server: the roll matrix answer (롤 요약 asks it) is answered here
// with a 409 and a reason, then with a 409 and no body (the code and path, as before), then let through (drawn again).
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/refusal_words_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const WHY = '시험의 까닭 — 이 데이터 세트는 지워졌습니다';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    let mode = 'why'; // why · bare · pass
    await p.route(/\/api\/.*matrix\?/, (r) => (mode === 'pass' ? r.continue()
      : r.fulfill({ status: 409, contentType: 'application/json', body: mode === 'why' ? JSON.stringify({ detail: WHY }) : '' })));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(500);
    const body = () => p.evaluate(() => (document.querySelector('.core-win .core-win-body')?.innerText ?? '').replace(/\s+/g, ' ').trim());
    const open = async () => {
      while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); }
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
      await p.locator('.core-ribbon [data-cmd="open.rollsum"]').first().click(); await p.waitForTimeout(2500);
      return body();
    };
    let t = await open();
    check('409 + reason: the 롤 요약 window says the server\'s reason', t.includes(WHY), t.slice(0, 140));
    check('… not the bare code and path', !/409 \//.test(t), t.slice(0, 140));
    mode = 'bare'; t = await open();
    check('409 with no body: the code and path, as before', /409 \/.*matrix/.test(t) && !t.includes(WHY), t.slice(0, 140));
    mode = 'pass'; t = await open();
    check('let through: drawn again (no refusal words)', !t.includes(WHY) && !/409/.test(t) && t.length > 20, t.slice(0, 140));
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 4 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
