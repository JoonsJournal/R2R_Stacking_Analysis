// 5단계 차례 7 · 층 히트맵 걸음 14 (START_S5 §3 ② — "rc8 과 같은 숫자"): the 2판 window ↔ rc8's own page of the heat map
// (/roll-chart?kind=layers — the old frame's detached chart) for the same model · two rolls · the same data set. Per panel:
// the roll · the rows · the first and last layer · the colour scale's ends (p2 · p98 of every cell's value — a fingerprint
// of the cells) · the bars in order; the reference; the recurring layers; the pattern's three shares; the tooltip's
// numbers at the same bar and layer (read where both say the same layer). Words differ by design — numbers do not.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/heat_same_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const nums = (s) => (s.match(/-?\d+(\.\d+)?/g) ?? []).join(' ');
const readPanels = (root) => root.locator('[data-testid=lh-panel]').evaluateAll((l) => l.map((e) => {
  const cv = e.querySelector('canvas[data-bar-x]');
  return { roll: e.getAttribute('data-roll'), rows: e.getAttribute('data-rows'), first: e.getAttribute('data-first'), last: e.getAttribute('data-last'),
    bars: JSON.parse(cv?.getAttribute('data-bar-x') ?? '[]').map((x) => x[0]) };
}));
const readHead = async (root) => ({
  ref: ((await root.getByTestId('heatmap-ref').first().textContent().catch(() => '')) ?? '').trim(),
  recurring: await root.getByTestId('lh-recurring').first().getAttribute('data-n').catch(() => null),
  pattern: nums((await root.getByTestId('lh-pattern').first().textContent().catch(() => '')) ?? ''),
  scale: await root.locator('[data-testid=lh-range]').evaluateAll((l) => l.map((e) => `${e.getAttribute('data-lo')} … ${e.getAttribute('data-hi')}`)),
});
/** The tooltip at bar `uid`'s column, a fraction `f` up the panel (layer 1 at the bottom). */
async function tipAt(page, root, uid, f, tipSel) {
  const cv = root.locator('[data-testid=lh-panel] canvas[data-bar-x]').first();
  const bx = await cv.boundingBox();
  const xs = JSON.parse((await cv.getAttribute('data-bar-x')) ?? '[]'), i = xs.findIndex((x) => x[0] === uid);
  if (!bx || i < 1 || i >= xs.length - 1) return '';
  const at = [uid, (xs[i][1] + xs[i + 1][1]) / 2]; // (the column's middle — its left edge is shared with the bar before)
  await page.mouse.move(2, 2); await page.waitForTimeout(150);
  await page.mouse.move(bx.x + at[1], bx.y + bx.height * (1 - f), { steps: 2 }); await page.waitForTimeout(900);
  return ((await page.locator(tipSel).first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
}
const layerOf = (t) => (t.match(/(\d+)\s*층/) ?? [])[1];

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollheat"]');
    const body = p.getByTestId('heat-body').first(); await body.getByTestId('lh-panel').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(6000);
    const model = await body.getAttribute('data-model'), rolls = await body.getAttribute('data-rolls');
    const a = { panels: await readPanels(body), head: await readHead(body) };
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.active)?.id ?? null).catch(() => null);
    // rc8: its own page of the heat map — the same model · rolls · data set
    const q = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    const [eq, product] = (model ?? '').split('|');
    await q.goto(`${BASE}/roll-chart?kind=layers&eq=${encodeURIComponent(eq)}&product=${encodeURIComponent(product)}&rolls=${encodeURIComponent(rolls ?? '')}${ds ? `&dataset=${ds}` : ''}&shell=old`, { waitUntil: 'networkidle' });
    await q.getByTestId('lh-panel').first().waitFor({ timeout: 120000 }); await q.waitForTimeout(6000);
    const qb = q.locator('body');
    const o = { panels: await readPanels(qb), head: await readHead(qb) };
    check(`the model (${model}) · two rolls (${rolls})`, !!model && (rolls ?? '').split(',').length === 2, { model, rolls });
    const key = (x) => x.map((s) => `${s.roll}|${s.rows}|${s.first}|${s.last}`);
    check(`panels: roll · rows · first · last — ${key(a.panels).join(' / ')} (rc8 ${key(o.panels).join(' / ')})`,
      a.panels.length >= 1 && JSON.stringify(key(a.panels)) === JSON.stringify(key(o.panels)), { a: key(a.panels), o: key(o.panels) });
    const bars = (x) => x.map((s) => s.bars.join(','));
    check(`the bars in order (${a.panels.map((s) => s.bars.length).join(' · ')} — rc8 ${o.panels.map((s) => s.bars.length).join(' · ')})`,
      a.panels.every((s) => s.bars.length > 5) && JSON.stringify(bars(a.panels)) === JSON.stringify(bars(o.panels)), null);
    check(`the colour scale's ends (${a.head.scale.join(' / ')} — p2 · p98 of every cell: a fingerprint of the cells) · the reference ("${a.head.ref}") · recurring layers (${a.head.recurring}) · the pattern's shares (${a.head.pattern}) — rc8 ("${o.head.ref}" · ${o.head.recurring} · ${o.head.pattern})`,
      !!a.head.ref && a.head.scale.length > 0 && !a.head.scale.some((x) => /null|undefined/.test(x)) && JSON.stringify(a.head) === JSON.stringify(o.head), { a: a.head, o: o.head });
    { // the tooltip's numbers at the same bar and layer: three bars × three heights · compared where both read the same layer
      const uids = a.panels[0].bars, picks = [uids[1], uids[Math.floor(uids.length / 2)], uids[uids.length - 2]];
      const pairs = [];
      const L = Number(a.panels[0].rows); // (a layer's middle: the same layer in both, whatever the canvas' height)
      for (const u of picks) for (const f of [0.2, 0.5, 0.8].map((x) => (Math.round(x * L) - 0.5) / L)) {
        const to = await tipAt(q, qb, u, f, '[data-testid=lh-tip]'), want = layerOf(to);
        let ta = await tipAt(p, body, u, f, '.core-tip'); // (the window's canvas is shorter — a pixel holds more than one layer: step to rc8's layer)
        for (let k = 1; k <= 8 && want && layerOf(ta) && layerOf(ta) !== want; k++) {
          const d = Number(want) - Number(layerOf(ta)), L2 = Number(a.panels[0].rows);
          ta = await tipAt(p, body, u, f + (Math.sign(d) * k * 0.5) / L2, '.core-tip');
        }
        if (want && layerOf(ta) === want) pairs.push([nums(ta), nums(to)]); else if (process.env.DEBUG) console.log('skip', f.toFixed(3), JSON.stringify(ta.slice(0, 90)), JSON.stringify(to.slice(0, 90)));
      }
      check(`tooltips at the same bar and layer — ${pairs.length} read · all the same numbers`, pairs.length >= 7 && pairs.every(([x, y]) => x === y), pairs.slice(0, 4));
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 900)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
