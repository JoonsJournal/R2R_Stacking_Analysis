// Review S5-14c §3 (RULE_rc_릴리스 덧 11/26 — rc8's field A1: the server window kept quiet): on a server started from an
// unpacked bundle, its stderr written to a file — the default data set opened (the old frame · the 2판 frame), a small
// period loaded from the DB into a new data set (one per site given), five roll windows · the bar screen · the cause
// screen opened once each → the lines the server wrote to stderr meanwhile with `Warning` or `Traceback` in them: 0
// (an allow list — scripts/server_quiet_allow.txt: one regular expression per line with its reason after `#` — empty at
// first). rc2: measured and said; from rc3 a gate.
// Usage: NODE_PATH=frontend/node_modules node scripts/server_quiet_check.cjs <base url> <stderr file> [site,from,to …]
//   e.g. … http://127.0.0.1:8071 /tmp/rc2/stderr.log test,2026-11-05T06:00:00,2026-11-05T12:00:00
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const [BASE, LOG, ...LOADS] = process.argv.slice(2);
const ALLOW = (() => {
  try {
    return fs.readFileSync(path.join(__dirname, 'server_quiet_allow.txt'), 'utf8').split('\n').map((l) => l.replace(/#.*$/, '').trim()).filter(Boolean).map((l) => new RegExp(l));
  } catch { return []; }
})();
const api = async (p, opt) => { const r = await fetch(`${BASE}/api${p}`, opt); if (!r.ok) throw new Error(`${p} → ${r.status} ${(await r.text()).slice(0, 160)}`); return r.json(); };
const sleep = (ms) => new Promise((f) => setTimeout(f, ms));

(async () => {
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const from = fs.existsSync(LOG) ? fs.statSync(LOG).size : 0;
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const steps = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    // ① the default data set — the old frame (its first screen) and the 2판 frame
    await p.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await p.waitForTimeout(4000); steps.push('old frame');
    // ② a small period from the DB into a new data set, per site given
    for (const spec of LOADS) {
      const [site, f, t] = spec.split(',');
      const body = { from: f, to: t, new_dataset: true, new_dataset_name: `quiet ${site}` };
      const { job_id } = await api(`/sites/${encodeURIComponent(site)}/load`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      let st = null;
      for (let i = 0; i < 600; i++) { st = await api(`/load/${job_id}`); if (!['queued', 'running'].includes(st.status)) break; await sleep(1000); } // (a DB load's own route)
      check(`DB · ${site}: a small period loaded (${body.from} ~ ${body.to}) — ${st?.status}`, st?.status === 'done', st?.error ?? st?.status);
      steps.push(`DB ${site}`);
    }
    // ③ the 2판: five roll windows on the first model · then the bar screen and the cause screen (the old frame)
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    for (const k of ['rollmatrix', 'fprun', 'rolltrend', 'rollchain', 'rollpooled']) {
      const c = p.locator(`.core-ribbon [data-cmd="open.${k}"]`);
      if (await c.count()) { await c.first().click(); await p.waitForTimeout(6000); steps.push(k); }
    }
    await p.waitForTimeout(8000);
    const ds = (await api('/datasets')).find((d) => d.default);
    const tree = await api(`/equipments${ds ? `?dataset=${ds.id}` : ''}`).catch(() => null);
    const eq = (Array.isArray(tree) ? tree : tree?.equipments ?? [])[0]?.equip_id;
    if (eq) {
      await p.goto(`${BASE}/bar?shell=old`, { waitUntil: 'networkidle' }); await p.waitForTimeout(8000); steps.push('bar');
      await p.goto(`${BASE}/cause?eq=${encodeURIComponent(eq)}&shell=old`, { waitUntil: 'networkidle' }); await p.waitForTimeout(8000); steps.push('cause');
    }
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  await sleep(2000);
  const text = fs.existsSync(LOG) ? fs.readFileSync(LOG).subarray(from).toString('utf8') : '';
  const lines = text.split('\n').filter((l) => /Warning|Traceback/.test(l));
  const left = lines.filter((l) => !ALLOW.some((re) => re.test(l)));
  const kinds = [...new Set(left.map((l) => l.replace(/^.*?([\w.]+\.py:\d+: \w+Warning: .*|Traceback.*)$/, '$1').slice(0, 140)))];
  check(`the server's stderr while ${steps.join(' · ')}: ${left.length} Warning · Traceback line(s) (${lines.length - left.length} allowed)${kinds.length ? ` — ${kinds.slice(0, 6).join(' | ')}` : ''}`,
    left.length === 0, kinds);
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
