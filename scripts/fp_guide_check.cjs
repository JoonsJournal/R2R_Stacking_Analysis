// U-183 B → U-202 (검토 S7-163f §1-2): from the cause camera card's turn card to the FP continuous chart — [롤 n개 ▸ FP 연속 차트]
// picks the rolls it was opposite on (all of them — pickMany) and opens the chart with the four cameras' X · Y rows (eight, to
// compare) and the group's '돌려 보기' on that camera · angle: its two rows drawn turned in place (marked) · the other six as
// measured · the head '돌려 보기 — FP3 180° · 보이기만(판정 · 등급 그대로)' · page errors 0. (The one-camera faint line is withdrawn.)
// The scene copy (scripts/gen_scene_files.py — scene X16 = FP3 turned 180°, U-196: the turn card's button · both axes turned): EQ=SCX16 CAM=FP3.
// Usage: [EQ=SCX16 CAM=FP3] node scripts/fp_guide_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'SCX16', CAM = process.env.CAM || 'FP3';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(1500);
    const go = p.getByTestId('cause-card-turn-fp').first(); // (U-196 · rc7 ②: the turn card's button — the scene copy's SCX16 is turned 180°)
    const rolls = ((await go.getAttribute('data-rolls').catch(() => '')) ?? '').split(',').filter(Boolean);
    await go.click();
    const body = p.getByTestId('fprun-body').last(); await body.waitFor({ timeout: 120000 });
    await p.getByTestId('turn-head').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
    const keys = await body.locator('[data-testid=fprun-chart]').evaluateAll((es) => [...new Set(es.map((e) => e.getAttribute('data-key')).filter((k) => /^FP\d[xy]$/.test(k ?? '')))]);
    check(`① the button: ${rolls.length} rolls → the chart shows ${keys.join(' · ')}`, rolls.length > 0 && keys.length === 8, { rolls, keys });
    // (검토 S7-164 §6 ②: the button's rolls are the pick — all of them, not the last one alone)
    const picked = (await p.locator('text=/^롤 \\d+ · bar \\d+/').last().innerText().catch(() => '')).trim(); // (the explorer's foot — rolls picked: '롤 n · bar N')
    check(`①b the explorer: "${picked}" (the button's ${rolls.length})`, picked.startsWith(`롤 ${rolls.length} ·`), { picked, rolls });
    const head = (await p.getByTestId('turn-head').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
    check(`② the head: "${head}"`, head.includes(`돌려 보기 — ${CAM} `) && /°/.test(head) && /보이기만/.test(head), { head });
    const tr = await body.locator('[data-testid=fprun-chart]').evaluateAll((es) => Object.fromEntries(es.filter((e) => !e.getAttribute('data-lane')).map((e) => [e.getAttribute('data-key'), Number(e.getAttribute('data-turned') || 0)])));
    const on = Object.keys(tr).filter((k) => tr[k] > 0).sort();
    check(`③ turned in place: ${on.join(' · ')} (marked ${await body.getByTestId('fprun-turned-mark').count()}) · the other six as measured`, on.join(',') === `${CAM}x,${CAM}y` && (await body.getByTestId('fprun-turned-mark').count()) >= 2, { tr });
    if (OUT) { await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await shot(body, { path: `${OUT}/U202_fp_card_d1920.png` }); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
