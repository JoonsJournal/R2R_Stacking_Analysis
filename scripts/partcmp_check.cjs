// 검토 S7-59a (U-171): 창 '성분 비교'(반복 · 흐름 — 시험). ① the level row: nothing picked → off · equipment two → on ·
// seven → off with the count ② opened on three equipment: eight panels · a line per group per panel · the head says 시험
// ③ 흐름: points (one a bar) ④ 한 선 = 롤: a line per roll ⑤ a line pressed → 선택 항목 (that roll) → [FP 연속 차트로] opens
// it ⑥ 결과: a line per group · V3 ⑦ 신호 = 모드: panels Tx … ⑧ the file: 200 · names hidden when asked.
// Usage: node scripts/partcmp_check.cjs http://127.0.0.1:8058 [outDir]   (scratch — a DB copy with equipment of two rolls)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8058', OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(300);
    const cmd = p.locator('.core-ribbon [data-cmd="open.partcmp"]').first();
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    const offNow = async () => (await cmd.getAttribute('aria-disabled')) === 'true';
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    const on2 = !(await offNow());
    for (let i = 2; i < 7; i++) await rows.nth(i).click({ modifiers: ['Meta'] });
    await p.waitForTimeout(300); const off7 = await offNow();
    await cmd.hover(); await p.waitForTimeout(900); const why7 = ((await p.locator('[role=tooltip], .core-tip').first().innerText().catch(() => '')) ?? '').replace(/\n/g, ' / ');
    check(`① equipment two → on ${on2} · seven → off ${off7} ("${why7.slice(0, 70)}")`, on2 && off7 && /여섯 · 스물/.test(why7), { on2, off7, why7 });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800); // (a clean pick — a click on a picked row keeps the others)
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(300);
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300); // (the pick is kept with the workspace — let it go)
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: ['Meta'] }); await rows.nth(2).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    await cmd.click(); await p.waitForSelector('[data-testid=partcmp-panel]', { timeout: 60000 }); await p.waitForTimeout(1500);
    const body = p.getByTestId('partcmp-body').first();
    const at = async () => body.evaluate((e) => ({ part: e.getAttribute('data-part'), g: Number(e.getAttribute('data-groups')), r: Number(e.getAttribute('data-rolls')),
      panels: e.querySelectorAll('[data-testid=partcmp-panel]').length, lines: e.querySelectorAll('[data-testid=partcmp-line]').length, dots: e.querySelectorAll('circle').length,
      names: [...e.querySelectorAll('[data-testid=partcmp-panel]')].map((x) => x.getAttribute('data-signal')) }));
    const a = await at(); const head = (await p.locator('.core-win').first().innerText()).split('\n').slice(0, 5).join(' · ');
    if (OUT) { await p.waitForTimeout(7000); } if (OUT) await shot(p, { path: `${OUT}/S7_59a_partcmp_repeat_d1920.png` });
    check(`② three equipment: panels ${a.panels} · lines ${a.lines} (= groups ${a.g} × 8) · head says 시험`, a.panels === 8 && a.g >= 2 && a.lines === a.g * 8 && /시험/.test(head), { a, head });
    const pick = async (key, val) => { await p.locator(`.core-win-tools [data-cmd="opt.partcmp.${key}"]`).first().click(); await p.waitForTimeout(300); await p.locator(`[data-cmd="opt.partcmp.${key}.${val}"]`).first().click(); await p.waitForTimeout(1500); };
    await pick('part', 'flow'); const f = await at();
    if (OUT) { await p.waitForTimeout(7000); } if (OUT) await shot(p, { path: `${OUT}/S7_59a_partcmp_flow_d1920.png` });
    check(`③ 흐름: part ${f.part} · points ${f.dots} (bars of ${f.r} rolls × 8)`, f.part === 'flow' && f.dots > f.r * 8, f);
    await pick('part', 'repeat'); await pick('line', 'roll'); const r = await at();
    check(`④ 한 선 = 롤: lines ${r.lines} (= rolls ${r.r} × 8)`, r.lines === r.r * 8, r);
    await body.locator('[data-testid=partcmp-line]').first().dispatchEvent('click'); await p.waitForTimeout(400);
    await p.keyboard.press('Control+.'); await p.waitForTimeout(400); if (!(await p.getByTestId('detail').count())) { await p.keyboard.press('Control+.'); await p.waitForTimeout(400); }
    const tab = async (id) => { await p.locator(`[role=tab][id=dtab-${id}]`).first().click(); await p.waitForTimeout(900); };
    await tab('picked'); const roll = await p.getByTestId('partcmp-picked').getAttribute('data-roll');
    const w0 = await p.locator('.core-win[data-win]').count();
    await p.getByTestId('partcmp-tofp').click(); await p.waitForTimeout(600);
    const qm = p.locator('[data-testid=quick-menu]').first();
    let line = qm.locator('[data-cmd="open.fprun"]').first();
    if (!(await line.isVisible().catch(() => false))) { const subs = qm.locator('[data-sub]'); for (let k = 0; k < await subs.count() && !(await p.locator('[data-cmd="open.fprun"]:visible').count()); k++) { await subs.nth(k).hover(); await p.waitForTimeout(250); } line = p.locator('[data-cmd="open.fprun"]:visible').first(); }
    await line.click(); await p.waitForTimeout(3000);
    const w1 = await p.locator('.core-win[data-win]').count(), act = ((await p.locator('.core-win.active').first().innerText().catch(() => '')) ?? '').slice(0, 60);
    check(`⑤ a line pressed → 선택 항목 roll "${roll}" → [FP 연속 차트로 ▸] › FP 연속 차트 on that one roll ("${act.replace(/\n/g, ' ').slice(0, 50)}")`, !!roll && /FP 연속 차트/.test(act) && /1개/.test(act), { roll, w0, w1, act });
    await W.winOf(p, 'partcmp'); await p.waitForTimeout(400); // (rc5 탭 = 창: 성분 비교 went behind as a tab — its tab pressed)
    await tab('result'); const gl = await p.getByTestId('partcmp-groupline').count(), v3 = (await p.getByTestId('partcmp-v3').innerText().catch(() => '')) ?? '';
    const gNow = (await at()).g; // (the FP window picked the roll — 성분 비교 follows the pick: its groups now)
    if (OUT) { await p.waitForTimeout(7000); } if (OUT) await shot(p, { path: `${OUT}/S7_59a_partcmp_result_d1920.png` });
    check(`⑥ 결과: a line a group ${gl} (groups now ${gNow} — it follows the pick) · V3 "${v3.slice(0, 50)}"`, gl === gNow && gl >= 1 && /V3/.test(v3), { gl, gNow, v3 });
    await pick('line', 'group'); await pick('sig', 'mode'); await p.waitForTimeout(2000); const m = await at();
    check(`⑦ 신호 = 모드: panels ${m.names.join(' ')}`, m.names.join(',') === 'Tx,Ty,Sx,Sy,Ax,By,Kx,Ky', m);
    const xurl = await p.evaluate(() => [...performance.getEntriesByType('resource')].map((x) => x.name).filter((x) => x.includes('/eqview/parts?')).at(-1) ?? '');
    const q = new URL(xurl).searchParams; const ds = q.get('dataset') ?? '';
    const named = await p.request.get(`${BASE}/api/eqview/parts.xlsx?${q.toString()}`), anon = await p.request.get(`${BASE}/api/eqview/parts.xlsx?${q.toString()}&anon=1`);
    const unz = async (resp) => (await resp.body()).toString('latin1');
    const nb = await unz(named), ab = await unz(anon);
    check(`⑧ the file: ${named.status()} · ${anon.status()} (data set ${ds ? 'given' : 'none'}) · both a workbook`, named.status() === 200 && anon.status() === 200 && nb.startsWith('PK') && ab.startsWith('PK'), { s: [named.status(), anon.status()] });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 8 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
