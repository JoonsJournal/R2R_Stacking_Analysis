// 5단계 차례 3-가 (S5_차례3가_걸음0_매트릭스.md): the roll matrix as a 2판 window — step by step.
// Steps 1 ~ 3: on the 롤 분석 tab (big — the 개요 group), off with its reason in the frame's tooltip until its body comes (U-46).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const btn = p.locator('.core-ribbon .core-rbtn[data-cmd="open.rollmatrix"]');
    const n = await btn.count(), off = n ? await btn.getAttribute('aria-disabled') : null;
    if (n) { await btn.hover(); await p.waitForTimeout(900); }
    const tip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '').trim();
    check(`steps 1 ~ 3: 롤 매트릭스 on the 롤 분석 tab (${n}) · off (${off}) · the reason ("${tip.slice(0, 40)}…")`, n === 1 && off === 'true' && tip.includes('옛 틀'), { n, off, tip });
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
