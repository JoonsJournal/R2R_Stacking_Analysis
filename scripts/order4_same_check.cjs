// 5단계 차례 4 걸음 14 (START_S5 §3 ② — "rc8 과 같은 숫자"): 풀링 추세 · 마진·Grade in 2판 windows ↔ rc8's roll screen of the
// same model and rolls (two rolls · no period — its lower tabs 'pooled' · 'margin'): every number each shows — 풀링's chips
// and its lines' point counts (the drawing's width differs — not the positions), 마진's ranking rows, its points' titles,
// its line · cuts · test, the equipment's 초기 20층 예측력 (the 2판: the frame's question) and the what-if rows (asked in both — the 2판 by its command, rc8 by its button).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/order4_same_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const nums = (s) => (s.match(/-?\d+(\.\d+)?/g) ?? []).join(' ');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const readPooled = async (root) => ({
    chips: (await root.locator('.chip').evaluateAll((l) => l.map((e) => e.textContent ?? ''))).map(nums),
    lines: await root.locator('.recharts-line path.recharts-line-curve, .recharts-line path.recharts-curve').evaluateAll((l) => l.map((e) => ((e.getAttribute('d') ?? '').match(/[ML]/g) ?? []).length)),
  });
  const readMargin = async (root) => ({
    rank: (await root.getByTestId('mg-ranking').locator('tr').evaluateAll((l) => l.map((e) => e.textContent ?? ''))).map(nums),
    pts: (await root.getByTestId('mg-point').evaluateAll((l) => l.map((e) => e.querySelector('title')?.textContent ?? ''))).map(nums),
    cuts: nums((await root.getByTestId('mg-cuts').textContent().catch(() => '')) ?? ''),
    test: nums((await root.getByTestId('mg-test').textContent().catch(() => '')) ?? ''),
    early: nums((await root.getByTestId('early-power').textContent({ timeout: 5000 }).catch(() => '')) ?? ''),
    wi: (await root.getByTestId('mg-whatif-row').evaluateAll((l) => l.map((e) => e.textContent ?? ''))).map(nums),
  });
  try {
    // the 2판: the first model's first two rolls, the two windows · the what-if pressed
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] });
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    for (const id of ['rollpooled', 'rollmargin']) { await p.click(`.core-ribbon [data-cmd="open.${id}"]`); await p.waitForTimeout(400); }
    const pb = p.getByTestId('pooled-body'), mb = p.getByTestId('margin-body');
    await pb.locator('.recharts-surface').first().waitFor({ timeout: 60000 }); await mb.getByTestId('mg-ranking').waitFor({ timeout: 60000 });
    await p.locator('.core-win', { has: mb }).locator('.core-win-tools [data-cmd="margin.whatif"]').click();
    await mb.getByTestId('mg-whatif-row').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const ds = await mb.getAttribute('data-ds'), rolls = await mb.getAttribute('data-rolls'), model = await mb.getAttribute('data-model'), pm = await pb.getAttribute('data-pm');
    const a = { pooled: await readPooled(pb), margin: await readMargin(mb) };
    // rc8: the roll screen of the same model and rolls — its lower tabs (the pooled index chosen as the 2판's)
    const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    const [eq, product] = (model ?? '').split('|');
    const url = (tab) => `${BASE}/roll/${eq}?product=${product}&dataset=${ds}&rolls=${encodeURIComponent(rolls ?? '')}&tab=${tab}&shell=old`;
    await q.goto(url('pooled'), { waitUntil: 'networkidle' });
    const qp = q.locator('section[aria-label="풀링 프로파일 추세"]'); await qp.locator('.recharts-surface').first().waitFor({ timeout: 60000 });
    const sel = qp.locator('select').first();
    if ((await sel.inputValue()) !== pm) { await sel.selectOption(pm); await q.waitForTimeout(2500); }
    const oPooled = await readPooled(qp);
    await q.goto(url('margin'), { waitUntil: 'networkidle' });
    await q.getByTestId('mg-ranking').waitFor({ timeout: 60000 });
    await q.getByTestId('mg-whatif-run').click(); await q.getByTestId('mg-whatif-row').first().waitFor({ timeout: 60000 }); await q.waitForTimeout(1500);
    const oMargin = await readMargin(q.locator('body'));
    check(`the model (${model}) · the rolls (${rolls}) · the data set (${ds}) · the pooled index (${pm})`, !!model && (rolls ?? '').split(',').length === 2 && !!ds, { model, rolls, ds });
    check(`풀링 추세 — its chips (${a.pooled.chips.join(' | ')}) · its lines' points (${a.pooled.lines.join(' · ')} · rc8 ${oPooled.lines.join(' · ')})`,
      a.pooled.chips.length >= 1 && JSON.stringify(a.pooled.chips) === JSON.stringify(oPooled.chips) && a.pooled.lines.length > 0 && JSON.stringify(a.pooled.lines) === JSON.stringify(oPooled.lines), { a: a.pooled, o: oPooled });
    for (const k of ['rank', 'pts', 'cuts', 'test', 'early', 'wi']) {
      const x = a.margin[k], y = oMargin[k];
      check(`마진·Grade — ${k} (${Array.isArray(x) ? `${x.length} rows` : x})`, (Array.isArray(x) ? x.length > 0 : !!x) && JSON.stringify(x) === JSON.stringify(y), { a: x, o: y });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 700)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
