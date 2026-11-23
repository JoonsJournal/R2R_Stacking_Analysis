// Stage 4 차례 4 걸음 5 (ARCH_05 6.8 · review S4-36): the speed of the FP 연속 차트 window in the 2판 frame, on a built app
// (never the dev server). ① A choice: 20 clicks on window 1's first chart → the point chip of window 1 (one window) and of
// window 2 (two windows of the same group) — "drawn" (the chip changed) and "done" (the next frame after it); p50 · p95 ·
// max. ② The zoom while the wheel turns: 30 zoom-key wheel steps over the chart — the bus messages of this page counted
// by kind by a second page of the same origin (a model change is sent and kept — `grp`; a live value is only sent —
// `live`). Headless Chrome. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_speed_v07.cjs <base url> [out json]
const { chromium } = require('playwright');
const fs = require('fs');

const [BASE, OUT] = process.argv.slice(2);
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
const sum = (a) => ({ n: a.length, p50: pct(a, 0.5), p95: pct(a, 0.95), max: a.length ? Math.max(...a) : null });
const spy = () => {
  window.__down = []; window.__chip = [[], []]; window.__idle = [[], []];
  window.addEventListener('pointerup', () => window.__down.push(performance.now()), true);
  const last = ['', ''];
  setInterval(() => {
    const bodies = document.querySelectorAll('[data-testid=fprun-body]');
    bodies.forEach((b, i) => {
      if (i > 1) return;
      const c = b.closest('.core-win')?.querySelector('[data-note=point]'); const t = c ? c.textContent : ''; // (step 11: the frame's note)
      if (t && t !== last[i]) { last[i] = t; const at = performance.now(); window.__chip[i].push(at); requestAnimationFrame(() => setTimeout(() => window.__idle[i].push(performance.now()), 0)); }
    });
  }, 4);
};

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
  await ctx.addInitScript(spy);
  const p = await ctx.newPage();
  await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
  await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
  await p.click('.core-rbtn[data-cmd="open.fprun"]');
  await p.locator('[data-testid=fprun-body] [data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
  await p.waitForTimeout(2500);
  const lat = (downs, arr) => downs.map((d) => { const a = arr.find((x) => x >= d && x - d < 2000); return a != null ? Math.round(a - d) : null; }).filter((x) => x != null);
  const clicks = async (n) => {
    await p.evaluate(() => { window.__down = []; window.__chip = [[], []]; window.__idle = [[], []]; });
    const bb = await p.locator('[data-testid=fprun-body]').first().locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    for (let i = 0; i < n; i++) { await p.mouse.click(bb.x + bb.width * (0.12 + 0.04 * i), bb.y + bb.height * 0.5); await p.waitForTimeout(650); }
    return p.evaluate(() => ({ down: window.__down, chip: window.__chip, idle: window.__idle }));
  };
  const one = await clicks(20);
  const res = { one: { drawn: sum(lat(one.down, one.chip[0])), done: sum(lat(one.down, one.idle[0])) } };
  // a second window of the kind (the same group by default)
  await p.click('.core-rbtn[data-cmd="open.fprun"]');
  await p.locator('[data-testid=fprun-body]').nth(1).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
  await p.waitForTimeout(2500);
  const two = await clicks(20);
  res.two = { here: { done: sum(lat(two.down, two.idle[0])) }, other: { drawn: sum(lat(two.down, two.chip[1])), done: sum(lat(two.down, two.idle[1])) } };
  // ② the zoom while the wheel turns — the bus counted from a second page of the same origin
  const ear = await ctx.newPage();
  await ear.goto(`${BASE}/api/health`); // (a page of the same origin that is not the app)
  await ear.evaluate(() => { window.__bus = []; const ch = new BroadcastChannel('anda.baro.bus'); ch.onmessage = (e) => window.__bus.push({ at: performance.now(), k: `${e.data?.t ?? '?'}${e.data?.key ? `:${String(e.data.key).split('.').slice(0, 1)[0]}` : ''}` }); });
  const plot = await p.locator('[data-testid=fprun-body]').first().locator('[data-testid=fprun-chart] canvas').first().boundingBox();
  await p.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
  const zoomKey = await p.evaluate(() => (/Mac/.test(navigator.platform) ? 'Meta' : 'Control'));
  await p.keyboard.down(zoomKey);
  const t0 = Date.now();
  for (let i = 0; i < 30; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(30); }
  await p.keyboard.up(zoomKey);
  const wheelMs = Date.now() - t0;
  await p.waitForTimeout(1500);
  const bus = await ear.evaluate(() => window.__bus);
  const kinds = {}; for (const m of bus) kinds[m.k] = (kinds[m.k] ?? 0) + 1;
  res.wheel = { steps: 30, ms: wheelMs, messages: bus.length, kinds };
  const zoomed = await p.locator('[data-testid=fprun-body]').first().locator('[data-testid=fprun]').getAttribute('data-zoom');
  res.wheel.zoom = zoomed;
  console.log(JSON.stringify(res));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  await b.close();
})().catch((e) => { console.error(String(e).split('\n')[0]); process.exit(1); });
