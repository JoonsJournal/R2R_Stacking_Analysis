// S7-191a 판 13 (switch '현장 카드를 판 대로' › 카메라 흔들림): the shake card on the scene copy's SCX17 (`?shell=v07&cardsheet=shake` —
// FP3 X loud in R2 of three, the fixture) — off: the card as before (axes 2 · rank line) · on, dark and light: the head σ 12.6 µm ·
// × 8.2 · film scenes 6 (FP3 the filled one) · panels 3 + the comparison · bars per roll 3 (one loud) · cells 4 × 3 (one hot) ·
// '11/03 롤에서' (not '부터' — R3 is quiet again) · the 3 : 2 export · page errors 0.
// Usage: node scripts/shake_card_check.cjs <base>
const { chromium } = require('playwright');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  { const p = await (await b.newContext({ viewport: { width: 1500, height: 1000 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&cardsheet=shake&theme=dark`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const c = p.getByTestId('cause-card-shake').first();
    const plate = await c.getAttribute('data-plate'), axes = await c.getByTestId('cause-card-shake-axis').count(), rank = await c.getByTestId('cause-card-shake-rank').count();
    check(`off: the card as before — plate ${plate} · axes ${axes} · rank ${rank}`, plate === null && axes === 2 && rank === 1, { plate, axes, rank });
    await p.context().close(); }
  for (const th of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, colorScheme: th, acceptDownloads: true }), p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.shake', '1'); } catch { /* */ } });
    await p.goto(`${BASE}/?shell=v07&cardsheet=shake&theme=${th}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const c = p.getByTestId('cause-card-shake').first();
    const plate = await c.getAttribute('data-plate'), sig = (await c.getByTestId('shake-plate-sigma').innerText()).trim(), times = (await c.getByTestId('shake-plate-times').innerText()).trim();
    const scenes = await c.getByTestId('shake-plate-scene').count(), me = await c.locator('[data-testid=shake-plate-scene][data-me="1"]').count();
    const panels = await Promise.all(['shake-plate-p1', 'shake-plate-p2', 'shake-plate-p3', 'shake-plate-cmp'].map((t) => c.getByTestId(t).count()));
    const bars = await c.getByTestId('shake-plate-bar').count(), loudBars = await c.locator('[data-testid=shake-plate-bar][data-loud="1"]').count();
    const cells = await c.getByTestId('shake-plate-cell').count(), hot = await c.locator('[data-testid=shake-plate-cell][data-hot="1"]').count();
    const only = (await c.getByTestId('shake-plate-only').innerText()).replace(/\s+/g, ' ');
    let ex = '', ratioOk = false;
    if (th === 'dark') { const [d] = await Promise.all([p.waitForEvent('download'), c.getByTestId('shake-plate-png').click()]); const buf = require('fs').readFileSync(await d.path()); ex = `${buf.readUInt32BE(16)}×${buf.readUInt32BE(20)}`; ratioOk = Math.abs(buf.readUInt32BE(16) / buf.readUInt32BE(20) - 1.5) < 0.002; }
    check(`${th}: plate ${plate} · ${sig} · ${times} · scenes ${scenes} (filled ${me}) · panels ${panels.join('')} · bars ${bars} (loud ${loudBars}) · cells ${cells} (hot ${hot}) · '${only.slice(-14)}'${ex ? ` · 그림으로 ${ex}` : ''}`,
      plate === '1' && sig === 'σ 12.6 µm' && times === '× 8.2' && scenes === 6 && me === 1 && panels.every((n) => n === 1) && bars === 3 && loudBars === 1 && cells === 12 && hot === 1 && /11\/03 롤에서/.test(only) && (th !== 'dark' || ratioOk),
      { plate, sig, times, scenes, me, panels, bars, loudBars, cells, hot, only, ex });
    await ctx.close();
  }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
