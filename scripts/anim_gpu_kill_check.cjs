// 검토 S8-8 R-5 라: the GPU process killed on purpose (chrome://gpucrash) while the animation plays — in a SHOWN Chrome with the
// GPU on (headless draws in software and never loses the canvas: the night run skips this). ① the animation playing (GPU
// canvas: safe mode off) ② another tab opens chrome://gpucrash ③ the animation's canvas went to safe mode (a new CPU canvas ·
// the line) · it still draws · the play goes on · ⓘ counts the loss. Also writes the numbers before · after.
// The scene copy (EQ=SCX16). Usage: SHOWN=1 [EQ=SCX16] node scripts/anim_gpu_kill_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], EQ = process.env.EQ || 'SCX16';
if (process.env.SHOWN !== '1') { console.log('skip 창_띄운_Chrome_에서만(SHOWN=1)'); process.exit(75); } // (the night run: skipped with the reason)
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: false, channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
  require('./lib/onePagesOff.cjs').oldPagesFor(b);
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1&animdbg=gpu`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200); // (U-214: the GPU canvas asked for — CPU is the first value)
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 180000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(2000);
    await p.getByTestId('cause-card-turn-anim').first().click();
    const body = p.getByTestId('anim-body').last(); await body.waitFor({ timeout: 120000 });
    const cv = () => body.locator('[data-testid=anim-canvas]').first();
    await cv().waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
    const gl = await p.evaluate(() => { const c = document.createElement('canvas').getContext('webgl'); const e = c?.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'none'; });
    await body.getByTestId('anim-play').first().click(); await p.waitForTimeout(3000);
    const before = { safe: await cv().getAttribute('data-safe'), per: await body.getByTestId('anim-gfx').first().getAttribute('data-per-sec') };
    check(`① 재생 · GPU 캔버스(안전 모드 ${before.safe}) · 그린 수 ${before.per}/s · 그래픽 '${String(gl).replace(/\(.*?\)/g, '').slice(0, 40)}'`, before.safe === '0', before);
    // (chrome://gpucrash — the same as the DevTools protocol's Browser.crashGpuProcess, which this uses: an automated tab cannot open chrome:// pages)
    let how = 'cdp';
    try { const s = await b.newBrowserCDPSession(); await s.send('Browser.crashGpuProcess'); } catch (e) { how = `gpucrash (${String(e).slice(0, 60)})`; const k = await ctx.newPage(); await k.goto('chrome://gpucrash').catch(() => {}); await k.waitForTimeout(4000); await k.close().catch(() => {}); }
    console.log(`GPU killed by ${how}`);
    await p.bringToFront(); await p.waitForTimeout(3000);
    const a = { safe: await cv().getAttribute('data-safe'), line: (await body.getByTestId('anim-safe').first().innerText().catch(() => '')).trim(), lost: await body.getByTestId('anim-gfx').first().getAttribute('data-lost'), q0: Number(await body.getByTestId('anim-pos').first().getAttribute('data-pos')), d0: await p.evaluate(() => window.__animDraws ?? 0) };
    await p.waitForTimeout(3000);
    const q1 = Number(await body.getByTestId('anim-pos').first().getAttribute('data-pos')), d1 = await p.evaluate(() => window.__animDraws ?? 0);
    check(`② GPU 를 죽임 → 안전 모드 ${a.safe} · '${a.line}' · 잃은 수 ${a.lost}`, a.safe === '1' && /그래픽 가속이 끊겨/.test(a.line) && Number(a.lost) >= 1, a);
    check(`③ 그림이 남음 · 재생 이어짐 — 그린 수 ${d1 - a.d0} / 3 초 · 자리 ${a.q0} → ${q1}`, d1 - a.d0 > 30 && q1 > a.q0, { d0: a.d0, d1, q1 });
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  if (errors.length) console.log('errors:', errors);
  console.log(`${res.filter((r) => r.ok).length} / ${res.length} ok`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
