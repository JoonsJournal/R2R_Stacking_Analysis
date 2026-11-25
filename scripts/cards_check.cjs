// 5단계 차례 2 (S5_차례2_걸음0_Cards.md): ③'s cards as 2판 windows — 롤 요약 · 프로파일 비교 · 롤 비교 — step by step.
// Steps 1 ~ 3: the three on the 롤 분석 tab (the 개요 group, beside 롤 매트릭스), off with their reason in the frame's tooltip
// until their body comes (U-46).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/cards_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const IDS = ['rollsum', 'rollcmp', 'rollstats'];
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
    const got = [];
    for (const id of IDS) {
      const btn = p.locator(`.core-ribbon [data-cmd="open.${id}"]`).first();
      const n = await btn.count();
      if (!n) { got.push({ id, n }); continue; }
      const off = await btn.getAttribute('aria-disabled');
      await btn.hover(); await p.waitForTimeout(900);
      const tip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '').trim();
      got.push({ id, n, off, text: (await btn.textContent())?.trim(), tip: tip.slice(0, 60) });
      await p.mouse.move(960, 600); await p.waitForTimeout(200);
    }
    check(`steps 1 ~ 3: 롤 요약 · 프로파일 비교 · 롤 비교 on the 롤 분석 tab, off with the reason (${got.map((x) => `${x.text}${x.off === 'true' ? ' — off' : ''}`).join(' · ')})`,
      got.length === 3 && got.every((x) => x.n === 1 && x.off === 'true' && x.tip.includes('옛 틀')), got);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
