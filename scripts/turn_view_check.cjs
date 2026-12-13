// U-202 (검토 S7-163f §2-2): '돌려 보기' in the FP continuous chart — eight rows (four cameras' X · Y) shown → FP3 · 90° →
// FP3's two rows change (turned · marked · the head says it) and the other six stay → FP1 on too → four change → off → the
// first values again. The scene copy's SCX16 (a camera turned 180°): the turn card's [FP ▸] opens it with FP3 · 180° and all
// eight rows. Values compared by the rows' data- attributes (value-min · value-max).
// Usage: [EQ=SCX16] node scripts/turn_view_check.cjs <base> [out]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || 'SCX16';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 500)}`); };
const rows = (p) => p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart]').evaluateAll((es) => Object.fromEntries(es.filter((e) => !e.getAttribute('data-lane'))
  .map((e) => [e.getAttribute('data-key'), { t: Number(e.getAttribute('data-turned') || 0), lo: e.getAttribute('data-value-min'), hi: e.getAttribute('data-value-max') }])));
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
    await p.getByTestId('turn-deg-90').first().click(); await settle(p);
    const t90 = await rows(p), others = KEYS.filter((k) => !k.startsWith('FP3'));
    check(`② FP3 90°: FP3 x · y changed (${off.FP3x?.lo}…${off.FP3x?.hi} → ${t90.FP3x?.lo}…${t90.FP3x?.hi}) · marked · six the same`,
      t90.FP3x?.t === 90 && t90.FP3y?.t === 90 && !same(off, t90, ['FP3x']) && same(off, t90, others) && (await p.getByTestId('fprun-turned-mark').count()) >= 2, { off, t90 });
    if (OUT) { await p.getByTestId('fprun-body').last().locator('[data-testid=fprun-chart][data-key=FP3x]').first().scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(800); // (FP3's rows in the picture)
      await shot(p, { path: `${OUT}/U202_fp_FP3_90_d1920.png` }); }
    // ③ FP1 on too: four rows turned
    await p.getByTestId('turn-cam-FP1').first().click(); await settle(p);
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
    const mir = { head: await p.getByTestId('turn-head').count(), dis: await p.getByTestId('turn-deg-90').first().isDisabled(), why: (await p.getByTestId('turn-why').first().innerText().catch(() => '')).trim() };
    await flipTo('off');
    const after = await p.getByTestId('turn-deg-90').first().isDisabled();
    check(`⑤ 뒤집어 보기 X 켬(${had}) → 돌려 보기 꺼짐(머리 ${mir.head}) · 각도 단추 꺼짐 '${mir.why}' · 끔 → 단추 다시(${!after})`, had === 1 && mir.head === 0 && mir.dis && /뒤집어 보기/.test(mir.why) && !after, mir);
    // ④ off again: the first values
    await p.getByTestId('turn-deg-0').first().click(); await settle(p);
    const back = await rows(p);
    check(`④ off again: the eight rows as at first`, same(off, back, KEYS) && KEYS.every((k) => !back[k].t), { off, back });
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await b.close();
  if (errors.length) console.log('errors:', errors);
  console.log(`${res.filter((r) => r.ok).length} / ${res.length} ok`);
  process.exit(res.length === 6 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
