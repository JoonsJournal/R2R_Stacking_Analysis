// 걸음 0 S7 자리 잡기 §4 (switch settleCard): the settling card on 원인 분석 › '롤 위치' (and '다시 시작') — on an equipment × model
// where settling is found. The card's three numbers = the server's answer (the representative roll's |A| · n = ng_split.n · the two
// NG rates) · ① eight plates · ② a line per found roll · ③ a row per found roll · a ③ row pressed → that roll is '지금 묶음' and the
// explorer's pick stays (동기화 나) · page errors 0 · pictures (dark · 1920 and 1366 — shot_guard).
// Big copy: EQ=EQ017 MODEL=CM31. Usage: [EQ=… MODEL=…] node scripts/settle_card_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { plateOff } = require('./lib/plateOff.cjs');
const { zoomCheck } = require('./lib/zoomCheck.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ017', MODEL = process.env.MODEL || 'CM31';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  for (const [vw, vh] of [[1920, 1065], [1366, 768]]) {
    const p = await (await b.newContext({ viewport: { width: vw, height: vh }, colorScheme: 'dark' })).newPage(); await plateOff(p); // (the old form — S7-193a A: the plate behind its switch)
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(600);
      const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e2.getAttribute('aria-expanded')) === 'false') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
      await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first().click(); await p.waitForTimeout(800);
      const sel0 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).map((s) => s.split('\n')[0]).join(',');
      await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
      await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
      const body = p.getByTestId('cause-body').first();
      await body.locator('[data-testid=cause-found]').waitFor({ timeout: 120000 });
      await body.locator('[data-testid=cause-tab-position]').click(); await p.waitForTimeout(800);
      const card = body.getByTestId('settle-card');
      if (!(await card.count())) { check(`${vw}: the card on '롤 위치'`, false, {}); continue; }
      if (vw === 1920) {
        const ds = (await (await p.evaluate(async () => (await fetch('/api/datasets')).json())).find((d) => d.default) ?? {}).id ?? await body.getAttribute('data-ds'), eq = EQ;
        const rolls = await p.evaluate(async ([d, e, m]) => (await (await fetch(`/api/explorer?dataset=${d}`)).json()).equipments.find((x) => x.equip === e).products.find((x) => x.product === m).rolls.map((r) => r.roll), [ds, EQ, MODEL]); // (the model's rolls — as the window took them)
        const f = await p.evaluate(async ([e, r, d]) => { for (let i = 0; i < 60; i++) { const j = await (await fetch(`/api/equipments/${encodeURIComponent(e)}/cause?rolls=${encodeURIComponent(r.join(','))}&dataset=${d}`)).json(); if (j.families) return j.families.find((x) => x.key === 'settle'); await new Promise((ok) => setTimeout(ok, 1000)); } return null; }, [eq, rolls, ds]); // (a job's ticket first — asked again until the answer)
        const found = f.per_roll.map((A, i) => ({ i, A })).filter((x) => x.A && f.fit[x.i]);
        const s = [...found.map((x) => Math.abs(x.A))].sort((a, z) => a - z), mid = s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
        const rep = found.reduce((q, x) => (Math.abs(Math.abs(x.A) - mid) < Math.abs(Math.abs(q.A) - mid) ? x : q), found[0]);
        const pct = (r) => (r == null ? '–' : `${Math.round(r * 1000) / 10}`);
        const a = (await card.getByTestId('settle-card-a').innerText()).trim(), n = (await card.getByTestId('settle-card-n').innerText()).trim(), ng = (await card.getByTestId('settle-card-ng').innerText()).trim();
        check(`the three numbers = the answer: |A| ${a} · ${n} · NG ${ng}`, a === `${Math.abs(rep.A).toFixed(1)} µm` && n.startsWith(`${f.ng_split.n} `) && ng === `${pct(f.ng_split.first.rate)} % · ${pct(f.ng_split.rest.rate)} %`, { a, n, ng, rep: rep.A, split: f.ng_split });
        const plates = await card.getByTestId('settle-film-plate').count(), lines = await card.getByTestId('settle-overlay-line').count(), rowsN = await card.getByTestId('settle-heat-row').count();
        check(`① plates ${plates} (≤ 8) · ② lines ${lines} · ③ rows ${rowsN} = found rolls ${found.length}`, plates >= 1 && plates <= 8 && lines === found.length && rowsN === found.length, { plates, lines, rowsN, found: found.length });
        if (OUT) await shot(card, { path: `${OUT}/S7_settle_card_d1920.png` });
        // (U-191 카드 PNG: the card's [그림으로] and the ribbon's — a PNG about twice the card's size)
        const cb = await card.boundingBox(), png = async (go) => { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), go()]); const f = await dl.path(); const buf = require('fs').readFileSync(f);
          return { name: dl.suggestedFilename(), png: buf.slice(1, 4).toString() === 'PNG', w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), buf }; };
        const p1 = await png(() => card.getByTestId('settle-card-png').click());
        await p.click('.core-ribbon-tabs [data-tab="tab.cause"]').catch(() => {}); await p.waitForTimeout(200); // (원인 분석 › 보고 › 그림으로)
        const p2 = await png(() => p.locator('.core-ribbon [data-cmd="baro.export.img"]').first().click()).catch((e) => ({ name: String(e).slice(0, 60) }));
        if (OUT && p1.buf) require('fs').writeFileSync(`${OUT}/S7_settle_card_export.png`, p1.buf);
        // (U-191 카드 PDF: one page — %PDF · an A4 box · the card's JPEG in it)
        const [dlp] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), card.getByTestId('settle-card-pdf').click()]);
        const pdf = require('fs').readFileSync(await dlp.path()), pt = pdf.toString('latin1');
        if (OUT) require('fs').writeFileSync(`${OUT}/S7_settle_card_export.pdf`, pdf);
        check(`카드 PDF '${dlp.suggestedFilename()}' ${Math.round(pdf.length / 1024)} KB · ${pt.slice(0, 8)} · A4 ${/\/MediaBox \[0 0 (595 842|842 595)\]/.test(pt)} · JPEG ${/\/DCTDecode/.test(pt)}`,
          /^자리잡기_EQ017\.pdf$/.test(dlp.suggestedFilename()) && pt.startsWith('%PDF-1.4') && /\/MediaBox \[0 0 (595 842|842 595)\]/.test(pt) && /\/DCTDecode/.test(pt) && pdf.length > 20000, {});
        check(`카드 PNG: 카드 버튼 '${p1.name}' ${p1.w}×${p1.h} · 리본 그림으로 '${p2.name}' (카드 ${Math.round(cb.width)}×${Math.round(cb.height)})`,
          p1.png && p1.w <= 2 * cb.width + 4 && p1.w >= 2 * 500 && Math.abs(p1.h - 2 * cb.height) <= 4 /* (검토 S7-108 §3-2: cropped to the content's width) */ && /^자리잡기_EQ017/.test(p1.name) && p2.png && /^자리잡기_/.test(p2.name), { p1: { ...p1, buf: undefined }, p2: { ...p2, buf: undefined } });
        // (U-185: the zoom key + wheel zooms the bar order (out — every bar) · Home both back)
        const ob = card.getByTestId('settle-overlay-box'), r0 = await ob.getAttribute('data-range'), bb = await ob.boundingBox();
        await p.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.4); const MOD = process.platform === 'darwin' ? 'Meta' : 'Control'; await p.keyboard.down(MOD); await p.mouse.wheel(0, 300); await p.keyboard.up(MOD); await p.waitForTimeout(400);
        const r1 = await ob.getAttribute('data-range'); await p.keyboard.press('Home'); await p.waitForTimeout(400); const r2 = await ob.getAttribute('data-range');
        check(`② U-185: zoom key + wheel ${r0} → ${r1} · Home → ${r2}`, r0 === '1-20' && r1 !== r0 && r2 === r0, { r0, r1, r2 });
        { const z = await zoomCheck(p, body.getByTestId('cause-overlay-box'), OUT && `${OUT}/U185b_causepos`); check(`U-185 롤 위치로 겹친 선: ${z.r0} → ${z.r1} · "${z.note}" · Home → ${z.r2}`, z.ok, z); }
        { // (12/6: a ② line pressed → that roll is '지금' — the chart's pointer capture had kept the press from the line)
          const ln = card.getByTestId('settle-overlay-line').last(), lr = await ln.getAttribute('data-roll');
          const xy = await ln.evaluate((e) => { const L = e.getTotalLength(), q = e.getPointAtLength(L * 0.3), m = e.getScreenCTM(); return { x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f }; }); // (a point ON the stroke — the line has no fill)
          await p.mouse.click(xy.x, xy.y); await p.waitForTimeout(1500);
          const now2 = ((await p.locator('[data-area=status]').first().textContent().catch(() => '')) ?? '').match(/지금: [^·|]*/)?.[0]?.trim() ?? '';
          check(`동기화 나 (②): line ${lr} pressed → '${now2}'`, !!lr && now2.includes(lr.split('@')[0]), { lr, now2 }); }
        const row = card.getByTestId('settle-heat-row').first(), roll = await row.getAttribute('data-roll');
        await row.click(); await p.waitForTimeout(1500);
        const now = ((await p.locator('[data-area=status]').first().textContent().catch(() => '')) ?? '').match(/지금: [^·|]*/)?.[0]?.trim() ?? '';
        const sel1 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).map((s2) => s2.split('\n')[0]).join(',');
        if (OUT) await shot(p, { path: `${OUT}/S7_settle_pressed_d1920.png` }); // (검토 S7-106 §3: after a card's roll pressed — the explorer · the status line · the window)
        check(`동기화 나: ③ row ${roll} pressed → '${now}' · the explorer's pick the same`, !!roll && now.includes(roll.split('@')[0]) && sel0 === sel1, { roll, now, sel0, sel1 });
        await body.locator('[data-testid=cause-tab-restart]').click(); await p.waitForTimeout(600);
        check(`'다시 시작' has the card too`, (await body.getByTestId('settle-card').count()) === 1, {});
      } else if (OUT) { await card.scrollIntoViewIfNeeded(); await shot(p, { path: `${OUT}/S7_settle_card_d1366.png` }); } // (1366: the card is taller than the window — the screen as seen)
    } catch (e) { errors.push(`the script stopped (${vw}): ${String(e).split('\n').filter((l) => /waiting for|Error/.test(l)).slice(0, 2).join(' | ')}`); }
    await p.close();
  }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 9 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
