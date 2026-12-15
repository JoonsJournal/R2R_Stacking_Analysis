// 검토 S8-8 R-4 (field 12/15: zoomed in, a Shift + drag moved fast up · down but slowly sideways on '실제 시각'): the time axis
// fetches ahead as the joined axis does, and a sideways pan there moves in time. ① 실제 시각 · zoomed about 4× · fetched ahead
// ② Shift + drag 300 px → at most 1 request to the server ③ the point pressed stays under the hand (± 2 px — read from the
// chart's time window) ④ the same drag on 이어 붙이기 — the time each took, side by side (said, not judged).
// The scene copy (EQ=SCX16 — its turn card opens the FP chart). Usage: [EQ=SCX16] node scripts/fprun_time_pan_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], EQ = process.env.EQ || 'SCX16';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b);
  const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, colorScheme: 'dark' });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  let asks = 0; ctx.on('request', (r) => { if (/\/fp-run(\?|$)/.test(r.url())) asks += 1; });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 180000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    await p.getByTestId('cause-card-turn-fp').first().click();
    const body = p.getByTestId('fprun-body').last(); await body.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 120000 });
    await W.winOf(p, 'fprun').catch(() => {}); await p.waitForTimeout(1500);
    const fw = p.locator('.core-win', { has: p.locator('[data-testid=fprun-body]') }).last();
    const root = body.getByTestId('fprun').first();
    const pick = async (v) => { await fw.locator('.core-win-tools [data-cmd="opt.fprun.xmode"]').first().click().catch(() => {}); await p.waitForTimeout(300);
      await p.locator(`[data-list="opt.fprun.xmode"] [data-cmd="opt.fprun.xmode.${v}"]`).first().click().catch(() => {}); await p.waitForTimeout(1500); };
    const canvas = body.locator('[data-testid=fprun-chart] canvas').first();
    const run = async (mode) => {
      await pick(mode);
      await root.evaluate(() => {}); await p.keyboard.press('Home').catch(() => {}); await p.waitForTimeout(800);
      const bb = await canvas.boundingBox(); const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
      await p.mouse.move(cx, cy); await p.keyboard.down('Control');
      for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -100); await p.waitForTimeout(120); }
      await p.keyboard.up('Control'); await p.waitForTimeout(4000); // (the view's values · then those ahead)
      const tv0 = await root.getAttribute('data-tv'), xm = await root.getAttribute('data-xmode');
      const a0 = asks, t0 = Date.now(), from = cx - 150;
      await p.mouse.move(from, cy); await p.keyboard.down('Shift'); await p.mouse.down();
      for (let k = 1; k <= 30; k++) { await p.mouse.move(from + k * 10, cy + (k > 1 ? 0.5 : 0)); await p.waitForTimeout(16); }
      await p.mouse.up(); await p.keyboard.up('Shift');
      const took = Date.now() - t0; await p.waitForTimeout(1500);
      const tv1 = await root.getAttribute('data-tv');
      return { mode, xm, tv0, tv1, asks: asks - a0, took, from, left: bb.x };
    };
    const t = await run('time');
    check(`① 실제 시각 · 4 배쯤 확대 (${t.xm} · 시간 창 ${t.tv0})`, t.xm === 'time' && !!t.tv0, t);
    check(`② Shift + 끌기 300 px — 서버에 물은 수 ${t.asks} (≤ 1)`, t.asks <= 1, t);
    if (t.tv0 && t.tv1) {
      const [a0, b0, cw] = t.tv0.split('|').map(Number), [a1, b1] = t.tv1.split('|').map(Number);
      const T = a0 + ((t.from - t.left) / cw) * (b0 - a0), pxAfter = t.left + ((T - a1) / (b1 - a1)) * cw, want = t.from + 300;
      check(`③ 누른 점의 시각이 손끝에 머묾 — ${pxAfter.toFixed(1)} px ↔ 손끝 ${want.toFixed(1)} px (± 2)`, Math.abs(pxAfter - want) <= 2, { T, a1, b1, pxAfter, want });
    } else check('③ 누른 점의 시각', false, t);
    const j = await run('join');
    check(`④ 걸린 때 — 실제 시각 ${t.took} ms (물음 ${t.asks}) · 이어 붙이기 ${j.took} ms (물음 ${j.asks})`, j.xm === 'join', { t, j });
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  if (errors.length) console.log('errors:', errors);
  console.log(`${res.filter((r) => r.ok).length} / ${res.length} ok`);
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
