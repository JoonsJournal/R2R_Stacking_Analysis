// rc5 #6 ③ (S9f 3 · rc8 BarView's play row): 3D 보기 — ① ▶ (층 재생) → the head says '재생 N층' ② at 300 층/초 the head runs further
// in a second than at 30 ③ ■ (멈춤 — the window's ribbon) → the play stops and the head's words go · page errors 0.
// Usage: node scripts/bar3d_play_check.cjs <base>
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const win = () => p.locator('section.core-win[data-kind=bar3d]').first();
  const playN = async () => Number(((await win().innerText()).match(/재생 (\d+)층/) ?? [])[1] ?? NaN);
  const speed = async (id) => { await p.locator('[role=tab][id=dtab-option]').first().click(); await p.waitForTimeout(400); await p.locator(`[data-testid=detail-options] [data-opt="speed.${id}"]`).first().click(); await p.waitForTimeout(400); };
  const play = async () => { await win().locator('[data-cmd="bar3d.play"]').first().click(); await p.waitForTimeout(150); };
  const stop = async () => { const tab = p.locator('.core-ribbon-tabs [data-tab="win.bar3d"]'); if (await tab.count()) { await tab.click(); await p.waitForTimeout(250); }
    await p.locator('.core-ribbon [data-cmd="bar3d.stop"]').first().click(); await p.waitForTimeout(600); }; // (■ — the window's ribbon tab)
  const runFor = async (ms) => { await play(); const a = await playN(); await p.waitForTimeout(ms); const z = await playN(); await stop(); return { a, z }; };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click();
    await p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 }); await p.waitForTimeout(1500);
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
    await play(); await p.waitForTimeout(800); const n1 = await playN();
    check(`① ▶ → the head says '재생 ${n1}층'`, Number.isFinite(n1), { n1, head: (await win().innerText()).slice(0, 120) });
    await stop(); await p.waitForTimeout(600);
    const gone = /재생 \d+층/.test(await win().innerText());
    check(`③ ■ (멈춤 — the window's ribbon) → the head's words go (${!gone})`, !gone, null);
    await speed('s30'); const slow = await runFor(1200);
    await speed('s300'); const fast = await runFor(1200);
    check(`② 30 층/초 → ${slow.a} … ${slow.z} · 300 층/초 → ${fast.a} … ${fast.z} — further at 300`, (fast.z - fast.a) > (slow.z - slow.a) * 2, { slow, fast });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
