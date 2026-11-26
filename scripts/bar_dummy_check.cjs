// U-133 (review S5-5 Q7 · S5-11 §4): the old frame's ④ Bar screen says a dummy bar on its head — "더미 n 층 · 층 번호는 제품
// 층부터" (its title: the site's number = here + n) · a bar without dummies shows nothing (rc8's head as it was). The bar
// detail's `dummy` is set here (route — no local bar has dummies: the data sets were loaded before 11/25).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/bar_dummy_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const UID = 'EQ001|CM03|20261109T105233|Bar1|S1', DS = '5888e29e79';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    for (const n of [3, 0]) {
      const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
      await ctx.route(/\/api\/bars?(\/|\?)/, async (route) => {
        const r = await route.fetch(); const ct = r.headers()['content-type'] ?? '';
        if (!ct.includes('json')) return route.fulfill({ response: r });
        const j = await r.json(); if (j && typeof j === 'object' && 'uid' in j && 'layers' in j) j.dummy = n;
        await route.fulfill({ response: r, json: j });
      });
      const p = await ctx.newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
      await p.goto(`${BASE}/bar/u/${encodeURIComponent(UID)}?dataset=${DS}&shell=old`, { waitUntil: 'networkidle' });
      await p.getByTestId('bar-page').waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
      const chip = p.getByTestId('bar-dummy');
      const tx = ((await chip.textContent().catch(() => '')) ?? '').trim(), title = (await chip.getAttribute('title').catch(() => null)) ?? '';
      if (n) check(`dummy ${n}: the head says "${tx}" · its title the site's number`, tx === `더미 ${n} 층 · 층 번호는 제품 층부터` && title.includes(`여기 번호 + ${n}`), { tx, title });
      else check(`no dummy: nothing on the head (${await chip.count()})`, (await chip.count()) === 0, tx);
      await ctx.close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
