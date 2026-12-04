// rc6 '성분 바탕' 걸음 4 (걸음 0 §4-3): 성분 비교's legend has [대표 bar ▸] for a group with a representative — its tooltip says
// which bar and why · pressed: the frame's quick menu for that bar (as [FP 연속 차트로 ▸]) · its Bar 분석 ▸ 3D 보기 → a 3D window
// on that bar (no new kind) · page errors 0. GROUP=EQ077|CM03. Needs a server whose bases are made. Usage: [GROUP=…] node … <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], GROUP = process.env.GROUP || 'EQ077|CM03';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const [eq, model] = GROUP.split('|');
    await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().click(); await p.waitForTimeout(500);
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.partcmp"]').first().click();
    await p.getByTestId('partcmp-legend').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    const btn = p.getByTestId('partcmp-rep').first();
    const uid = await btn.getAttribute('data-uid').catch(() => null), tip = (await btn.getAttribute('title').catch(() => '')) ?? '';
    check(`[대표 bar ▸] for ${GROUP} (${uid?.split('|')[3]}) · tooltip "${tip.slice(0, 60)}"`, !!uid && /공통 모양과의 상관 0\.\d\d/.test(tip), { uid, tip });
    await btn.click(); await p.waitForTimeout(600);
    const qm = p.locator('[data-testid=quick-menu]').first();
    await qm.locator('[role=menuitem]').filter({ hasText: /^Bar 분석/ }).first().hover(); await p.waitForTimeout(500);
    await p.locator('[data-cmd="open.bar3d"]:visible').first().click(); await p.waitForTimeout(5000);
    const d3 = (await W.wins(p)).find((x) => x.kind === 'bar3d');
    const head = d3 ? (await (await W.show(p, d3.id)).locator('.core-win-head').first().innerText()).replace(/\s+/g, ' ') : '';
    const bar = (uid ?? '').split('|')[3]?.replace(/^Bar/, 'Bar ');
    check(`pressed → the bar's quick menu › Bar 분석 › 3D 보기 → "${head.slice(0, 60)}"`, !!d3 && head.includes(bar), { head, bar });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
