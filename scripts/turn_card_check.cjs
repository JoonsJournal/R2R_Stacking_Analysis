// S7-191a 판 12 (switch '현장 카드를 판 대로' › 카메라 회전): the turn card on the scene copy's SCX16 (`?shell=v07&cardsheet=turn` —
// FP3 at 180° in three rolls, the fixture) — off: the card as before (glyph · map line · band) · on, dark and light: the plate's
// head (180°) · film scenes 3 · panels 3 + the comparison · cells 4 × 3 with FP3 turned · the arrows 4 · the 3 : 2 export · page errors 0.
// Usage: node scripts/turn_card_check.cjs <base>
const { chromium } = require('playwright');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  { const p = await (await b.newContext({ viewport: { width: 1500, height: 1000 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&cardsheet=turn&theme=dark`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const c = p.getByTestId('cause-card-turn').first();
    const plate = await c.getAttribute('data-plate'), map = await c.getByTestId('cause-card-turn-map').count(), cells = await c.getByTestId('cause-card-turn-cell').count();
    check(`off: the card as before — plate ${plate} · map ${map} · band cells ${cells}`, plate === null && map === 1 && cells === 3, { plate, map, cells });
    await p.context().close(); }
  for (const th of ['dark', 'light']) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, colorScheme: th, acceptDownloads: true }), p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.turn', '1'); } catch { /* */ } });
    await p.goto(`${BASE}/?shell=v07&cardsheet=turn&theme=${th}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const c = p.getByTestId('cause-card-turn').first();
    const plate = await c.getAttribute('data-plate'), deg = (await c.getByTestId('turn-plate-deg').innerText()).trim(), scenes = await c.getByTestId('turn-plate-scene').count();
    const panels = await Promise.all(['turn-plate-p1', 'turn-plate-p2', 'turn-plate-p3', 'turn-plate-cmp'].map((t) => c.getByTestId(t).count()));
    const hot = await c.locator('[data-testid=turn-plate-cell][data-cam=FP3][data-state=r180]').count(), cells = await c.getByTestId('turn-plate-cell').count(), corners = await c.getByTestId('turn-plate-corner').count();
    const bad = await c.locator('[data-testid=turn-plate-corner][data-bad="1"]').getAttribute('data-cam');
    let ex = '', ratioOk = false;
    if (th === 'dark') { const [d] = await Promise.all([p.waitForEvent('download'), c.getByTestId('turn-plate-png').click()]); const f = await d.path(); const buf = require('fs').readFileSync(f); ex = `${buf.readUInt32BE(16)}×${buf.readUInt32BE(20)}`; ratioOk = Math.abs(buf.readUInt32BE(16) / buf.readUInt32BE(20) - 1.5) < 0.002; }
    check(`${th}: plate ${plate} · ${deg} · scenes ${scenes} · panels ${panels.join('')} · cells ${cells} (FP3 180° ${hot}) · corners ${corners} (${bad})${ex ? ` · 그림으로 ${ex}` : ''}`,
      plate === '1' && deg === '180°' && scenes === 3 && panels.every((n) => n === 1) && cells === 12 && hot === 3 && corners === 4 && bad === 'FP3' && (th !== 'dark' || ratioOk), { plate, deg, scenes, panels, cells, hot, corners, bad, ex });
    await ctx.close();
  }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
