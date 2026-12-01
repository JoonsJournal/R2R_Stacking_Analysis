// Stage 4 step 14 (ARCH_07 6.5 G-f — the field's conditions, S2-13 · U-96): the field opens the app over plain http from
// other PCs, where the browser gives no secure-only features (clipboard · Web Locks · crypto.randomUUID). Here the name
// r2r.test is mapped to this PC in Chrome (no port opened to the network), so the page is not a secure context, against
// the server that serves the built app (as the field's). The 2판 windows: the FP 연속 차트 on two rolls draws · a point
// is chosen · its values are copied (the frame's copy — the old way inside the key press) · the FP 차트 opens and draws ·
// [Excel 로] gives the file · no page error · no failed request.
// Usage: NODE_PATH=frontend/node_modules node scripts/field_insecure_check.cjs <port of the server that serves the app>
const { chromium } = require('playwright');

const PORT = process.argv[2] ?? '8062';
const BASE = `http://r2r.test:${PORT}`;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome', args: [`--host-resolver-rules=MAP r2r.test 127.0.0.1`] });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [], failed = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, acceptDownloads: true });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 400) failed.push(`${r.status()} ${r.url().replace(/^https?:\/\/[^/]+/, '')}`); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    const env = await p.evaluate(() => ({ secure: window.isSecureContext, uuid: typeof crypto.randomUUID, clip: typeof navigator.clipboard, locks: typeof navigator.locks, origin: location.origin }));
    check(`the page is not a secure context (${env.origin} — clipboard ${env.clip} · locks ${env.locks} · randomUUID ${env.uuid})`, !env.secure && env.clip === 'undefined' && env.uuid === 'undefined', env);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = p.locator('[data-testid=fprun-body]').first();
    await w.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    check('the FP 연속 차트 window draws on two rolls', (await w.locator('[data-testid=fprun-chart] canvas').count()) > 2, null);
    // a point, then its values copied (⌘C / Ctrl + C over the chart — the key press is the user's act the old way needs)
    const plot = await w.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await p.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await p.waitForTimeout(800);
    const win = p.locator('.core-win', { has: w }).first();
    const said = async () => `${await win.innerText()} ${(await win.locator('[data-tip]').evaluateAll((e) => e.map((x) => x.getAttribute('data-tip')).join(' ')))}`;
    const point = /Bar\d+ · \d+층/.exec(await said())?.[0];
    await p.keyboard.press(process.platform === 'darwin' ? 'Meta+c' : 'Control+c');
    let copied = '';
    for (let i = 0; i < 30 && !/복사함|복사하지 못함/.test(copied); i++) { await p.waitForTimeout(200); copied = (/(\d+층 복사함|복사하지 못함[^ ]*)/.exec(await said()) ?? [''])[0]; }
    check(`a point (${point}) — its values copied over plain http ("${copied}")`, !!point && /층 복사함/.test(copied), { point, copied });
    // [Excel 로] with the FP 연속 차트 in use: the server's job gives the file
    await win.locator('.core-win-head').click({ position: { x: 30, y: 8 } }); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(150);
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.locator('.core-ribbon [data-cmd="baro.export.xlsx"]').first().click()]);
    check(`[Excel 로] gives the file (${d.suggestedFilename()})`, /\.xlsx$/.test(d.suggestedFilename()), d.suggestedFilename());
    // the FP 차트 window (the second exemplar) draws its bar — the FP 연속 차트 closed and another roll picked first (the FP 차트
    // pages at most 100 bars and says so above that — 0a99489e · 11/26: the two rolls are 114; a window opened while
    // another is in use takes that one's target — U-27)
    await win.locator('[data-cmd="win.close"]').click(); await p.waitForTimeout(300);
    await row(4, 2).click(); await p.waitForTimeout(300); // (a third roll — a click inside the picked two only moves the current one: 5단계 3-나)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(150);
    await p.click('.core-rbtn[data-cmd="open.fpchart"]');
    const fc = p.locator('[data-testid=fpchart-body]').first();
    await fc.locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
    check('the FP 차트 window draws its bar', (await fc.locator('[data-testid=fp-chart-y]').count()) === 1, null);
    check(`no request failed (4xx · 5xx — ${failed.length})`, failed.length === 0, failed);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
