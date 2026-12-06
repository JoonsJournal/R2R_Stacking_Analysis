// 7단계 차례 2 걸음 6 (S7_차례2_걸음6_걸음0_설비요인): 설비 × 요인 in a 2판 window (a work build, ?unfinished):
//   ① the data set whole → rows in the server's rank order (설비 순위's) · every cell = the server's diff_pp · faded = its
//      interval crosses 0 · the legend says what fades · ≤ 1 s (cached)
//   ② 줄 차례 → 비슷한 것끼리: the server's 'similar' order (the same rows)
//   ③ a row picked in the window (the explorer unchanged) · a right click → the equipment's quick menu
//   ④ two equipment picked → 2 rows · ⑤ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/eqfactors_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, ...(OUT ? { colorScheme: 'dark' } : {}) }) /* (pictures dark — 검토 S7-121) */).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.default).id);
    const s = await p.evaluate(async (d) => (await (await fetch(`/api/eqview/profiles?dataset=${d}`)).json()), ds);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqfactors"]').first().click();
    await p.waitForSelector('[data-testid=eqfactors-row]', { timeout: 30000 });
    const sec = (Date.now() - t0) / 1000;
    const drawn = () => p.evaluate(() => ({ rows: [...document.querySelectorAll('[data-testid=eqfactors-row]')].map((g) => g.dataset.equip),
      cells: [...document.querySelectorAll('[data-testid=eqfactors-cell]')].map((c) => `${c.closest('[data-equip]').dataset.equip}|${c.dataset.factor}:${Number(c.dataset.v).toFixed(4)}:${c.dataset.faded}`) }));
    const d1 = await drawn();
    const want = Object.entries(s.cells).map(([k, c]) => `${k}:${c.diff_pp.toFixed(4)}:${c.ci_lo < 0 && c.ci_hi > 0 ? 1 : 0}`).sort();
    const legend = await p.locator('[data-testid=eqfactors-legend]').innerText();
    check(`① ${d1.rows.length} rows in the rank order (${JSON.stringify(d1.rows) === JSON.stringify(s.rank)}) · ${d1.cells.length} cells = the server's ${want.length} (value · faded) · ${sec.toFixed(2)} s · legend "${legend.replace(/\n/g, ' ').slice(0, 60)}"`,
      sec <= 1 && JSON.stringify(d1.rows) === JSON.stringify(s.rank) && JSON.stringify([...d1.cells].sort()) === JSON.stringify(want) && /흐림 = 구간이 0 을 걸침/.test(legend), { n: d1.rows.length, sec });
    if (OUT) await shot(p, { path: `${OUT}/S7_2_6_eqfactors_d1920.png` });
    await p.locator('.core-win-tools button:has-text("설비 순위 차례")').first().click(); await p.waitForTimeout(200);
    await p.locator('[role=menuitemradio]:has-text("비슷한 것끼리")').first().click();
    await p.waitForFunction(() => document.querySelector('[data-testid=eqfactors-body]')?.getAttribute('data-order') === 'similar', null, { timeout: 10000 }).catch(() => {});
    const d2 = await drawn();
    { // (U-191 · 그림 문자: a shape-index factor (f_tilt → tilt …) has its D glyph over its column — the others none)
      const SOLID = ['normal', 'tilt', 'bow', 'twist', 'scale_drift', 'scale_profile', 'zigzag', 'shear_drift', 'anisotropy', 'periodic', 'step', 'kink', 'overlap'];
      const wantG = s.factors.map((f) => f.factor).filter((f) => SOLID.includes(f.replace(/^f_/, ''))).sort(), gotG = (await p.locator('[data-testid=eqfactors-glyph]').evaluateAll((l) => l.map((e) => e.dataset.factor))).sort();
      check(`①' 열 머리 그림 ${gotG.length} = 형상 지수인 요인 ${wantG.length} (${gotG.join(',')})`, wantG.length > 0 && JSON.stringify(gotG) === JSON.stringify(wantG), { gotG, wantG }); }
    check(`② 비슷한 것끼리: the server's similar order (${JSON.stringify(d2.rows) === JSON.stringify(s.similar)}) · same rows ${d2.rows.length}`, JSON.stringify(d2.rows) === JSON.stringify(s.similar), d2.rows.slice(0, 5));
    const sel0 = await p.locator('[role=treeitem][aria-selected=true]').count();
    const row = p.locator('[data-testid=eqfactors-row]').nth(2), eq = await row.getAttribute('data-equip');
    await row.locator('text').first().click(); await p.waitForTimeout(300);
    const pk = await row.getAttribute('data-picked'), sel1 = await p.locator('[role=treeitem][aria-selected=true]').count();
    await row.locator('text').first().click({ button: 'right' }); await p.waitForTimeout(400);
    const menu = await p.locator('[data-testid=quick-menu]').innerText().catch(() => ''); await p.keyboard.press('Escape');
    check(`③ ${eq} picked in the window (${pk}) · explorer ${sel0} → ${sel1} · its menu 넘기기 ${/넘기기/.test(menu)}`, pk === '1' && sel0 === sel1 && /넘기기/.test(menu), { pk, menu: menu.slice(0, 100) });
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    await p.waitForFunction(() => document.querySelectorAll('[data-testid=eqfactors-row]').length === 2, null, { timeout: 15000 }).catch(() => {});
    check(`④ two equipment picked → ${await p.locator('[data-testid=eqfactors-row]').count()} rows`, (await p.locator('[data-testid=eqfactors-row]').count()) === 2);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 5 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
