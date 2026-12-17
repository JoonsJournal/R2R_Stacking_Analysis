// 걸음 0 S7 변하는 모양 §A-2 (switch radiusCard): the card on the tension scene X7 (`?shell=v07&cardsheet=radius` — field data rarely has
// it: big copy 1 in 80) — dark and light: one card · ① six plates · ② a line pair per found roll (6) · ③ a path per found roll (6) ·
// the numbers X +3.0 · Y −1.1 µm · '반대 5 / 6' · U-185 on ② · page errors 0 · pictures (shot_guard). Usage: node scripts/radius_card_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { plateOff } = require('./lib/plateOff.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  for (const th of ['dark', 'light']) {
    const p = await (await b.newContext({ viewport: { width: 1500, height: 1000 }, colorScheme: th })).newPage(); await plateOff(p); // (① ~ ④: the old form)
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await p.goto(`${BASE}/?shell=v07&cardsheet=radius&theme=${th}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      const c = p.getByTestId('radius-card'), n = await c.count();
      const v = n ? { dx: (await c.getByTestId('radius-card-dx').innerText()).trim(), dy: (await c.getByTestId('radius-card-dy').innerText()).trim(), tip: await c.getByTestId('radius-card-dx').getAttribute('title'), // (검토 S8-14 ①: the head = the flow's outer end → core end · the thirds in the tooltip)
        way: (await c.getByTestId('radius-card-way').innerText()).replace(/\s+/g, ' ').trim(),
        plates: await c.getByTestId('radius-film-plate').count(), sc: await c.getByTestId('radius-sc-roll').count(), path: await c.getByTestId('radius-path-roll').count() } : null;
      check(`${th}: card ${n} · ${JSON.stringify(v)}`, n === 1 && v.dx === '+3.3 µm' && v.dy === '−1.2 µm' && v.tip === '가운데 1/3 끼리의 차 +3.0 µm' && /반대 5 \/ 6/.test(v.way) && v.plates === 6 && v.sc === 6 && v.path === 6, v);
      if (OUT && n) await shot(c, { path: `${OUT}/S7_radius_card_${th}.png` });
      if (th === 'dark' && n) { // (U-191: the card's [그림으로] · [PDF 로] — a PNG about twice the card · one A4 page with its JPEG)
        const dl = async (id) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), c.getByTestId(id).click()]); return { name: d.suggestedFilename(), buf: require('fs').readFileSync(await d.path()) }; };
        const png = await dl('radius-card-png'), pdf = await dl('radius-card-pdf'), pt = pdf.buf.toString('latin1');
        check(`그림으로 '${png.name}' ${png.buf.readUInt32BE(16)}×${png.buf.readUInt32BE(20)} · PDF 로 '${pdf.name}' ${Math.round(pdf.buf.length / 1024)} KB`, png.buf.slice(1, 4).toString() === 'PNG' && png.name === '변하는모양_SYN-X7.png' && pdf.name === '변하는모양_SYN-X7.pdf' && pt.startsWith('%PDF') && /\/DCTDecode/.test(pt), { png: png.name, pdf: pdf.name });
      }
      if (th === 'dark' && n) { // (U-185 on ②: the zoom key + wheel narrows the layers across · Home both back)
        const ob = c.getByTestId('radius-sc-box'), r0 = await ob.getAttribute('data-range'), bb = await ob.boundingBox();
        await p.mouse.move(bb.x + bb.width * 0.6, bb.y + 60); const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
        await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(400);
        const r1 = await ob.getAttribute('data-range'); await p.keyboard.press('Home'); await p.waitForTimeout(400); const r2 = await ob.getAttribute('data-range');
        check(`② U-185: zoom key + wheel ${r0} → ${r1} · Home → ${r2}`, r1 !== r0 && r2 === r0, { r0, r1, r2 });
      }
    } catch (e) { errors.push(`the script stopped (${th}): ${String(e).split('\n')[0]}`); }
    await p.close();
  }
  // S7-191a ③ · 판 3 (switch '현장 카드를 판 대로' › 변하는 모양, off at first): the same sheet with it on — the head · six film plates ·
  // the three panels · the comparison 'none' · the motion's slider moves the shape · the 3 : 2 export · page errors 0.
  { const ctx = await b.newContext({ viewport: { width: 1366, height: 1000 }, colorScheme: 'dark', acceptDownloads: true }), p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&cardsheet=radius&theme=dark`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    const c = p.getByTestId('radius-card').first();
    const plate = await c.getAttribute('data-plate'), film = await c.getByTestId('radius-film-plate').count(), panels = await Promise.all(['radius-plate-sc', 'radius-plate-path', 'radius-plate-motion-panel', 'radius-plate-cmp'].map((t) => c.getByTestId(t).count()));
    const x0 = await c.getByTestId('radius-plate-motion-x').getAttribute('x2'); await c.locator('input[type=range]').fill('0'); await p.waitForTimeout(200);
    const x1 = await c.getByTestId('radius-plate-motion-x').getAttribute('x2'), none = (await c.getByTestId('radius-plate-cmp-none').count()) + (await c.locator('[data-testid=cmp-radius][data-none="1"]').count()); // (rc9 견줌 줄: the fixture's group has no others)
    const [d] = await Promise.all([p.waitForEvent('download'), c.getByTestId('radius-card-png').click()]); const buf = require('fs').readFileSync(await d.path()), ratio = buf.readUInt32BE(16) / buf.readUInt32BE(20);
    check(`판 3: plate ${plate} · film ${film} · panels ${panels.join('')} · 견줌 없음 ${none} · X bar ${x0} → ${x1} · 그림으로 ${ratio.toFixed(3)}`, plate === '1' && film === 6 && panels.every((n) => n === 1) && none === 1 && x0 !== x1 && Math.abs(ratio - 1.5) < 0.002, { plate, film, panels, none, x0, x1, ratio });
    await ctx.close(); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 5 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
