// 7단계 차례 2 걸음 4 (D2 8.6): 레벨 기여 in a 2판 window (a work build, ?unfinished):
//   ① the data set whole → one bar per index = the server's /eqview/levels (each index's four parts, the same order) · the
//      notes (one-model equipment % · median rolls per cell · bars per roll) · ≤ 1 s (cached)
//   ② two equipment picked → the server's answer for those two · ③ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/eqlevels_check.cjs <base url> [img dir]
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
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.default).id);
    const server = (eqs) => p.evaluate(async ([d, e]) => (await (await fetch(`/api/eqview/levels?dataset=${d}${e ? `&eqs=${e}` : ''}`)).json()), [ds, eqs]);
    const s1 = await server('');
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqlevels"]').first().click();
    await p.waitForSelector('[data-testid=eqlevels-row]', { timeout: 30000 });
    const sec = (Date.now() - t0) / 1000;
    const drawn = () => p.evaluate(() => [...document.querySelectorAll('[data-testid=eqlevels-row]')].map((r) => `${r.dataset.index}:${r.dataset.eq}`));
    const d1 = await drawn(), w1 = s1.rows.map((r) => `${r.index}:${r.eq.toFixed(1)}`);
    const note = await p.locator('[data-testid=eqlevels-note]').innerText();
    check(`① the data set whole: ${d1.length} indices = the server's ${w1.length} (equipment parts the same) · ${sec.toFixed(2)} s · note "${note.split('\n')[0].slice(0, 60)}"`,
      sec <= 1 && JSON.stringify(d1) === JSON.stringify(w1) && note.includes(`(${s1.one_model.toFixed(0)} %)`) && note.includes(`롤 가운데 ${s1.rolls_per_cell}`), { d1: d1.slice(0, 3), w1: w1.slice(0, 3), note });
    if (OUT) await shot(p, { path: `${OUT}/S7_2_4_eqlevels_d1920.png` });
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    const names = (await tr(0).innerText()).split('\n')[0].trim() + ',' + (await tr(1).innerText()).split('\n')[0].trim();
    const s2 = await server(names.replace(/\s+/g, ''));
    await p.waitForFunction((want) => JSON.stringify([...document.querySelectorAll('[data-testid=eqlevels-row]')].map((r) => `${r.dataset.index}:${r.dataset.eq}`)) === want, JSON.stringify(s2.rows.map((r) => `${r.index}:${r.eq.toFixed(1)}`)), { timeout: 15000 }).catch(() => {});
    const d2 = await drawn();
    check(`② two equipment (${names}) → ${d2.length} indices = the server's for those two`, JSON.stringify(d2) === JSON.stringify(s2.rows.map((r) => `${r.index}:${r.eq.toFixed(1)}`)), { d2: d2.slice(0, 3) });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
