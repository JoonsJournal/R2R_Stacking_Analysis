// rc6 '성분 바탕' 걸음 2 뒤 절반 (걸음 0 §4-3): a Bar window on a representative bar says so under its head — '대표 bar — EQ ·
// 모델 · Bar (상관 r · n개 가운데)', the tooltip says why · [가장 다른 bar ▸] moves the window to that bar (a press in it) · the
// line goes with it · a bar that is no representative: no line · page errors 0. GROUP=EQ077|CM03 (one with a representative —
// the rep answer is asked for it). Needs a server whose bases are made (rc6 · partsbase.ON). Usage: [GROUP=…] node … <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], GROUP = process.env.GROUP || 'EQ077|CM03';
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
    const g = await p.evaluate(async (grp) => {
      const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
      return (await (await fetch(`/api/eqview/base/rep?dataset=${d}`)).json()).groups[grp];
    }, GROUP);
    if (!g?.bar) throw new Error(`no representative for ${GROUP} (${g?.why})`);
    const bar = g.bar.uid.split('|')[3], far = g.far?.uid ?? '';
    const roll = g.bar.roll ?? g.bar.uid.split('|')[2];
    await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().locator('.core-fold').click(); await p.waitForTimeout(600);
    const rollRow = p.locator('[role=treeitem][aria-level="4"]').filter({ hasText: String(roll).split('@')[0] }).first();
    await rollRow.click(); await p.waitForTimeout(400);
    await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barlayer"]').first().click();
    const body = p.getByTestId('barlayer-body').first(); await body.waitFor({ timeout: 60000 });
    await p.locator('.core-win:has([data-testid=barlayer-body]) .core-win-head').first().click();
    const uidNow = async () => (await body.getAttribute('data-uid')) ?? '';
    // a bar that is not the representative first: no line
    const other = (await uidNow()).split('|')[3];
    const line0 = await p.getByTestId('rep-line').count();
    for (let k = 0; k < 120 && (await uidNow()).split('|')[3] !== bar; k++) { await p.keyboard.press('PageDown'); await p.waitForTimeout(250); }
    await p.waitForTimeout(800);
    const line = p.getByTestId('rep-line').first();
    const text = (await line.innerText().catch(() => '')).replace(/\s+/g, ' ');
    const tip = (await line.locator('span[title]').first().getAttribute('title').catch(() => '')) ?? '';
    check(`a bar that is no representative (${other}): no line (${line0}) · on ${bar}: "${text.slice(0, 80)}" · tooltip "${tip.slice(0, 60)}"`,
      (other === bar || line0 === 0) && /대표 bar/.test(text) && text.includes(bar) && /상관 0\.\d\d/.test(text) && /고른 까닭/.test(tip), { other, line0, text, tip });
    if (OUT) { await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await shot(p, { path: `${OUT}/rc6_rep_head_d1920.png` }); }
    if (far) {
      await p.getByTestId('rep-far').first().click(); await p.waitForTimeout(2500);
      const u = await uidNow();
      check(`[가장 다른 bar ▸] → the window on ${far.split('|')[3]} (${u.split('|')[3]}) · the line gone (${await p.getByTestId('rep-line').count()})`, u === far && (await p.getByTestId('rep-line').count()) === 0, { u, far });
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length >= 1 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
