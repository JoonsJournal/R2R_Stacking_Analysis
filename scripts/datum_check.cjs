// 5단계 차례 6 걸음 4 ~ 6 (S5_차례6_걸음0_Datum추세.md · review S5-12 §5): Datum 추세 in a 2판 window (the work's build —
// `?unfinished=1`: not done yet). One Datum 추세 on 롤 분석 › 층 흐름 · the model only → the period's first roll, its head
// says so, rc8's own selects · [▶ 재생] · tools · hint not drawn · the trend asked once (no roll trend asked here) · the
// scatter's across from the tool row (Q1) · a bar, then Shift+click another → the move map (Q2: asked once, said in the
// head; its × closes it) · 발자국 재생 plays and stops (Q3) · "FP 연속 차트에서 보기" (Q4): no FP run chart in the group →
// one opened, at 1~20층; pressed again → the same one takes it (none more).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/datum_check.cjs <base url>
const { chromium } = require('playwright');
const { zoomCheck } = require('./lib/zoomCheck.cjs');

const BASE = process.argv[2], OUT = process.argv[3]; // (OUT: the U-185 pictures)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, ...(OUT ? { colorScheme: "dark" } : {}) }) /* (pictures dark — 검토 S7-119) */).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = { dt: 0, dm: 0, rt: 0, fp: [] };
    p.on('request', (r) => {
      const u = r.url();
      if (/\/datum-trend\?/.test(u)) asked.dt++;
      if (/\/datum-map\?/.test(u)) asked.dm++;
      if (/\/roll-trend\?/.test(u)) asked.rt++;
      if (/\/fp-run\?/.test(u)) asked.fp.push(new URL(u).searchParams.get('layers') ?? '');
    });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const flow = (await p.locator('.core-ribbon-panel .core-group', { has: p.locator('.core-group-name', { hasText: '층 흐름' }) }).locator('[data-cmd]')
      .evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), (e.textContent ?? '').trim()]))).filter(([, w]) => /Datum/.test(w)).map(([c]) => c);
    check(`one Datum 추세 on 롤 분석 › 층 흐름 (${flow.join(' · ')})`, flow.length === 1 && flow[0] === 'open.rolldatum', flow);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await row(3, 0).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    await p.click('.core-ribbon [data-cmd="open.rolldatum"]');
    const body = p.getByTestId('datum-body'), win = p.locator('.core-win', { has: body });
    const head = async () => ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    await body.getByTestId('datum-rows').waitFor({ timeout: 120000 }); await p.waitForTimeout(2000);
    const g = await body.evaluate((e) => ({ rolls: e.dataset.rolls, rows: e.querySelectorAll('[data-testid^=datum-chart-], [data-testid^=datum-q-]').length,
      own: e.querySelectorAll('[data-testid=datum-hint], [data-testid=datum-play], select, [data-testid=datum-balloon]').length }));
    check(`the model only — the period's first roll (${g.rolls}) · ${g.rows} rows · rc8's own selects · [▶ 재생] · hint not drawn (${g.own}) · its head "${await head()}" · the trend asked ${asked.dt} · the roll trend ${asked.rt}`,
      g.rolls && !g.rolls.includes(',') && g.rows >= 10 && g.own === 0 && /^첫 롤 — 롤을 고르면 그 롤들/.test(await head()) && asked.dt === 1 && asked.rt === 0, { g, asked });
    { // Q1: the scatter's across from the tool row (one button · its values under it)
      const n0 = await body.getByTestId('datum-rho').textContent();
      await win.locator('.core-win-tools [data-cmd="opt.rolldatum.sx"]').first().click(); await p.waitForTimeout(300);
      await p.locator('[data-cmd="opt.rolldatum.sx.rotation"]:visible').first().click(); await p.waitForTimeout(800);
      const n1 = await body.getByTestId('datum-rho').textContent();
      check(`Q1: the scatter's across from the tool row → 회전 R (${await body.getAttribute('data-sx')}) · its rank correlation said again ("${n0}" → "${n1}") · asked again: ${asked.dt - 1}`,
        (await body.getAttribute('data-sx')) === 'rotation' && n0 !== n1 && asked.dt === 1, { n0, n1 });
    }
    { const z = await zoomCheck(p, body.getByTestId('datum-scatter-box'), OUT && `${OUT}/U185b_datum`); check(`U-185 산점도: ${z.r0} → ${z.r1} · "${z.note}" · Home → ${z.r2}`, z.ok, z); }
    // Q2: a bar, then Shift+click another → the move map (asked once · said in the head · its × closes it)
    const pts = body.getByTestId('datum-pt');
    await pts.nth(3).click(); await p.waitForTimeout(1200);
    const cur = await body.getByTestId('datum-footprint').getAttribute('data-cur');
    await pts.nth(9).dispatchEvent('click', { shiftKey: true, bubbles: true }); await p.waitForTimeout(400);
    await body.getByTestId('datum-map').getByText('모양').waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(500);
    const h2 = await head(), pair = await body.getAttribute('data-pair'), map = ((await body.getByTestId('datum-map').textContent().catch(() => '')) ?? '').replace(/FP\d [\d.]+/g, '').slice(0, 60);
    check(`Q2: a bar (footprint at ${cur}), then Shift+click another → the pair ${pair} · the map "${map}" asked ${asked.dm} · the head "${h2}"`,
      cur === '3' && pair === '3-9' && /모양/.test(map) && asked.dm === 1 && /이동 지도: Bar\S+ → Bar\S+/.test(h2), { cur, pair, map, h2, dm: asked.dm });
    await win.locator('[data-cmd="win.lineClear"]').first().click(); await p.waitForTimeout(500);
    check(`Q2: the head's × closes the map (pair "${await body.getAttribute('data-pair')}" · map ${await body.getByTestId('datum-map').count()} · head "${await head()}")`,
      (await body.getAttribute('data-pair')) === '' && (await body.getByTestId('datum-map').count()) === 0 && !/이동 지도/.test(await head()), null);
    { // Q3: 발자국 재생 — pressed: it plays (the footprint steps on) · pressed again: it stops
      const tool = win.locator('.core-win-tools [data-cmd="datum.play"]');
      await tool.click(); await p.waitForTimeout(1200);
      const a = await body.getAttribute('data-play'); await p.waitForTimeout(800); const z = await body.getAttribute('data-play');
      await tool.click(); await p.waitForTimeout(500);
      const stop = await body.getAttribute('data-play');
      check(`Q3: 발자국 재생 plays (${a} → ${z}) · pressed again: it stops ("${stop}")`, a !== '' && z !== '' && Number(z) > Number(a) && stop === '', { a, z, stop });
    }
    { // Q4: "FP 연속 차트에서 보기" — no FP run chart in the group → one opened, at 1~20층; again → the same one takes it
      await pts.nth(5).click(); await p.waitForTimeout(800);
      const f0 = await p.getByTestId('fprun-body').count();
      await win.locator('.core-win-tools [data-cmd="datum.toFp"]').click();
      await p.getByTestId('fprun-body').first().waitFor({ timeout: 30000 }).catch(() => {}); await p.waitForTimeout(8000);
      const f1 = await p.getByTestId('fprun-body').count();
      check(`Q4: no FP run chart (${f0}) → one opened (${f1}) · asked at 1~20층 (${[...new Set(asked.fp)].join(' · ')})`, f0 === 0 && f1 === 1 && asked.fp.includes('1-20'), asked.fp);
      await p.locator('.core-win', { has: body }).click({ position: { x: 40, y: 12 } }).catch(() => {}); await p.waitForTimeout(300);
      // (the FP run chart acknowledges the bar it took — Datum opens one only when none does: one chart = it took it)
      const fz = () => p.getByTestId('fprun-body').evaluate((e) => [...e.querySelectorAll('[data-zoom]')].map((x) => x.getAttribute('data-zoom')).filter(Boolean).join(','));
      const z1 = await fz();
      await pts.nth(12).click(); await p.waitForTimeout(800);
      await win.locator('.core-win-tools [data-cmd="datum.toFp"]').click(); await p.waitForTimeout(5000);
      const z2 = await fz();
      check(`Q4: pressed again with one there — none more (${await p.getByTestId('fprun-body').count()}) · that chart at the other bar (its zoom ${z1} → ${z2})`,
        (await p.getByTestId('fprun-body').count()) === 1 && z1 && z2 && z1 !== z2, { z1, z2 });
    }
    { // 걸음 7 ~ 9: the frame's tooltip (an SVG <title> adopted — no balloon) · the frame's quick menu · a double click → the detail pane
      const pt = await body.evaluate((e) => { for (const c of e.querySelectorAll('[data-testid=datum-chart-translation_md] [data-testid=datum-pt]')) { const r = c.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (document.elementFromPoint(x, y) === c) return { x, y, uid: c.getAttribute('data-uid') }; } return null; });
      let tipT = '', menuN = 0, dp = '';
      if (pt) {
        await p.mouse.move(pt.x, pt.y); await p.waitForTimeout(900);
        tipT = ((await p.locator('.core-tip').first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
        await p.mouse.click(pt.x, pt.y, { button: 'right' }); await p.waitForTimeout(400);
        menuN = await p.locator('[data-testid=quick-menu]').count();
        await p.keyboard.press('Escape'); await p.waitForTimeout(200);
        await p.mouse.dblclick(pt.x, pt.y); await p.waitForTimeout(1500);
        dp = ((await p.locator('[data-testid=detail]').textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
      }
      const lab = pt ? pt.uid.split('|')[3] : '';
      check(`steps 7 ~ 9: the frame's tooltip ("${tipT.slice(0, 40)}") · the quick menu (${menuN}) · a double click → the detail pane on ${lab} (${dp.includes(lab)}) · the page stays`,
        !!pt && /µm/.test(tipT) && menuN === 1 && dp.includes(lab) && !/\/bar\//.test(p.url()), { pt, tipT: tipT.slice(0, 80), menuN, dp: dp.slice(0, 100) });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
