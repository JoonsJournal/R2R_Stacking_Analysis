// 걸음 0 S7 사행 §B-2 · §D-1 (switch swayCard): the card on the meander scene X5 (`?shell=v07&cardsheet=sway` — the scene's answer as
// the fixture) — dark and light: one card · the numbers ±5.9 µm (pp ÷ 2 · the rolls' median) · '약 38 층' · '늘 같음' · 6 / 6 ·
// ① six plates · ② a line per found roll (6) + the period's dots · ③ a folded wave per found roll (6) + the band · value rows 6 ·
// U-185 on ② (the zoom key + wheel narrows the layers · Home back) · page errors 0 · pictures (shot_guard).
// rc9 (걸음 0 사행 셈 §3): the fixture made again by scripts/sway_fixture.py (the new _sway) · 물결 ± 80 ~ 120 % of the true ±6.
// Usage: node scripts/sway_card_check.cjs <base> [outDir]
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
      await p.goto(`${BASE}/?shell=v07&cardsheet=sway&theme=${th}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      const c = p.getByTestId('sway-card'), n = await c.count();
      const t = async (id) => (await c.getByTestId(id).innerText()).replace(/\s+/g, ' ').trim();
      const v = n ? { amp: await t('sway-card-amp'), per: await t('sway-card-period'), t12: await t('sway-card-t12'), n: await t('sway-card-n'),
        plates: await c.getByTestId('sway-film-plate').count(), lines: await c.getByTestId('sway-flow-line').count(), dots: await c.getByTestId('sway-dot').count(),
        fold: await c.getByTestId('sway-fold-roll').count(), band: await c.getByTestId('sway-fold-band').count(), rows: await c.getByTestId('sway-value-row').count() } : null;
      check(`${th}: card ${n} · ${JSON.stringify(v)}`, n === 1 && v.amp === '±5.9 µm' && v.per === '약 38 층' && v.t12 === '늘 같음' && v.n === '6 / 6' && v.plates === 6 && v.lines === 6 && v.dots > 6 && v.fold === 6 && v.band === 1 && v.rows === 6, v);
      if (n) { const a = Number(v.amp.replace(/[^\d.]/g, '')); check(`${th}: 물결 ±${a} — 참 ±6 µm 의 ${Math.round(a / 6 * 100)} %(80 ~ 120 % · 걸음 0 사행 셈 §3)`, a >= 4.8 && a <= 7.2, v.amp); }
      if (OUT && n) await shot(c, { path: `${OUT}/S7_sway_card_${th}.png` });
      if (th === 'dark' && n) { // (U-191: the card's [그림으로] · [PDF 로] — a PNG about twice the card · one A4 page with its JPEG)
        const dl = async (id) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), c.getByTestId(id).click()]); return { name: d.suggestedFilename(), buf: require('fs').readFileSync(await d.path()) }; };
        const png = await dl('sway-card-png'), pdf = await dl('sway-card-pdf'), pt = pdf.buf.toString('latin1');
        check(`그림으로 '${png.name}' ${png.buf.readUInt32BE(16)}×${png.buf.readUInt32BE(20)} · PDF 로 '${pdf.name}' ${Math.round(pdf.buf.length / 1024)} KB`, png.buf.slice(1, 4).toString() === 'PNG' && png.name === '사행_SYN-X5.png' && pdf.name === '사행_SYN-X5.pdf' && pt.startsWith('%PDF') && /\/DCTDecode/.test(pt), { png: png.name, pdf: pdf.name });
      }
      if (th === 'dark' && n) { // (U-185: the zoom key + wheel narrows the layers across · Home both back)
        const ob = c.getByTestId('sway-flow-box'), r0 = await ob.getAttribute('data-range'), bb = await ob.boundingBox();
        await p.mouse.move(bb.x + bb.width * 0.6, bb.y + 60); const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
        await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(400);
        const r1 = await ob.getAttribute('data-range'); await p.keyboard.press('Home'); await p.waitForTimeout(400); const r2 = await ob.getAttribute('data-range');
        check(`② U-185: zoom key + wheel ${r0} → ${r1} · Home → ${r2}`, r1 !== r0 && r2 === r0, { r0, r1, r2 });
      }
    } catch (e) { errors.push(`the script stopped (${th}): ${String(e).split('\n')[0]}`); }
    await p.close();
  }
  // S7-190b ② · 판 2 (switch '현장 카드를 판 대로', off at first): the same sheet with it on — the plate's header · six film plates ·
  // the three panels · the comparison 'none' · the motion's slider moves the bar · page errors 0.
  { const p = await (await b.newContext({ viewport: { width: 1366, height: 1000 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&cardsheet=sway&theme=dark`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    const c = p.getByTestId('sway-card').first();
    const plate = await c.getAttribute('data-plate'), film = await c.getByTestId('sway-film-plate').count(), panels = await Promise.all(['sway-plate-path', 'sway-plate-fold', 'sway-plate-motion-panel', 'sway-plate-cmp'].map((t) => c.getByTestId(t).count()));
    const y0 = await c.getByTestId('sway-plate-motion-bar').getAttribute('y2'); await c.locator('input[type=range]').fill('18'); await p.waitForTimeout(200);
    const y1 = await c.getByTestId('sway-plate-motion-bar').getAttribute('y2'), none = (await c.getByTestId('sway-plate-cmp-none').count()) + (await c.locator('[data-testid=cmp-sway][data-none="1"]').count()) /* (rc9 견줌 줄: the fixture's group has no others — the compare row says so) */, bracket = await c.getByTestId('sway-flow-bracket').count(), dotsRow = await c.getByTestId('sway-dots').count(); // (S7-191 ② -2: one bracket · no dots row)
    check(`판 2: plate ${plate} · film ${film} · panels ${panels.join('')} · 견줌 없음 ${none} · bar ${y0} → ${y1} · 괄호 ${bracket} · 점 줄 ${dotsRow}`, plate === '1' && film === 6 && panels.every((n) => n === 1) && none === 1 && y0 !== y1 && bracket === 1 && dotsRow === 0, { plate, film, panels, none, y0, y1, bracket, dotsRow });
    await p.context().close(); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 7 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
