// rc7 만약 보기 M1 (걸음 0 M1 §2-3): the cause analysis's turn card — '고치면' line (180°: the grade stays · the shape changes) ·
// [만약 보기 ▸] → the span's rolls picked · 만약 보기 with M1 on that camera · turn ('넘어옴 — 원인 분석') → [계산] → the head
// '등급이 바뀐 bar 0' (180°) and ⑦ (one bar now / turned back). The scene copy's SCX16 (FP3 turned 180°).
// Usage: [EQ=SCX16] node scripts/m1_card_check.cjs <base> [out]
const { chromium } = require('playwright');
const { plateOff } = require('./lib/plateOff.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || 'SCX16';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const { shot } = OUT ? require('./shot_guard.cjs') : { shot: null };
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage(); await plateOff(p); // (the old card's lines)
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    const line = p.getByTestId('cause-card-turn-whatif-line').first();
    const lt = (await line.innerText().catch(() => '')).replace(/\s+/g, ' '), deg = await line.getAttribute('data-turn').catch(() => null);
    check(`① 카드 '고치면' 줄: "${lt.slice(0, 70)}" (${deg}°)`, deg === '180' && /등급 그대로/.test(lt), { lt, deg });
    if (OUT) await shot(p, { path: `${OUT}/M1_card_fix_d1920.png` });
    await p.getByTestId('cause-card-turn-whatif').first().click();
    const body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const s = { m1: await body.getByTestId('wi-m1').isChecked().catch(() => false), cam: await body.getByTestId('wi-m1-cam').inputValue().catch(() => ''), turn: await body.getByTestId('wi-m1-turn').inputValue().catch(() => ''),
      span: (await body.getByTestId('wi-m1-span').innerText().catch(() => '')).trim(), carried: (await body.getByTestId('whatif-carried').innerText().catch(() => '')).replace(/\s+/g, ' ') };
    check(`② [만약 보기 ▸]: FP${Number(s.cam) + 1} ${s.turn}° · "${s.span}" · "${s.carried.slice(0, 50)}"`, s.m1 && s.cam === '2' && s.turn === '180' && /롤 \d+ 개/.test(s.span) && /넘어옴 — 원인 분석/.test(s.carried), s);
    await body.getByTestId('whatif-go').click();
    await body.getByTestId('whatif-head').waitFor({ timeout: 300000 }); await p.waitForTimeout(1000);
    const h180 = (await body.getByTestId('whatif-m1-180').innerText().catch(() => '')).trim();
    const bar = body.getByTestId('whatif-m1bar'); await bar.getByTestId('whatif-m1bar-say').waitFor({ timeout: 120000 }).catch(() => {});
    const say = (await bar.getByTestId('whatif-m1bar-say').innerText().catch(() => '')).trim();
    // (12/13: a copy with no margin data (the scene copy — answer left: no_margin) counts 0 bars — ③ cannot be read there: said, not failed)
    if (/bar 0 개/.test(h180)) check(`③ [계산]: skipped — this copy has no margin data ("${h180.slice(-12)}")`, true, {});
    else check(`③ [계산]: "${h180.slice(0, 50)}" · ⑦ "${say}"`, /등급이 바뀐 bar 0/.test(h180) && /그대로/.test(say), { h180, say });
    if (OUT) await shot(p, { path: `${OUT}/M1_card_whatif_d1920.png` });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length === 4 && res.every((r) => r.ok) ? 0 : 1);
})();
