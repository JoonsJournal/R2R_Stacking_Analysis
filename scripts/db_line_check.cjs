// review S5-12 §2 · S5-7a ②: the old frame's ① DB screen says the site's name and the connection's state only — never the
// server's address · port · database · table (sites.yaml), in the line, its tooltip or an error. Connected: "연결됨 · ms ·
// SQL Server <version>"; a failure (routed — its raw text carrying the host and the database): "연결 실패 — <site> · <class>".
// Headless Chrome against a built app (the gate backend's test site). Usage: NODE_PATH=frontend/node_modules node scripts/db_line_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const sites = await (await fetch(`${BASE}/api/sites`)).json();
    const s = sites.sites.find((x) => x.id === sites.default) ?? sites.sites[0];
    const secret = [s.host, String(s.port), s.database, s.table, s.table.split('.').pop()].filter((x) => x && x.length > 2);
    const leak = async (p) => p.getByTestId('db-load').evaluate((root, words) => {
      const text = root.innerText + ' ' + [...root.querySelectorAll('[title],[data-tip],[aria-label]')].map((e) => `${e.getAttribute('title') ?? ''} ${e.getAttribute('data-tip') ?? ''} ${e.getAttribute('aria-label') ?? ''}`).join(' ');
      return words.filter((w) => text.includes(w));
    }, secret);
    for (const fail of [false, true]) {
      const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
      if (fail) await ctx.route(/\/api\/sites\/[^/]+\/status/, (route) => route.fulfill({ json: {
        ok: false, driver: null, latency_ms: null, server_version: null, encrypted: null, cached: false, checked_at: '2026-11-26T13:00:00',
        error: `연결 끊김 · 연결 테스트 · 2.0s — ${s.host}:${s.port} ${s.database} 에 닿지 않음`, error_info: { category: '연결 끊김', kind: 'connection' } } }));
      const p = await ctx.newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
      await p.goto(`${BASE}/data?shell=old`, { waitUntil: 'networkidle' });
      await p.getByTestId('db-load').waitFor({ timeout: 60000 });
      await p.waitForFunction(() => !/확인 중/.test(document.querySelector('[data-testid=db-status]')?.textContent ?? ''), null, { timeout: 60000 }); await p.waitForTimeout(500);
      const chip = ((await p.getByTestId('db-status').textContent()) ?? '').trim();
      const leaked = await leak(p);
      if (!fail) check(`connected: "${chip}" · no address · database · table on the screen (${leaked.join(' · ') || 'none'})`, /^● 연결됨 · [\d.]+ ms · SQL Server/.test(chip) && leaked.length === 0, { chip, leaked });
      else check(`a failure: "${chip}" · the raw text's address · database not shown (${leaked.join(' · ') || 'none'})`, chip.startsWith(`● 연결 실패 — ${s.name} · 연결 끊김`) && leaked.length === 0, { chip, leaked });
      await ctx.close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
