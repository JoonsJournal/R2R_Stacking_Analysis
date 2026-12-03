// 5단계 차례 2 걸음 14 (START_S5 §3 ② — "rc8 과 같은 숫자"): ③ cards in 2판 windows ↔ rc8's roll screen of the same model and
// rolls (two rolls · the index 최종 등급): every number each card shows — 롤 요약's cards (status · NG · mismatch · grades ·
// overlap · trends), 롤 비교's share and its points (mean ± CI — the points' titles), 프로파일 비교's lines (their count and the
// values the tooltip says at the same positions are not compared — the drawing's width differs; its lines' point counts are).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/cards_same_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const nums = (s) => (s.match(/-?\d+(\.\d+)?/g) ?? []).join(' ');
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    // the 2판: the first model's first two rolls, the three windows
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] });
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    for (const id of ['rollsum', 'rollcmp', 'rollstats']) { await p.click(`.core-ribbon [data-cmd="open.${id}"]`); await p.waitForTimeout(400); }
    const sum = p.getByTestId('cards-body-sum');
    await sum.getByTestId('sum-trend').first().waitFor({ timeout: 30000 }); await p.getByTestId('cards-body-stats').getByTestId('roll-stats').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const ds = await sum.getAttribute('data-ds'), rolls = await sum.getAttribute('data-rolls'), model = await sum.getAttribute('data-model');
    const read = async (page, root, tipAttr) => ({
      cards: await root.locator('[data-testid=roll-summary] .card').evaluateAll((l) => l.map((e) => e.textContent ?? '')),
      share: await root.locator('[data-testid=roll-stats]').getAttribute('data-share-roll'),
      pts: await root.locator('[data-testid=roll-stats-pt] circle').evaluateAll((l, a) => l.map((e) => e.getAttribute(a) || e.querySelector('title')?.textContent || ''), tipAttr),
      lines: await root.locator('.recharts-line path.recharts-line-curve, .recharts-line path.recharts-curve, [data-testid=rollcmp-line]').evaluateAll((l) => l.map((e) => (e.tagName === 'polyline' ? (e.getAttribute('points') ?? '').trim().split(/\s+/).length : ((e.getAttribute('d') ?? '').match(/[ML]/g) ?? []).length))), // (rc5 #4: 프로파일 비교's 2판 polyline — a point each) // (each line's points — the commands of its path)
    });
    const a = await read(p, p.locator('.core-board, body').first(), 'data-tip');
    // rc8: the roll screen of the same model and rolls (the cards under the matrix)
    const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    const [eq, product] = (model ?? '').split('|');
    await q.goto(`${BASE}/roll/${eq}?product=${product}&dataset=${ds}&rolls=${encodeURIComponent(rolls ?? '')}&shell=old`, { waitUntil: 'networkidle' });
    await q.getByTestId('roll-summary').getByTestId('sum-trend').first().waitFor({ timeout: 60000 }); await q.waitForTimeout(2500);
    const o = await read(q, q.locator('body'), 'title');
    check(`the model (${model}) · the rolls (${rolls}) · the data set (${ds})`, !!model && (rolls ?? '').split(',').length === 2 && !!ds, { model, rolls, ds });
    const cn = (x) => x.cards.map(nums);
    check(`롤 요약 — the numbers of its ${a.cards.length} cards (${cn(a).slice(0, 3).join(' | ')} …)`, a.cards.length > 4 && JSON.stringify(cn(a)) === JSON.stringify(cn(o)), { a: cn(a), o: cn(o) });
    check(`롤 비교 — the share (${a.share} · ${o.share}) · the points' numbers (${a.pts.length})`, a.share === o.share && a.pts.length === o.pts.length && JSON.stringify(a.pts.map(nums)) === JSON.stringify(o.pts.map(nums)), { a: a.pts.map(nums), o: o.pts.map(nums) });
    check(`프로파일 비교 — its lines and their points (${a.lines.join(' · ')} · rc8 ${o.lines.join(' · ')})`, a.lines.length === 2 && a.lines.every((n) => n > 10) && JSON.stringify(a.lines) === JSON.stringify(o.lines), { a: a.lines, o: o.lines });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 700)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
