// S7-193a A · 판 4 (switch '현장 카드를 판 대로' › 자리 잡기 — off at first): the settling card on the scene X1 (`?shell=v07&cardsheet=settle`
// — synthetic · 설비 고정 — 가동 뒤 자리 잡기, six rolls) — off: the card as before (band · three numbers · ① · ② · ③) · on (the switch '1'),
// dark and light: the head (|A| µm · 'n 번째 bar') · eight film plates with the settled one named · the three panels (the overlay's lines ·
// the heat rows · after a stop — here 'none', the stops come every bar) · the 3 : 2 export · page errors 0.
// Usage: node scripts/settle_plate_check.cjs <base>
const { chromium } = require('playwright');
const { plateOff } = require('./lib/plateOff.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  { const p = await (await b.newContext({ viewport: { width: 1500, height: 1000 }, colorScheme: 'dark' })).newPage(); await plateOff(p);
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&cardsheet=settle&theme=dark`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const c = p.getByTestId('settle-card').first();
    const plate = await c.getAttribute('data-plate'), band = await c.getByTestId('settle-card-band').count(), film = await c.getByTestId('settle-film-plate').count(), heat = await c.getByTestId('settle-heat-row').count();
    check(`off: the card as before — plate ${plate} · band ${band} · film ${film} · heat rows ${heat}`, plate === null && band === 1 && film === 8 && heat === 6, { plate, band, film, heat });
    await p.context().close(); }
  for (const th of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, colorScheme: th, acceptDownloads: true }), p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.settle', '1'); } catch { /* */ } });
    await p.goto(`${BASE}/?shell=v07&cardsheet=settle&theme=${th}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const c = p.getByTestId('settle-card').first();
    const plate = await c.getAttribute('data-plate'), a = (await c.getByTestId('settle-card-a').innerText()).trim(), n = (await c.getByTestId('settle-card-n').innerText()).trim();
    const film = await c.getByTestId('settle-film-plate').count(), named = (await c.getByTestId('settle-plate-film').innerText()).includes('자리 잡음');
    const panels = await Promise.all(['settle-plate-over', 'settle-plate-heat', 'settle-plate-stop'].map((t) => c.getByTestId(t).count()));
    const lines = await c.getByTestId('settle-overlay-line').count(), heat = await c.getByTestId('settle-heat-row').count(), none = await c.getByTestId('settle-plate-stops-none').count();
    let ratio = 0;
    if (th === 'dark') { const [d] = await Promise.all([p.waitForEvent('download'), c.getByTestId('settle-card-png').click()]); const buf = require('fs').readFileSync(await d.path()); ratio = buf.readUInt32BE(16) / buf.readUInt32BE(20); }
    check(`${th}: plate ${plate} · ${a} · ${n} · film ${film} (settled named ${named}) · panels ${panels.join('')} · lines ${lines} · heat ${heat} · after-stop none ${none}${ratio ? ` · 그림으로 ${ratio.toFixed(3)}` : ''}`,
      plate === '1' && /µm/.test(a) && /4/.test(n) && film === 8 && named && panels.every((k) => k === 1) && lines === 6 && heat === 6 && none === 1 && (th !== 'dark' || Math.abs(ratio - 1.5) < 0.002), { plate, a, n, film, named, panels, lines, heat, none, ratio });
    await ctx.close();
  }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
