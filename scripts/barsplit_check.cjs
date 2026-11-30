// 6단계 3D ⑦ (S6_3D_홀짝_설계 · review S6-7 §4): a bar whose odd · even layers are split apart → (가) the note "홀짝 층이 G µm 갈라져 그려짐 — 이 설비 × 모델의 보통 m µm" (m = the app's barnorm median,
// no judgement word) · the factor fitted to the deviation without the split (the badge says so) · '갈라짐 빼고 보기' closes the
// drawing and opens it again · a bar without the split (Bar1): none of it. (The data set has no bar where (가) holds with the real
// D′ — the maximum deviation without the split — so the split bar is Bar2's answer changed in the test only: its corners split
// ±150 µm odd · even over a small wiggle, the engine's G 300 µm · 95 % low end 250 — no data file made.)
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barsplit_check.cjs <base url>
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
const UID = 'EQ001|CM03|20261109T113153|Bar2|S1'; // (filled from the tree at run time if it differs)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(m.text().slice(0, 160)); });
    let splitUid = null;
    await p.route(/\/api\/bar\?/, async (route) => {
      const u = new URL(route.request().url()).searchParams.get('uid');
      if (!splitUid || u !== splitUid) return route.continue();
      const r = await route.fetch(); const j = await r.json(); const L = j.layers, odd = L.odd ?? L.layer_idx.map((n) => n % 2 === 1);
      for (const c of ['l1', 'l2', 'l3', 'l4']) { L.d[`${c}_x`] = odd.map((o, i) => (o ? 150 : -150) + 3 * Math.sin(i / 7)); L.d[`${c}_y`] = odd.map((_, i) => 3 * Math.cos(i / 9)); }
      j.features = { ...(j.features ?? {}), parity_offset_error_um: 300, parity_offset_error_um_ci95_lo: 250, parity_offset_error_um_ci95_hi: 350 };
      return route.fulfill({ response: r, json: j });
    });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(800);
    // Bar1 first (no split), then the split bar's roll
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
    const body = p.getByTestId('bar3d-body').first(); await p.waitForFunction(() => Number(document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-layers') ?? 0) > 0, null, { timeout: 60000 }); await p.waitForTimeout(800);
    const plain = { draws: await body.getAttribute('data-split-draws'), note: await body.getByTestId('split-note').count() };
    check(`a bar without the split (${(await body.getAttribute('data-uid'))?.split('|')[3]} · G ${await body.getAttribute('data-split-g')} · D′ ${await body.getAttribute('data-split-dprime')} µm) → no note`, plain.draws === '0' && plain.note === 0, plain);
    if ((await row(4, 0).getAttribute('aria-expanded')) !== 'true') { await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(1500); } // (넘기기 opened the roll's row already)
    const bar2 = p.locator('[role=treeitem][aria-level="5"]').nth(1); splitUid = (await bar2.getAttribute('data-key')).split('/bar:')[1];
    await bar2.click(); await p.waitForTimeout(400);
    await p.waitForFunction((u) => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-uid') === u, splitUid, { timeout: 60000 });
    await p.waitForFunction(() => document.querySelector('[data-testid=bar3d-body]')?.getAttribute('data-split-draws') != null, null, { timeout: 60000 }); await p.waitForTimeout(1500);
    const g = await body.getAttribute('data-split-g'), dp = await body.getAttribute('data-split-dprime');
    const note = (await body.getByTestId('split-note').textContent().catch(() => '')) ?? '';
    const ds = await body.getAttribute('data-ds');
    const norm = await p.evaluate(async ([u, d]) => (await fetch(`/api/bars/u/${encodeURIComponent(u)}/norm?dataset=${d}`)).json(), [splitUid, ds]);
    const m = norm.indices.find((x) => x.key === 'parity_offset_error_um')?.median;
    check(`the split bar (${splitUid?.split('|')[3]} — its answer split in the test · G ${g} µm · D′ ${dp} µm) → the note "${note.slice(0, 46)}…" · the usual = the app's barnorm median (${m?.toFixed(1)})`,
      (await body.getAttribute('data-split-draws')) === '1' && Number(dp) < 0.1 * Number(g) /* (the split closed: the ±150 µm gone, the wiggle left) */ && note.includes(`${g} µm 갈라져 그려짐`) && m != null && note.includes(`보통 ${m.toFixed(1)} µm`) && !/큼|이상|나쁨|불량/.test(note), { g, dp, note, m });
    const badge = (await body.getByTestId('scale-badge').textContent()) ?? '';
    check(`the factor fitted to the deviation without the split — the badge says so ("${badge}")`, /갈라짐 뺀 편차로/.test(badge), badge);
    if (process.env.SHOT) { if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(800); } await p.mouse.move(5, 5); await shot(p, { path: process.env.SHOT }); }
    await body.getByTestId('split-close').click(); await p.waitForTimeout(800);
    const on = { closed: await body.getAttribute('data-split-closed'), badge: (await body.getByTestId('scale-badge').textContent()) ?? '' };
    await body.getByTestId('split-close').click(); await p.waitForTimeout(800);
    const off = await body.getAttribute('data-split-closed');
    check(`'갈라짐 빼고 보기' → the drawing closed (${on.closed} · "${on.badge.split(' · ').pop()}") → pressed again: open (${off ?? 'none'})`, on.closed === '1' && /갈라짐 뺌/.test(on.badge) && off == null, { on, off });
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
