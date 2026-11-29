// Review S5-33 §4: rc8's drawings in 2판 windows know the dark theme — each window kind opened alone in the dark theme,
// its body's picture has no bright bands (light pixels — every channel > 200 — under 3 % of the body; the letters
// are far less). The picture is decoded in the page (no PNG module): a screenshot → an image → a canvas → its pixels.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/dark_canvas_check.cjs <base url> [kind …]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
const KINDS = process.argv.slice(3).length ? process.argv.slice(3)
  : ['fprun', 'rollmatrix', 'rolldatum', 'rollheat', 'rollanim', 'rolltrend', 'rollchain', 'rollpooled', 'rollmargin', 'rollstats', 'fpchart']; // (the FP 차트 last — it takes bars: the first roll's, through 넘기기)
const LIMIT = 0.03;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(800); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(400); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    for (const kind of KINDS) {
      if (kind === 'fpchart') { // (걸음 2-4: bars through 넘기기 — the two rolls let go first: a click inside the picked pair only moves the current one)
        await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(200);
        await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p); }
      while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(200); }
      const tab = await p.locator(`.core-ribbon-tabs [data-tab]`).evaluateAll((l) => l.map((e) => e.getAttribute('data-tab')));
      let opened = false;
      for (const t of ['tab.roll', ...tab]) { // (each kind's open button on one of the ribbon's tabs)
        await p.click(`.core-ribbon-tabs [data-tab="${t}"]`);
        const btn = p.locator(`.core-ribbon [data-cmd="open.${kind}"]`);
        if (await btn.count()) { await btn.first().click(); opened = true; break; }
      }
      if (!opened) { check(`${kind}: its open button on the ribbon`, false, null); continue; }
      await p.waitForTimeout(9000); await p.mouse.move(2, 2); await p.waitForTimeout(300);
      const body = p.locator('.core-win .core-win-body, .core-win > div:last-child').first();
      const shot = (await body.screenshot()).toString('base64');
      const share = await p.evaluate(async (src) => {
        const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) n++;
        return n / (d.length / 4);
      }, shot);
      check(`${kind} (dark): near-white ${(share * 100).toFixed(2)} % of the body (≤ ${LIMIT * 100} %)`, share <= LIMIT, share);
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
