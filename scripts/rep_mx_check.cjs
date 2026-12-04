// rc6 걸음 4 (걸음 0 §4-3): the roll matrix's row heads carry the same ★ ◆ ◇ as the explorer — one ★ (the representative roll) ·
// the row's tooltip says why (the kept rep answer's words) · the equipment's '대상' tab lists its marked rolls · a row pressed is
// '지금 묶음' · page errors 0. REP.on (rc6). Big copy: EQ=EQ077 MODEL=CM03.
// Usage: [EQ=EQ077 MODEL=CM03] node scripts/rep_mx_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ077', MODEL = process.env.MODEL || 'CM03';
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
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first().click(); await p.waitForTimeout(800);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click();
    const head = p.getByTestId('mx-head').first(); await head.waitFor({ timeout: 120000 }); await p.waitForTimeout(3000);
    const rep = (await head.getAttribute('data-rep')) ?? '';
    const stars = [...rep].filter((c) => c === '★').length, idx = [...rep].indexOf('★');
    check(`① the row marks "${rep}" — one ★`, stars === 1, { rep });
    const bb = await head.boundingBox(), ky = Math.min(bb.height / Math.max(1, [...rep].length), 26);
    await p.mouse.move(bb.x + 30, bb.y + (idx + 0.5) * ky); await p.waitForTimeout(600);
    const tip = (await p.locator('[role=tooltip], .core-tip').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    check(`② the ★ row's tooltip says why: "${tip.slice(0, 120)}"`, /★ 대표 롤/.test(tip), { tip });
    if (OUT) { await p.mouse.move(5, 5); await p.waitForTimeout(400); await shot(head, { path: `${OUT}/rc6_mx_head_marks.png` }); }
    // (③ ④ the equipment's '대상' tab: its marked rolls per model · a row pressed → that roll is '지금 묶음' (the explorer's lead mark))
    await W.closeAll(p);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click(); await p.waitForTimeout(2000);
    await p.locator('[role=tab][id=dtab-target]').first().click().catch(() => {}); await p.waitForTimeout(800);
    const rt = p.getByTestId('eq-target-rep').first(); await rt.waitFor({ timeout: 60000 });
    const marks = await rt.locator('tbody tr').evaluateAll((rs) => rs.map((r) => ({ sym: r.getAttribute('data-sym'), tip: r.getAttribute('title') ?? '', text: (r.textContent ?? '').trim() })));
    const star = marks.find((m) => m.sym === '★' && m.text.includes(MODEL));
    check(`③ the '대상' tab's marked rolls: ${marks.map((m) => m.text).join(' · ')} — ${MODEL} has a ★ with its tooltip`, !!star && /대표 롤/.test(star.tip) && marks.every((m) => m.tip), { marks });
    if (OUT) await shot(rt, { path: `${OUT}/rc6_eq_target_rep.png` });
    const roll = star ? star.text.replace('★', '').replace(MODEL, '').trim() : '';
    await rt.locator('tbody tr[data-sym="★"]').filter({ hasText: MODEL }).first().click(); await p.waitForTimeout(1200);
    const cm = p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: MODEL }).first(); // (unfold the model — the roll row drawn)
    if ((await cm.getAttribute('aria-expanded')) === 'false') { await cm.locator('.core-fold').click(); await p.waitForTimeout(600); }
    const lead4 = await p.locator('[role=tree] [role=treeitem][aria-level="4"][data-lead], [role=tree] [role=treeitem][aria-level="4"] [data-lead]').evaluateAll((l) => l.map((e) => (e.textContent ?? '').trim()));
    const led = await p.locator('[role=tree] [data-lead]').evaluateAll((l) => l.map((e) => (e.textContent ?? '').trim()));
    check(`④ pressed: '지금 묶음' = ${JSON.stringify(led)} — ${roll}`, !!roll && lead4.length === 1 && lead4[0].includes('★') /* (the roll-level lead row is the ★ one — the tree shortens names by width: 'R07…1003' · 'R…3') */, { led, roll });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
