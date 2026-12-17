// U-202 (검토 S7-163f §2-2): '돌려 보기' in the FP continuous chart — eight rows (four cameras' X · Y) shown → FP3 · 90° →
// FP3's two rows change (turned · marked · the head says it) and the other six stay → FP1 on too → four change → off → the
// first values again. The scene copy's SCX16 (a camera turned 180°): the turn card's [FP ▸] opens it with FP3 · 180° and all
// eight rows. Values compared by the rows' data- attributes (value-min · value-max).
// 검토 S8-8 R-2: ⑥ the turn about the origin on the measured values (a value · the datum line · the rule's line).
// U-212 (검토 S8-19a): the buttons are each camera's own (turn-deg-FP3-90 · turn-all-0) · ⑦ a mixed value (FP1 180° · FP2 270° ·
// FP3 90°) = each camera turned alone · FP4 as measured · the marks (data-degs · no data-deg).
// Usage: [EQ=SCX16] node scripts/turn_view_check.cjs <base> [out]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || 'SCX16';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 500)}`); };
const rows = (p) => p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart]').evaluateAll((es) => Object.fromEntries(es.filter((e) => !e.getAttribute('data-lane'))
  .map((e) => [e.getAttribute('data-key'), { t: Number(e.getAttribute('data-turned') || 0), lo: e.getAttribute('data-value-min'), hi: e.getAttribute('data-value-max'),
    fv: e.getAttribute('data-first-v') || '', dt: e.getAttribute('data-datum-first') || '' }])));
