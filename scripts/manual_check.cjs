// 12/15 U-203 · U-84 (rc8): 도움말 › [설명서] — on · pressed → a browser tab with the manual's contents (frontend/public/manual —
// scripts/make_manual.py) · the groups · a chapter not ready '준비 중' with no link · a ready chapter opens · the heading search finds
// one of its headings and its link goes there · no page errors.
// Usage: node scripts/manual_check.cjs <base>
const { chromium } = require('playwright');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.help"]').catch(async () => { await p.locator('.core-ribbon-tabs [data-tab]', { hasText: '도움말' }).first().click(); });
    const btn = p.locator('.core-ribbon [data-cmd="baro.help.docs"]').first();
    const off = await btn.getAttribute('aria-disabled');
    check(`[설명서] on (aria-disabled ${off})`, off !== 'true', { off });
    const [tab] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), btn.click()]);
    tab.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await tab.waitForLoadState('networkidle');
    const groups = await tab.locator('section h2').allInnerTexts(), later = await tab.locator('li.later').count(), linksLater = await tab.locator('li.later a').count();
    check(`a tab: ${tab.url().replace(/^https?:\/\/[^/]+/, '')} · groups ${groups.join(' · ')} · '준비 중' ${later} (links in them ${linksLater})`, /manual\/index\.html$/.test(tab.url()) && groups.length >= 4 && linksLater === 0, { groups });
    const first = tab.locator('section li a').first();
    if (await first.count()) {
      const title = (await first.innerText()).trim(), href = await first.getAttribute('href');
      const ch = await (await ctx.newPage()).goto(new URL(href, tab.url()).href); const body = await ch.text();
      check(`a ready chapter '${title}' opens (${ch.status()}) · its headings ${(body.match(/<h[1-3] id=/g) || []).length}`, ch.status() === 200 && /<h[1-3] id=/.test(body), {});
      const h = (body.match(/<h[2-3] id="(h-\d+)"[^>]*>([^<]{3,30})/) || []);
      if (h[2]) { await tab.fill('#find', h[2].trim().slice(0, 8)); await tab.waitForTimeout(300); const hit = tab.locator('#hits a').first();
        check(`the search '${h[2].trim().slice(0, 8)}' → '${(await hit.innerText().catch(() => '')).trim().slice(0, 50)}' → #${h[1]}`, ((await hit.getAttribute('href')) || '').endsWith(`#${h[1]}`), {}); }
    } else check('a ready chapter — none yet', false, {});
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
