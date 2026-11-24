// 차례 5 — the second exemplar (④'s FP 차트 — V070_13c I · ARCH_요약 3장), grown with its steps. Steps 1 ~ 3: the kind is
// registered — its open command on the Bar 분석 tab (group 카메라), off with its reason until its body comes (U-46) · in
// the search · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fpchart_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.waitForTimeout(200);
    const open = p.locator('.core-ribbon [data-cmd="open.fpchart"]').first();
    const st = [await open.count(), await open.getAttribute('aria-disabled'), await open.getAttribute('data-tip-off'), (await open.textContent())?.trim()];
    check(`steps 1 ~ 3: 'FP 차트' on the Bar 분석 tab — off with its reason ("${st[2]}")`, st[0] === 1 && st[1] === 'true' && !!st[2] && st[3]?.includes('FP 차트'), st);
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
