// 7단계 차례 2 걸음 5 (PRECHECK_7 E): 손실 Pareto in a 2판 window (a work build, ?unfinished):
//   ① the data set whole → the columns = rc8 /compare's 'factors' (same factors · order · mean %p) · the running share ends at
//      100 % · the 80 % line · the head line names the factors up to 80 % · ≤ 1 s (cached)
//   ② two equipment picked → the server's /eqview/pareto for those two · ③ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/eqpareto_check.cjs <base url> [img dir]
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
    const cmp = await p.evaluate(async (d) => (await (await fetch(`/api/compare?cut=C&dataset=${d}`)).json()), ds);
    await p.evaluate(async (d) => (await fetch(`/api/eqview/pareto?dataset=${d}`)).json(), ds);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqpareto"]').first().click();
    await p.waitForSelector('[data-testid=eqpareto-bar]', { timeout: 30000 });
    const sec = (Date.now() - t0) / 1000;
    const bars = () => p.evaluate(() => [...document.querySelectorAll('[data-testid=eqpareto-bar]')].map((g) => `${g.dataset.factor}:${Number(g.dataset.mean).toFixed(3)}`));
    const d1 = await bars(), w1 = cmp.factors.map((x) => `${x.factor}:${x.mean_pp.toFixed(3)}`);
    const line = await p.locator('[data-testid=eqpareto-line]').innerText(), has80 = await p.locator('[data-testid=eqpareto-80]').count();
    const pa = await p.evaluate(async (d) => (await (await fetch(`/api/eqview/pareto?dataset=${d}`)).json()), ds);
    check(`① the data set whole: ${d1.length} factors = rc8 /compare's ${w1.length} (order · %p) · running share ends ${pa.factors.at(-1)?.cum.toFixed(1)} % · 80 % line ${has80} · ${sec.toFixed(2)} s · "${line.slice(0, 80)}"`,
      sec <= 1 && JSON.stringify(d1) === JSON.stringify(w1) && Math.abs((pa.factors.at(-1)?.cum ?? 0) - 100) < 1e-6 && has80 === 1, { d1: d1.slice(0, 3), w1: w1.slice(0, 3) });
    if (OUT) await shot(p, { path: `${OUT}/S7_2_5_eqpareto_d1920.png` });
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    const names = (await tr(0).innerText()).split('\n')[0].trim() + ',' + (await tr(1).innerText()).split('\n')[0].trim();
    const s2 = await p.evaluate(async ([d, e]) => (await (await fetch(`/api/eqview/pareto?dataset=${d}&eqs=${e}`)).json()), [ds, names.replace(/\s+/g, '')]);
    const want2 = JSON.stringify(s2.factors.map((x) => `${x.factor}:${x.mean_pp.toFixed(3)}`));
    await p.waitForFunction((w) => JSON.stringify([...document.querySelectorAll('[data-testid=eqpareto-bar]')].map((g) => `${g.dataset.factor}:${Number(g.dataset.mean).toFixed(3)}`)) === w, want2, { timeout: 15000 }).catch(() => {});
    const d2 = await bars();
    check(`② two equipment (${names}) → ${d2.length} factors = the server's for those two (bar ${s2.n_bars})`, JSON.stringify(d2) === want2, { d2: d2.slice(0, 3) });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
