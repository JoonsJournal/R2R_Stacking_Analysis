// 검토 S7-52 §2 (G7 앞 — 첫 물음의 찬 캐시): the page reads a data set → the server's 'warm' job makes the first windows'
// answers once · while it runs a roll's bars still come at once · after it, each of the five first asks ≤ 0.3 s. Best on a
// backend just started (the first numbers are the cold ones). Usage: NODE_PATH=frontend/node_modules node scripts/warm_check.cjs <base>
const { chromium } = require('playwright');
const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'domcontentloaded' });
    const out = await p.evaluate(async () => {
      const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      const T = async (u, init) => { const t = performance.now(); const r = await fetch(u, init); await r.text(); return Math.round(performance.now() - t); };
      // (the page asked it on its tree's read — the same job; while it runs: a roll's bars)
      let j = await (await fetch(`/api/eqview/warm?dataset=${ds}`, { method: 'POST' })).json();
      const ex = await (await fetch(`/api/explorer?dataset=${ds}`)).json();
      const e0 = ex.equipments[0], r0 = e0.products[0].rolls[0].roll;
      const during = j.status === 'running' ? await T(`/api/explorer/bars?eq=${e0.equip}&product=${e0.products[0].product}&roll=${encodeURIComponent(r0)}&dataset=${ds}`) : null;
      for (let i = 0; i < 600 && j.status !== 'done' && j.status !== 'failed'; i++) { await new Promise((f) => setTimeout(f, 200)); j = await (await fetch(`/api/jobs/${j.job_id}?dataset=${ds}`)).json(); }
      const first = {};
      for (const u of ['compare?cut=C', 'eqview/map?kind=A', 'eqview/quality?metric=c', 'eqview/profiles', 'eqview/candidates?cut=C&ph=settle']) first[u] = await T(`/api/${u}${u.includes('?') ? '&' : '?'}dataset=${ds}`);
      return { status: j.status, stages: j.stages?.map((s) => `${s.key}:${s.s}`), during, first };
    });
    check(`the warm job ${out.status} (${(out.stages ?? []).join(' · ')} s) · a roll's bars while it ran ${out.during ?? '—'} ms`, out.status === 'done' && (out.during == null || out.during <= 1000), out);
    check(`the five first asks after it ≤ 300 ms: ${JSON.stringify(out.first)}`, Object.values(out.first).every((v) => v <= 300), out.first);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