// (검토 S8-8 R-2: a row's first value 'k|v' and its datum line — the turn about the origin: 90° X ← −Y · Y ← X …)
const fvOf = (r) => { const [k, v] = (r?.fv || '|').split('|'); return { k, v: Number(v) }; };
const near = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-3;
const same = (a, b, keys) => keys.every((k) => a[k] && b[k] && a[k].lo === b[k].lo && a[k].hi === b[k].hi);
const settle = (p) => p.waitForTimeout(1800);
(async () => {
  const { shot } = OUT ? require('./shot_guard.cjs') : { shot: null };
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    await p.getByTestId('cause-card-turn-fp').first().click();
    const body = p.getByTestId('fprun-body').last(); await body.waitFor({ timeout: 120000 });
    await body.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 120000 }); await settle(p);
    const KEYS = ['FP1x', 'FP1y', 'FP2x', 'FP2y', 'FP3x', 'FP3y', 'FP4x', 'FP4y'];
    // ⓪ from the card: FP3 · its angle · all eight rows
    const r0 = await rows(p), head0 = await p.getByTestId('turn-head').first().getAttribute('data-deg').catch(() => null);
    check(`⓪ card [FP ▸]: eight rows ${Object.keys(r0).filter((k) => KEYS.includes(k)).length} · head ${head0}° · turned ${KEYS.filter((k) => r0[k]?.t).join(',')}`,
      KEYS.every((k) => r0[k]) && !!head0 && KEYS.filter((k) => r0[k].t).join(',') === 'FP3x,FP3y', r0);
    if (OUT) await shot(p, { path: `${OUT}/U202_fp_card_FP3_d1920.png` });
    // ① off → the measured eight
    await p.getByTestId('turn-off').first().click(); await settle(p);
    const off = await rows(p);
    check(`① off: no row turned · no head`, KEYS.every((k) => off[k] && !off[k].t) && !(await p.getByTestId('turn-head').count()), off);
    if (OUT) await shot(p, { path: `${OUT}/U202_fp_off_d1920.png` });
    // ② FP3 · 90°: FP3's two rows change · the other six as off
    await p.getByTestId('turn-deg-FP3-90').first().click(); await settle(p);
    const t90 = await rows(p), others = KEYS.filter((k) => !k.startsWith('FP3'));
    check(`② FP3 90°: FP3 x · y changed (${off.FP3x?.lo}…${off.FP3x?.hi} → ${t90.FP3x?.lo}…${t90.FP3x?.hi}) · marked · six the same`,
      t90.FP3x?.t === 90 && t90.FP3y?.t === 90 && !same(off, t90, ['FP3x']) && same(off, t90, others) && (await p.getByTestId('fprun-turned-mark').count()) >= 2, { off, t90 });
    if (OUT) { await p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart][data-key=FP3x]').first().scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(800); // (FP3's rows in the picture)
      await shot(p, { path: `${OUT}/U202_fp_FP3_90_d1920.png` }); }
    // ③ FP1 on too: four rows turned
    await p.getByTestId('turn-deg-FP1-90').first().click(); await settle(p);
    const t2 = await rows(p);
    check(`③ FP1 · FP3 90°: turned ${KEYS.filter((k) => t2[k]?.t).join(',')} · FP2 · FP4 the same · head ${await p.getByTestId('turn-head').first().getAttribute('data-cams')}`,
      KEYS.filter((k) => t2[k]?.t).join(',') === 'FP1x,FP1y,FP3x,FP3y' && same(off, t2, ['FP2x', 'FP2y', 'FP4x', 'FP4y']), { t2 });
    if (OUT) await shot(p, { path: `${OUT}/U202_fp_FP1_FP3_90_d1920.png` });
    // ⑤ (검토 S7-169 §1) the mirror '뒤집어 보기' and the turn never on together: the mirror on (quick menu) → the turn off · its angles off with the reason
    const flipTo = async (v) => { // (the window's ribbon tab — its options)
      await p.click('.core-ribbon-tabs [data-tab="win.fprun"]').catch(() => {}); await p.waitForTimeout(300);
      const it = p.locator(`.core-ribbon [data-cmd="opt.fprun.flip.${v}"]`); const n = await it.count(); if (n) await it.first().click();
      await settle(p); return n;
    };
    const had = await flipTo('x');
    const mir = { head: await p.getByTestId('turn-head').count(), dis: await p.getByTestId('turn-deg-FP3-90').first().isDisabled(), why: (await p.getByTestId('turn-why').first().innerText().catch(() => '')).trim() };
    await flipTo('off');
    const after = await p.getByTestId('turn-deg-FP3-90').first().isDisabled();
    check(`⑤ 뒤집어 보기 X 켬(${had}) → 돌려 보기 꺼짐(머리 ${mir.head}) · 각도 단추 꺼짐 '${mir.why}' · 끔 → 단추 다시(${!after})`, had === 1 && mir.head === 0 && mir.dis && /뒤집어 보기/.test(mir.why) && !after, mir);
    // ④ off again: the first values
    await p.getByTestId('turn-all-0').first().click(); await settle(p);
    const back = await rows(p);
    check(`④ off again: the eight rows as at first`, same(off, back, KEYS) && KEYS.every((k) => !back[k].t), { off, back });
    // ⑥ (검토 S8-8 R-2 · field 12/15) 값 종류 = 측정값 · FP3 alone: 90° X ← −Y · Y ← X · 180° X ← −X · Y ← −Y · 270° X ← Y · Y ← −X
    //   — the value itself (not about its datum) · the datum line moved with it · the rule's line in the head
    const fw = p.locator('.core-win', { has: p.locator('[data-testid=fprun-body]') }).last();
    await fw.locator('.core-win-tools [data-cmd="opt.fprun.value"]').first().click().catch(() => {}); await p.waitForTimeout(300);
    const rawN = await p.locator('[data-list="opt.fprun.value"] [data-cmd="opt.fprun.value.raw"]').count();
    if (rawN) { await p.locator('[data-list="opt.fprun.value"] [data-cmd="opt.fprun.value.raw"]').first().click(); await fw.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 120000 }); await settle(p); }
    await p.getByTestId('turn-all-0').first().click().catch(() => {}); await settle(p); // (all off — FP3 alone below)
    const m0 = await rows(p);
    const fp3 = async (name) => { if (!OUT) return; const el = p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart][data-key=FP3x]').first(); await el.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(600);
      const a = await el.boundingBox(), y2 = await p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart][data-key=FP3y]').first().boundingBox();
      if (a && y2) await shot(p, { path: `${OUT}/${name}.png`, clip: { x: a.x, y: a.y, width: a.width, height: y2.y + y2.height - a.y } }); }; // (S8-9 §3: FP3's two rows — the Datum dashes with them)
    await fp3('S8g_R2_turn_FP3_raw_0');
    const want = { 90: [(o) => -o.y, (o) => o.x, (o) => -o.dy, (o) => o.dx], 180: [(o) => -o.x, (o) => -o.y, (o) => -o.dx, (o) => -o.dy], 270: [(o) => o.y, (o) => -o.x, (o) => o.dy, (o) => -o.dx] };
        const o = { x: fvOf(m0.FP3x).v, y: fvOf(m0.FP3y).v, dx: Number(m0.FP3x?.dt), dy: Number(m0.FP3y?.dt) };
    const got = {};
    for (const deg of [90, 180, 270]) {
      await p.getByTestId(`turn-deg-FP3-${deg}`).first().click(); await settle(p);
      const r = await rows(p), [fx, fy, fdx, fdy] = want[deg];
      if (deg === 90) { await p.getByTestId('turn-head').first().scrollIntoViewIfNeeded().catch(() => {}); await fp3('S8g_R2_turn_FP3_raw_90');
        if (OUT) { await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(1200); const h = p.getByTestId('turn-head').first(); await h.scrollIntoViewIfNeeded().catch(() => {}); // (S8-10 §2-6: the rule's line at 1366 — not cut)
          const cut = await h.evaluate((e) => { const r = e.getBoundingClientRect(), rr = e.querySelector('[data-testid=turn-rule]')?.getBoundingClientRect(); return !rr || rr.right > r.right + 1 || rr.right > window.innerWidth; });
          console.log(`(1366: the rule's line ${cut ? 'CUT' : 'whole'})`); await shot(h, { path: `${OUT}/S8g_R2_turn_head_1366.png` }); await p.setViewportSize({ width: 1920, height: 1065 }); await p.waitForTimeout(1200); } }
      const rule = (await p.getByTestId('turn-rule').first().innerText().catch(() => '')).trim();
      got[deg] = { x: fvOf(r.FP3x).v, y: fvOf(r.FP3y).v, dx: Number(r.FP3x?.dt), dy: Number(r.FP3y?.dt), rule, ok: near(fvOf(r.FP3x).v, fx(o)) && near(fvOf(r.FP3y).v, fy(o)) && near(Number(r.FP3x?.dt), fdx(o)) && near(Number(r.FP3y?.dt), fdy(o)) && rule.startsWith(`${deg}°`) };
    }
    await p.getByTestId('turn-all-0').first().click(); await settle(p);
    check(`⑥ 측정값(${rawN}) FP3 (x, y) = (${o.x}, ${o.y}) · Datum (${o.dx}, ${o.dy}) → 90° (${got[90]?.x}, ${got[90]?.y}) · 180° (${got[180]?.x}, ${got[180]?.y}) · 270° (${got[270]?.x}, ${got[270]?.y}) · Datum 선 함께 · 머리 '${got[90]?.rule}'`,
      rawN > 0 && Number.isFinite(o.x) && [90, 180, 270].every((dg) => got[dg]?.ok), { o, got });
    // ⑦ U-212 (검토 S8-19a §3): each camera its own angle — FP1 180° · FP2 270° · FP3 90° at once = each camera turned alone ·
    //   FP4 as measured · the bar's and the head's data-degs 'FP1:180,FP2:270,FP3:90' (no data-deg: several angles)
    const MIX = [['FP1', 180], ['FP2', 270], ['FP3', 90]], base = await rows(p), alone = {};
    for (const [c, g] of MIX) { await p.getByTestId(`turn-deg-${c}-${g}`).first().click(); await settle(p); alone[c] = await rows(p); await p.getByTestId(`turn-deg-${c}-0`).first().click(); await settle(p); }
    for (const [c, g] of MIX) await p.getByTestId(`turn-deg-${c}-${g}`).first().click();
    await settle(p);
    const mix = await rows(p), bar = p.getByTestId('turn-bar').first(), head = p.getByTestId('turn-head').first();
    const mk = { bar: await bar.getAttribute('data-degs'), barDeg: await bar.getAttribute('data-deg'), head: await head.getAttribute('data-degs').catch(() => null),
      text: (await head.innerText().catch(() => '')).replace(/\s+/g, ' '), rules: await p.locator('[data-testid=turn-head] [data-testid^=turn-rule-]').count() };
    const each = MIX.map(([c, g]) => ({ c, g, t: [mix[`${c}x`]?.t, mix[`${c}y`]?.t], same: same(alone[c], mix, [`${c}x`, `${c}y`]) && fvOf(alone[c][`${c}y`]).v === fvOf(mix[`${c}y`]).v }));
    if (OUT) { await head.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(600); await shot(p, { path: `${OUT}/U212_fp_mixed_d1920.png` });
      await shot(bar, { path: `${OUT}/U212_turn_bar_d1920.png` });
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(1200); await bar.scrollIntoViewIfNeeded().catch(() => {});
      const wide = await bar.evaluate((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > window.innerWidth + 1);
      console.log(`(1366: the turn row ${wide ? 'SCROLLS' : 'wraps — no scroll'})`); await shot(bar, { path: `${OUT}/U212_turn_bar_1366.png` });
      await p.setViewportSize({ width: 1920, height: 1065 }); await p.waitForTimeout(1200); }
    await p.getByTestId('turn-all-0').first().click(); await settle(p);
    check(`⑦ 섞은 각도 FP1 180° · FP2 270° · FP3 90° = 카메라마다 혼자 돌린 값 · FP4 그대로 · data-degs ${mk.bar} · 머리 '${mk.text.slice(0, 60)}' · 규칙 ${mk.rules} 줄`,
      each.every((e) => e.t[0] === e.g && e.t[1] === e.g && e.same) && same(base, mix, ['FP4x', 'FP4y']) && !mix.FP4x?.t
        && mk.bar === 'FP1:180,FP2:270,FP3:90' && mk.head === mk.bar && mk.barDeg === null && mk.rules === 3, { each, mk });
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  if (errors.length) console.log('errors:', errors);
  console.log(`${res.filter((r) => r.ok).length} / ${res.length} ok`);
  process.exit(res.length === 8 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
