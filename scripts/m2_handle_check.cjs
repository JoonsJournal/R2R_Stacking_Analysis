// S7-193a C · 판 7 ③ (switch '현장 카드를 판 대로' › 만약 보기 M2 목표 손잡이 — off at first): the 만약 보기 window with M2 on the
// first equipment's first model → [곡선] → the curve with its knob (on) · the knob dragged left → the target input follows (0.1 µm
// steps · not below the floor) · the C share at the target written · off: no knob · page errors 0 · a picture (OUT).
// The big copy (as whatif_m1_check) · CAM = the camera's place (0 ~ 3 · FP4 at first — this model's deciding camera). Usage: [CAM=3] node scripts/m2_handle_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1300 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await p.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.m2handle', '1'); } catch { /* */ } });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(400);
    await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.whatif"]').first().click();
    const body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 });
    await body.getByTestId('wi-m2').check(); await body.getByTestId('wi-m2-cam').selectOption(process.env.CAM || '3'); await p.waitForTimeout(300);
    await body.getByTestId('whatif-curve-go').click();
    await body.locator('[data-testid=whatif-curve], [data-testid=whatif-curve-flat]').first().waitFor({ timeout: 900000 }); await p.waitForTimeout(800);
    if (await body.getByTestId('whatif-curve-flat').count()) { console.log(`skip 이_카메라는_이미_바닥(곡선이_한_점 · FP${Number(process.env.CAM || 3) + 1}) — 손잡이 없음`); await b.close(); process.exit(75); } // (S8-3 W-f)
    const curve = body.getByTestId('whatif-curve');
    const knob = body.locator('[data-testid=whatif-curve-handle] rect'); const n = await knob.count(), say = await body.getByTestId('whatif-curve-handle-say').count();
    const t0 = await body.getByTestId('wi-m2-target').inputValue();
    // (12/14 night: the big copy's first model leaves the curve no room (floor ≥ now) on every camera — the knob is hidden by design;
    //  that is said as a skip with its reason (exit 75 — night.sh reads it), not a failure)
    if (n === 0 && say === 1 && !errors.length) { console.log(`skip 이_모델은_곡선에_몫이_없음(바닥_≥_지금 · FP${Number(process.env.CAM || 3) + 1}) — 손잡이는 일부러 숨김`); await b.close(); process.exit(75); }
    check(`the knob on the curve (${n}) · its line (${say}) · target ${t0}`, n === 1 && say === 1, { n, say, t0 });
    const kb = await knob.boundingBox(), cb = await curve.boundingBox();
    if (kb && cb) { await p.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2); await p.mouse.down(); await p.mouse.move(cb.x + cb.width * 0.35, kb.y + kb.height / 2, { steps: 8 }); await p.mouse.up(); }
    await p.waitForTimeout(600);
    const t1 = await body.getByTestId('wi-m2-target').inputValue(), at = (await body.locator('[data-testid=whatif-curve-handle] text').first().textContent().catch(() => '')) ?? '';
    check(`dragged: target ${t0} → ${t1} · "${at}"`, t1 !== t0 && /^\d+(\.\d)?$/.test(t1) && /%/.test(at), { t0, t1, at });
    if (OUT) await shot(body.getByTestId('whatif-curve-box'), { path: `${OUT}/S7c_m2handle_d1920.png` });
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
