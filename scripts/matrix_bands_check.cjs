// 5단계 차례 3-나 걸음 3 (S5_차례3나_걸음0_묶음띠.md · review S5-6 §3): a mixed pick on one sheet — the roll matrix window
// with models of several equipments. Two models: two bands, both open (≤ 200 rolls), each its own question (two matrices
// drawn), the same column extent (data-axis), the second compact (no profile · minimap — the band in use has them), the
// colour range note gone once both are read. Many models (a name filter, a range picked — over 200 rolls): every band
// folded, no matrix asked; each folded strip one cell per roll; the head's "C 이하" = the explorer's shares of the model's
// rolls (gshare — the same numbers); opening one band asks one matrix. One model: the 3-가 body (no band).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_bands_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const open = async () => {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = []; p.on('request', (r) => { if (/\/matrix\?/.test(r.url())) asked.push(r.url()); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    return { p, asked };
  };
  const matrix = async (p) => {
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="layout.one"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    await p.getByTestId('matrix-body').waitFor({ timeout: 30000 }); await p.waitForTimeout(4000);
    return p.getByTestId('matrix-body');
  };
  try {
    { // two models of two equipments
      const { p, asked } = await open();
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await row(2, 1).locator('.core-fold').click(); await p.waitForTimeout(400);
      const ms = p.locator('[role=treeitem][aria-level="3"]');
      await ms.nth(0).click(); await ms.nth(1).click({ modifiers: ['Meta'] });
      const body = await matrix(p);
      const g = await body.evaluate((e) => ({ bands: e.dataset.bands, open: e.dataset.open,
        roots: [...e.querySelectorAll('[data-testid=matrix-band]')].map((x) => ({ axis: x.dataset.axis, compact: x.dataset.compact, mini: x.querySelectorAll('.mx-mini').length, main: x.querySelectorAll('[data-testid=mx-main]').length })),
        note: e.querySelector('[data-testid=mx-range-note]')?.textContent ?? null }));
      const models = new Set(asked.map((u) => new URL(u).searchParams.get('product') + '@' + new URL(u).pathname.split('/')[3]));
      check(`two models: two bands open, each drawn (${g.roots.map((x) => x.main).join(' · ')}) · asked for both models (${[...models].join(' · ')})`,
        g.bands === '2' && g.open === '2' && g.roots.length === 2 && g.roots.every((x) => x.main === 1) && models.size === 2, g);
      check(`two models: the same column extent (${g.roots.map((x) => x.axis).join(' · ')}) · the second compact, no minimap (${g.roots.map((x) => `${x.compact}/${x.mini}`).join(' · ')}) · the range note gone (${g.note})`,
        g.roots[0].axis && g.roots[0].axis === g.roots[1].axis && g.roots[0].compact === '0' && g.roots[1].compact === '1' && g.roots[1].mini === 0 && g.roots[0].mini === 1 && g.note === null, g);
      await p.context().close();
    }
    { // many models (over 200 rolls): folded
      const { p, asked } = await open();
      await p.getByPlaceholder('이름으로 거르기').fill('CM0'); await p.waitForTimeout(1500);
      const ms = p.locator('[role=treeitem][aria-level="3"]'); const nm = await ms.count();
      await ms.nth(0).click(); await ms.nth(nm - 1).click({ modifiers: ['Shift'] }); await p.waitForTimeout(800);
      const body = await matrix(p);
      const g = await body.evaluate((e) => ({ bands: Number(e.dataset.bands), open: e.dataset.open, folded: e.querySelectorAll('[data-testid=mx-band-folded]').length }));
      check(`many models (${g.bands} bands): every band folded (${g.folded}) · no matrix asked (${asked.length})`, g.bands > 10 && g.folded === g.bands && g.open === '0' && asked.length === 0, { ...g, asked: asked.length });
      // the first band's head: its rolls and "C 이하" = the explorer's numbers of that model
      const first = body.locator('[data-testid=mx-band]').first();
      const model = await first.getAttribute('data-model'), head = (await first.locator('[data-testid=mx-band-head]').textContent()) ?? '';
      const ds = await p.evaluate(() => new URL(location.href).searchParams.get('dataset')) ?? (await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => /rc8/.test(d.name))?.id));
      const tree = await p.evaluate(async (d) => (await fetch(`/api/explorer?dataset=${d}`)).json(), ds);
      const [eq, prod] = model.split('|');
      const rolls = tree.equipments.find((e) => e.equip === eq).products.find((x) => x.product === prod).rolls;
      const gs = rolls.map((r) => r.gshare).filter(Boolean);
      const le = gs.length ? Math.round((100 * gs.reduce((s, x) => s + x[2] + x[3] + x[4], 0)) / gs.length) : null;
      const cells = await first.locator('[data-testid=mx-band-folded] canvas').evaluate((c) => Math.round(parseFloat(c.style.width) / 12));
      check(`the first band's head "${head}" = the explorer's (롤 ${rolls.length} · C 이하 ${le} %) · its strip ${cells} cells`, head.includes(`롤 ${rolls.length}`) && (le == null || head.includes(`C 이하 ${le} %`)) && cells === rolls.length, { head, n: rolls.length, le, cells });
      await body.locator('[data-testid=mx-band]').nth(2).locator('.mx-band-fold').click(); await p.waitForTimeout(3000);
      const mains = await body.locator('[data-testid=mx-main]').count();
      check(`opening one band asks one matrix (${asked.length}) and draws it (${mains})`, asked.length === 1 && mains === 1, { asked: asked.length, mains });
      await p.context().close();
    }
    { // one model: the 3-가 body
      const { p } = await open();
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300);
      await p.locator('[role=treeitem][aria-level="3"]').first().click();
      const body = await matrix(p);
      const g = await body.evaluate((e) => ({ bands: e.querySelectorAll('[data-testid=mx-band]').length, main: e.querySelectorAll('[data-testid=mx-main]').length, period: e.querySelectorAll('[data-testid=period-brush]').length }));
      check(`one model: no band · the matrix and its period bar as 3-가 (${JSON.stringify(g)})`, g.bands === 0 && g.main === 1 && g.period === 1, g);
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
