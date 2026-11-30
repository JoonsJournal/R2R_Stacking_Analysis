// 7단계 차례 4 걸음 1 (S7_차례4_걸음0_원인분석): 원인 분석 in a 2판 window (a work build, ?unfinished):
//   ① a model's rolls picked (Ctrl: three rolls of EQ · model) → the window shows rc8 ⑤ for them: the families found =
//      the server's /cause answer (same keys · order) · the verdict's words · the evidence tabs
//   ② in a window it does not write the app's pick (the explorer's selection unchanged) · its own roll picker not drawn
//   ③ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/causean_check.cjs <base url> [img dir] [equipment]
const { chromium } = require('playwright');

const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.argv[4] || null; // (EQ: an equipment whose rolls find something — the seed finds nothing)
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    const nr = Math.min(3, await p.locator('[role=treeitem][aria-level="4"]').count());
    await row(4, 0).click(); for (let i = 1; i < nr; i++) await row(4, i).click({ modifiers: [MOD] }); await p.waitForTimeout(400);
    const sel0 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).map((s) => s.split('\n')[0]).join(',');
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    const body = p.getByTestId('cause-body').first();
    await body.locator('[data-testid=cause-found]').waitFor({ timeout: 90000 });
    const eq = await body.getAttribute('data-eq'), rolls = (await body.getAttribute('data-rolls')).split(',').filter(Boolean), ds = await body.getAttribute('data-ds');
    const api = await p.evaluate(async ([e, r, d]) => (await (await fetch(`/api/equipments/${encodeURIComponent(e)}/cause?rolls=${encodeURIComponent(r.join(','))}&dataset=${d}`)).json()), [eq, rolls, ds]);
    const fams = await body.locator('[data-testid^=cause-fam-]').evaluateAll((l) => l.map((x) => x.dataset.testid.replace('cause-fam-', '')));
    const tabs = await body.locator('[data-testid^=cause-tab-]').count();
    check(`① ${eq} · rolls ${rolls.length}: families ${JSON.stringify(fams)} = the server's ${JSON.stringify((api.families ?? []).map((f) => f.key))} · evidence tabs ${tabs}`,
      rolls.length === nr && JSON.stringify(fams) === JSON.stringify((api.families ?? []).map((f) => f.key)) && tabs >= 10, { fams, api: (api.families ?? []).map((f) => f.key), tabs });
    // ③ 걸음 2: the evidence table is the first tab — its rows = the evidence the server's candidates name (weighed first); a row with a tab opens it
    { const f0 = (api.families ?? [])[0];
      const want = f0 ? [...new Set(f0.candidates.flatMap((c) => [...c.support, ...c.oppose, ...c.unknown]))].sort() : [];
      const sel = await body.locator('[data-testid=cause-tab-evidence][aria-selected=true]').count();
      const names = await body.locator('[data-testid=evidence-row]').evaluateAll((l) => l.map((r) => r.dataset.name));
      let went = 'none';
      const link = body.locator('[data-testid=evidence-row]', { hasText: '▸' }).first();
      if (await link.count()) { await link.click(); await p.waitForTimeout(300); went = (await body.locator('[role=tab][aria-selected=true]').getAttribute('data-testid')) ?? ''; }
      check(`③ 증거의 표 first (${sel}) · rows ${JSON.stringify(names)} = the server's evidence ${JSON.stringify(want)} · a linked row → ${went}`,
        sel === 1 && JSON.stringify([...names].sort()) === JSON.stringify(want) && (went === 'none' || went !== 'cause-tab-evidence'), { names, want, went });
      await body.locator('[data-testid=cause-tab-evidence]').click(); await p.waitForTimeout(200); }
    if (OUT) await p.screenshot({ path: `${OUT}/S7_4_1_causean${EQ ? `_${EQ}` : ''}_d1920.png` });
    const sel1 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).map((s) => s.split('\n')[0]).join(',');
    const picker = await body.locator('[data-testid=cause-rolls-open], [data-testid=cause-open-roll]').count();
    check(`② the explorer's pick unchanged (${sel0} → ${sel1}) · rc8's roll picker and ③ buttons drawn ${picker}`, sel0 === sel1 && picker === 0, { sel0, sel1, picker });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
