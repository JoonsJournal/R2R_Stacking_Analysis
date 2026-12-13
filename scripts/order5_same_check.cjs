// 5단계 차례 5 걸음 14 (START_S5 §3 ② — "rc8 과 같은 숫자"): 품질 사슬 · 롤 경향 · 진단 in 2판 windows ↔ rc8's roll screen of
// the same model and rolls (two rolls · no period · its lower tabs 'chain' · 'trend' and the 진단 drawer): 품질 사슬's bars (uid ·
// grade · the numbers of each bar's tooltip), 롤 경향's points (the eight mode rows — uid and the numbers of each point's
// tooltip) and its band cells, 진단's sections (their numbers). Words differ by design (the 2판's terms) — numbers do not.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/order5_same_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const nums = (s) => (s.match(/-?\d+(\.\d+)?/g) ?? []).join(' ');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const readChain = (root) => root.locator('[data-testid=chain-bar]').evaluateAll((l) => l.map((g) => [g.getAttribute('data-uid'), g.getAttribute('data-grade'), g.querySelector('title')?.textContent ?? '']));
  const readTrend = async (root) => ({
    pts: await root.locator('[data-testid^=rt-row-] [data-testid=rt-pt]').evaluateAll((l) => l.map((c) => [c.closest('svg')?.getAttribute('data-testid'), c.getAttribute('data-uid'), c.querySelector('title')?.textContent ?? ''])),
    cells: await root.locator('[data-testid=rt-cell]').evaluateAll((l) => l.map((c) => [c.getAttribute('data-uid'), c.getAttribute('data-kind'), c.getAttribute('data-level')])),
  });
  const readDiag = (root) => root.locator('[data-testid=diag-head], [data-testid=diag-impact], [data-testid=diag-evidence], [data-testid=diag-trust]').evaluateAll((l) => l.map((e) => e.textContent ?? ''));
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] });
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    for (const id of ['rollchain', 'rolltrend', 'rolldiag']) { await p.click(`.core-ribbon [data-cmd="open.${id}"]`); await p.waitForTimeout(400); }
    const cb = p.getByTestId('chain-body'), tb = p.getByTestId('trend-body'), db = p.getByTestId('diag-body');
    await cb.getByTestId('chain-svg').waitFor({ timeout: 120000 }); await tb.getByTestId('rt-rows').waitFor({ timeout: 180000 });
    await db.locator('[data-testid=diag-panel][data-level]').waitFor({ timeout: 180000 });
    await p.waitForFunction(() => (document.querySelector('[data-testid=chain-body]')?.querySelectorAll('[data-testid=chain-bar][data-focus=false]').length ?? 0) > 0, null, { timeout: 60000 }); await p.waitForTimeout(1500);
    const ds = await cb.getAttribute('data-ds'), rolls = await cb.getAttribute('data-rolls'), model = await cb.getAttribute('data-model');
    const a = { chain: await readChain(cb), trend: await readTrend(tb), diag: await readDiag(db) };
    // rc8: the roll screen of the same model and rolls — its lower tabs (its zoom: the whole roll axis, as the 2판's)
    const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    const [eq, product] = (model ?? '').split('|');
    const url = (tab) => `${BASE}/roll/${eq}?product=${product}&dataset=${ds}&rolls=${encodeURIComponent(rolls ?? '')}&tab=${tab}&shell=old`;
    await q.goto(url('chain'), { waitUntil: 'networkidle' }); await q.getByTestId('chain-svg').waitFor({ timeout: 120000 }); await q.waitForTimeout(2500);
    const oChain = await readChain(q.locator('body'));
    await q.goto(url('trend'), { waitUntil: 'networkidle' }); await q.getByTestId('rt-rows').waitFor({ timeout: 180000 }); await q.waitForTimeout(2000);
    const oTrend = await readTrend(q.locator('body'));
    await q.getByTestId('rt-diag-open').click(); await q.locator('[data-testid=diag-panel][data-level]').waitFor({ timeout: 180000 }); await q.waitForTimeout(1000);
    const oDiag = await readDiag(q.locator('[data-testid=diag-panel]'));
    check(`the model (${model}) · the rolls (${rolls}) · the data set (${ds})`, !!model && (rolls ?? '').split(',').length === 2 && !!ds, { model, rolls, ds });
    const ch = (x) => x.map(([u, g, tt]) => `${u}|${g}|${nums(tt)}`);
    check(`품질 사슬 — ${a.chain.length} bars: uid · grade · the tooltip's numbers (rc8 ${oChain.length})`, a.chain.length > 50 && JSON.stringify(ch(a.chain)) === JSON.stringify(ch(oChain)), { a: ch(a.chain).slice(0, 3), o: ch(oChain).slice(0, 3) });
    const tp = (x) => x.pts.map(([r, u, tt]) => `${r}|${u}|${nums(tt)}`);
    check(`롤 경향 — ${a.trend.pts.length} points: row · uid · the tooltip's numbers (rc8 ${oTrend.pts.length})`, a.trend.pts.length > 300 && JSON.stringify(tp(a.trend)) === JSON.stringify(tp(oTrend)), { a: tp(a.trend).slice(0, 3), o: tp(oTrend).slice(0, 3) });
    check(`롤 경향 — the band's ${a.trend.cells.length} cells: kind · level (rc8 ${oTrend.cells.length})`, a.trend.cells.length > 50 && JSON.stringify(a.trend.cells) === JSON.stringify(oTrend.cells), { a: a.trend.cells.slice(0, 3), o: oTrend.cells.slice(0, 3) });
    const dn = (x) => x.map(nums);
    check(`진단 — the numbers of its sections (${dn(a.diag).map((x) => x.split(' ').length).join(' · ')})`, a.diag.length === 4 && JSON.stringify(dn(a.diag)) === JSON.stringify(dn(oDiag)), { a: dn(a.diag), o: dn(oDiag) });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 900)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
