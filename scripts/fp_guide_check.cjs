// U-183 B (검토 S7-94a · W-3 · W-4 · W-5): from the cause camera card to the FP continuous chart — [롤 n개 ▸ FP 연속 차트]
// picks the rolls it was opposite on and opens the chart with that camera's rows only · the other three's median dashed ·
// that axis flipped, faint · the head '다른 셋과의 관계 −0.xx → +0.xx' + '보이기만 — 자료와 판정은 그대로' · page errors 0.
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
    await p.getByTestId('fprun-guide-head').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(2500);
    const keys = await body.locator('[data-testid=fprun-chart]').evaluateAll((es) => [...new Set(es.map((e) => e.getAttribute('data-key')).filter((k) => /^FP\d[xy]$/.test(k ?? '')))]);
    check(`① the button: ${rolls.length} rolls → the chart shows ${keys.join(' · ')}`, rolls.length > 0 && keys.length === 2 && keys.every((k) => k.startsWith(CAM)), { rolls, keys });
    // (검토 S7-164 §6 ②: the button's rolls are the pick — all of them, not the last one alone)
    const picked = (await p.locator('text=/^롤 \\d+ · bar \\d+/').last().innerText().catch(() => '')).trim(); // (the explorer's foot — rolls picked: '롤 n · bar N')
    check(`①b the explorer: "${picked}" (the button's ${rolls.length})`, picked.startsWith(`롤 ${rolls.length} ·`), { picked, rolls });
    const rel = await p.getByTestId('fprun-guide-rel').evaluateAll((es) => es.map((e) => ({ ax: e.getAttribute('data-axis'), r: Number(e.getAttribute('data-r')), text: (e.textContent ?? '').trim() })));
    const only = (await p.getByTestId('fprun-guide-only').first().innerText().catch(() => '')).trim();
    const rx = rel.find((x) => x.ax === 'x');
    check(`② the head: ${rel.map((x) => x.text).join(' · ')} · "${only}"`, !!rx && rx.r < -0.5 && /→/.test(rx.text) && /보이기만/.test(only), { rel, only });
    const pts = await body.locator('[data-testid=fprun-chart]').evaluateAll((es) => Object.fromEntries(es.map((e) => [e.getAttribute('data-key'), e.getAttribute('data-guide-pts')])));
    const [mx, fx] = (pts[`${CAM}x`] ?? '0,0').split(',').map(Number), [my, fy] = (pts[`${CAM}y`] ?? '0,0').split(',').map(Number);
    check(`③ drawn: ${CAM} X median ${mx} · turned ${fx} / ${CAM} Y median ${my} · turned ${fy} (a 180° turn: both axes)`, mx > 0 && fx > 0 && my > 0 && fy > 0, { pts });
    if (OUT) { await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await shot(body, { path: `${OUT}/U183B_fp_guides_d1920.png` }); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
