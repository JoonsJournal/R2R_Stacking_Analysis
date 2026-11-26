// rc1 field F7 (review S5-14d §1): 정보 names the browser as a person names it — the old frame's (도움말 › 정보) and the 2판's
// (파일 › 정보) — "Chrome n" in Chrome, never "Safari" (a Chrome's agent ends in "Safari/537.36"; the site has no Mac).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/about_browser_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    await p.goto(`${BASE}/roll/EQ001?shell=new`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    await p.getByRole('navigation', { name: '리본 탭' }).getByRole('tab', { name: '도움말' }).click(); await p.waitForTimeout(200);
    await p.locator('.ns-ribbon [data-cmd="help.about"]').click(); await p.waitForTimeout(500);
    const old = ((await p.getByTestId('ns-panel').textContent()) ?? '').replace(/\s+/g, ' ');
    const oldB = /브라우저\s*([^화]+?)\s*화면/.exec(old)?.[1] ?? old.slice(0, 80);
    check(`the old frame's 정보: "${oldB}"`, /^Chrome \d/.test(oldB) && !/Safari/.test(old), old.slice(0, 200));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.help"]').catch(() => {}); await p.waitForTimeout(200);
    await p.locator('[data-cmd="baro.help.about"]').first().click(); await p.waitForTimeout(800);
    const nw = ((await p.getByTestId('panel-about').textContent()) ?? '').replace(/\s+/g, ' ');
    check(`the 2판's 정보: "${nw.slice(0, 120)}"`, /Chrome \d/.test(nw) && !/Safari|Mozilla/.test(nw), nw.slice(0, 200));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
