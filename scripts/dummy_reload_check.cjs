// U-133 (review S5-11 조건 2): a data set received before the dummy split is told so — the 2판's explorer root says it on its
// name, the old frame's data set switch shows the chip "더미 층 — 다시 불러오기" (its title the whole sentence). The server's
// `dummy_reload` is set here on the data set shown (route — the local data sets were all loaded before 11/25).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/dummy_reload_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    let marked = null;
    await ctx.route(/\/api\/datasets(\?|$)/, async (route) => {
      const r = await route.fetch(); const list = await r.json();
      const d = list.find((x) => x.default) ?? list[0]; marked = d.id; d.dummy_reload = true;
      await route.fulfill({ response: r, json: list });
    });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const r0 = p.locator('[role=treeitem][aria-level="1"]').first();
    const root = ((await r0.textContent()) ?? '').trim(), tip = (await r0.getAttribute('data-tip')) ?? '';
    check(`2판: the explorer's root says it ("${root.slice(0, 70)}" · its tooltip "${tip}")`, /더미 층 섞임/.test(root) && / · 더미 층 섞임$/.test(tip), { root, tip });
    const q = await ctx.newPage();
    q.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await q.goto(`${BASE}/roll?dataset=${marked}&shell=old`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1500);
    const chip = q.getByTestId('dummy-reload');
    const tx = ((await chip.textContent().catch(() => '')) ?? '').trim(), title = (await chip.getAttribute('title').catch(() => '')) ?? '';
    check(`old frame: the chip "${tx}" · its title says the whole sentence`, tx === '더미 층 — 다시 불러오기' && /다시 불러오면 더미가 빠집니다/.test(title), { tx, title });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
