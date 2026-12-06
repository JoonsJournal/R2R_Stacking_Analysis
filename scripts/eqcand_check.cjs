// 7단계 차례 6 (S7_차례6_걸음0_실험후보 · 검토 S7-47 §3 3): the 실험 후보 window against the server — its rows are
// /eqview/candidates' in that order, the effects = /compare's (the same numbers 설비 순위 draws) · the split folded to the
// line above the table when it is weak · a column head sorts both ways and back · a row's right click is the equipment's
// quick menu (≤ 12 lines) · no page error. Usage: NODE_PATH=frontend/node_modules node scripts/eqcand_check.cjs <base> [out dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.eqcand"]').first().click();
    const body = p.getByTestId('eqcand-body').first();
    await body.locator('[data-testid=eqcand-row]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(500);
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
      const c = await (await fetch(`/api/eqview/candidates?cut=C&ph=settle&dataset=${ds}`)).json(), r = await (await fetch(`/api/compare?cut=C&dataset=${ds}`)).json();
      return { rows: c.rows.map((x) => x.equip), eff: Object.fromEntries((r.effects ?? []).map((e) => [e.equip, e.effect])), weak: c.split_groups === 0 || c.split_can * 20 < c.split_n, n_all: c.n_all }; });
    const seen = await body.locator('[data-testid=eqcand-row]').evaluateAll((l) => l.map((e) => e.dataset.equip));
    const effs = await body.locator('[data-testid=eqcand-row]').evaluateAll((l) => l.map((e) => { const v = e.querySelector('[data-testid=eqcand-effect]'); return [e.dataset.equip, v ? Number(v.dataset.v) : null]; }));
    const effOk = effs.every(([e, v]) => v == null || v === api.eff[e]);
    check(`① rows ${seen.length} = the server's ${api.rows.length} in its order · effects = /compare's (${effs.filter(([, v]) => v != null).length} drawn) · of ${api.n_all}`,
      JSON.stringify(seen) === JSON.stringify(api.rows) && effOk && seen.length > 0, { head: seen.slice(0, 5), want: api.rows.slice(0, 5) });
    const weak = (await body.getAttribute('data-weak')) === '1', line = await body.locator('[data-testid=eqcand-split-line]').count(), splitCol = await body.locator('[data-testid=eqcand-split]').count();
    check(`② the split weak ${api.weak} → folded to the line above (${line}) · split cells ${splitCol}`, weak === api.weak && (api.weak ? line === 1 && splitCol === 0 : line === 0 && splitCol === seen.length), { weak, line, splitCol });
    const order = async () => (await body.locator('[data-testid=eqcand-effect]').evaluateAll((l) => l.map((e) => Number(e.dataset.v))));
    await body.locator('[data-testid=eqcand-h-effect]').click(); await p.waitForTimeout(200); const up = await order();
    await body.locator('[data-testid=eqcand-h-effect]').click(); await p.waitForTimeout(200); const down = await order();
    await body.locator('[data-testid=eqcand-h-effect]').click(); await p.waitForTimeout(200); const back = await body.locator('[data-testid=eqcand-row]').evaluateAll((l) => l.map((e) => e.dataset.equip));
    const sorted = (a, d) => a.every((v, i) => i === 0 || (v - a[i - 1]) * d >= 0);
    check(`③ the effect's head: up ${sorted(up, 1)} · down ${sorted(down, -1)} · a third press: the server's order again ${JSON.stringify(back) === JSON.stringify(api.rows)}`, sorted(up, 1) && sorted(down, -1) && JSON.stringify(back) === JSON.stringify(api.rows), { up: up.slice(0, 4), down: down.slice(0, 4) });
    const r0 = body.locator('[data-testid=eqcand-row]').first();
    await r0.click({ button: 'right' }); await p.waitForTimeout(400);
    const lines = await p.locator('[data-testid=quick-menu] [data-cmd]').evaluateAll((l) => l.filter((e) => !e.closest('.core-submenu')).length), ids = await p.locator('[data-testid=quick-menu] [data-cmd]').evaluateAll((l) => l.filter((e) => !e.closest('.core-submenu')).map((e) => e.getAttribute('data-cmd')));
    const head = ((await p.locator('.core-menu-head').textContent().catch(() => '')) ?? '').trim();
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    check(`④ a row's right click: the equipment's quick menu (${lines} lines ≤ 12 · "${head.slice(0, 40)}")`, lines > 0 && lines <= 12, { lines, head, ids });
    // ⑤ 걸음 3: the ribbon's 'Excel 로' with the window in use → a file whose sheet 후보 holds the window's rows in its order
    { await body.locator('[data-testid=eqcand-row]').first().click(); await p.waitForTimeout(200);
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(200);
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.locator('.core-ribbon [data-cmd="baro.export.xlsx"]').first().click()]);
      const path = `${require('os').tmpdir()}/eqcand_${process.pid}.xlsx`; await dl.saveAs(path);
      const xml = require('child_process').execFileSync('unzip', ['-p', path, 'xl/worksheets/sheet1.xml']).toString('utf8');
      const firsts = [...xml.matchAll(/<row r="(\d+)"[^>]*>(.*?)<\/row>/gs)].map((m) => (/<t[^>]*>([^<]*)<\/t>/.exec(m[2]) ?? [])[1]);
      const rowsNow = await body.locator('[data-testid=eqcand-row]').evaluateAll((l) => l.map((e) => e.dataset.equip));
      check(`⑤ Excel 로: "${dl.suggestedFilename()}" · sheet 후보 ${firsts.length - 1} rows = the window's ${rowsNow.length} in its order · head "${firsts[0]}"`,
        firsts[0] === '설비' && JSON.stringify(firsts.slice(1)) === JSON.stringify(rowsNow), { head: firsts.slice(0, 4), rows: rowsNow.slice(0, 3) });
      require('fs').unlinkSync(path); }
    if (OUT) await shot(p, { path: `${OUT}/S7_6_1_eqcand_d1920.png` });
    // ⑥ 걸음 4: 줄 = 설비 × 모델 — the rows are the quality answer's EP cells (in the ranking's order) · each row's share = its cell's
    { const w = p.locator('.core-win').filter({ has: body }).first();
      await w.locator('.core-win-tools [data-cmd="opt.eqcand.by"]').first().click(); await p.waitForTimeout(300);
      const item = p.locator('[data-list="opt.eqcand.by"] [data-cmd="opt.eqcand.by.ep"]');
      if (await item.count()) { await item.first().click(); }
      await body.locator('[data-testid=eqcand-epq], [data-testid=eqcand-row][data-model]:not([data-model=""])').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(500);
      const qa = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
        return (await (await fetch(`/api/eqview/candidates?cut=C&ph=settle&by=ep&dataset=${ds}`)).json()); });
      const seen = await body.locator('[data-testid=eqcand-row]').evaluateAll((l) => l.map((e) => `${e.dataset.equip}|${e.dataset.model}`));
      const want = qa.rows.map((r) => `${r.equip}|${r.model}`);
      const shares = await body.locator('[data-testid=eqcand-row]').evaluateAll((l) => l.map((e) => e.querySelector('[data-testid=eqcand-epq]')?.dataset.v ?? null));
      const okShare = shares.every((v, i) => v == null ? qa.rows[i].q.v == null : Number(v) === qa.rows[i].q.v);
      check(`⑥ 줄 = 설비 × 모델: rows ${seen.length} = the server's ${want.length} in its order · each share = its quality cell (${okShare})`, JSON.stringify(seen) === JSON.stringify(want) && okShare && seen.length > 0, { seen: seen.slice(0, 3), want: want.slice(0, 3) });
      if (OUT) await shot(p, { path: `${OUT}/S7_6_4_eqcand_ep_d1920.png` }); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 6 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
