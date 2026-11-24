// Stage 4 차례 8 (START_S4 8 · ARCH_시험 C-1): the bus between real tabs, over plain http (r2r.test mapped to this PC — not a
// secure context), Chrome: ① a choice in tab A is tab B's · ② a tab opened later catches up at once · ③ copy over http and
// paste back · ④ another build on the same address: the older tab stops keeping (says so), and nothing crosses the builds.
// The server serves the folder BUS_DIR; two builds are given (BUILD_X older · BUILD_Y newer — the same storage shape);
// the script copies X in, opens A · B · C, then copies Y in and opens D.
// Usage: BUS_DIR=… BUILD_X=… BUILD_Y=… NODE_PATH=frontend/node_modules node scripts/bus_check.cjs <port>
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');

const PORT = process.argv[2] ?? '8062';
const BASE = `http://r2r.test:${PORT}`;
const { BUS_DIR, BUILD_X, BUILD_Y } = process.env;
const put = (from) => { execFileSync('rm', ['-rf', BUS_DIR]); execFileSync('cp', ['-R', from, BUS_DIR]); };
(async () => {
  put(BUILD_X);
  const b = await chromium.launch({ headless: true, channel: 'chrome', args: ['--host-resolver-rules=MAP r2r.test 127.0.0.1'] });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
    const tab = async (name) => {
      const p = await ctx.newPage(); p.on('pageerror', (x) => errors.push(`${name}: ${String(x).slice(0, 160)}`));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      return p;
    };
    const foot = (p) => p.getByTestId('explorer-foot').innerText().then((x) => x.split('\n')[0]);
    const A = await tab('A');
    const secure = await A.evaluate(() => window.isSecureContext);
    check(`C-1: not a secure context (${BASE})`, secure === false, secure);
    const B = await tab('B');
    // ① a choice in A is B's
    const row = (p, l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await A.bringToFront();
    await row(A, 2, 0).locator('.core-fold').click(); await row(A, 3, 0).locator('.core-fold').click(); await A.waitForTimeout(400);
    await row(A, 4, 0).click(); await row(A, 4, 1).click({ modifiers: ['Meta'] }); await A.waitForTimeout(300);
    const fa = await foot(A);
    let fb = '';
    for (let i = 0; i < 20 && fb !== fa; i++) { await B.waitForTimeout(200); fb = await foot(B); }
    check(`① a choice in A ("${fa}") — B's at once ("${fb}")`, fa.startsWith('롤 2') && fb === fa, { fa, fb });
    // ② a tab opened later catches up
    const C = await tab('C');
    const fc = await foot(C);
    check(`② a tab opened later has it ("${fc}")`, fc === fa, fc);
    // ③ copy over http (A's FP 연속 차트 — a point's values) and paste back
    await A.bringToFront();
    await A.click('.core-rbtn[data-cmd="open.fprun"]');
    const w = A.locator('[data-testid=fprun-body]').first();
    await w.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await A.waitForTimeout(1500);
    const cv = await w.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    await A.mouse.click(cv.x + cv.width * 0.4, cv.y + cv.height * 0.5); await A.waitForTimeout(800);
    await A.keyboard.press(process.platform === 'darwin' ? 'Meta+c' : 'Control+c'); await A.waitForTimeout(1500);
    const pasted = await A.evaluate(() => { const t = document.createElement('textarea'); document.body.appendChild(t); t.focus(); return new Promise((f) => { t.addEventListener('paste', (e) => { f(e.clipboardData?.getData('text') ?? ''); }); setTimeout(() => f(null), 1500); }); }).catch(() => null);
    const pasteKey = process.platform === 'darwin' ? 'Meta+v' : 'Control+v';
    let got = pasted;
    if (got == null) {
      const pr = A.evaluate(() => new Promise((f) => { const t = document.querySelector('textarea:last-of-type'); t.focus(); t.addEventListener('paste', (e) => f(e.clipboardData?.getData('text') ?? ''), { once: true }); setTimeout(() => f('(no paste)'), 2000); }));
      await A.keyboard.press(pasteKey); got = await pr;
    }
    const lines = (got ?? '').split('\n');
    check(`③ copy over http, pasted back: ${lines.length - 1} value lines · head "${(lines[0] ?? '').slice(0, 40)}"`, lines.length > 1 && /\t/.test(lines[0]), { first: (got ?? '').slice(0, 120) });
    // ④ another build on the same address: Y (newer) in a new tab D
    put(BUILD_Y);
    const D = await tab('D');
    await A.bringToFront(); await A.waitForTimeout(3500);
    const said = await A.evaluate(() => document.body.innerText.includes('이 창에서 바꾼 것은 남지 않습니다'));
    check('④ the older tab A says it keeps nothing now (a newer build is open)', said, said);
    // nothing crosses: A changes its choice — D does not follow
    const fd0 = await foot(D);
    await row(A, 4, 2).click(); await A.waitForTimeout(1500);
    const fa2 = await foot(A), fd1 = await foot(D);
    check(`④ nothing crosses the builds: A now "${fa2}" — D stays "${fd1}"`, fa2 !== fa && fd1 === fd0, { fa2, fd0, fd1 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  put(BUILD_X);
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
