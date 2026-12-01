// REVIEW_G6 조건 ② (rc3 앞): a Bar window sent to another browser tab — the 3D once. The quick menu's '새 탭으로'
// (win.toTab — structure test ②) on the 3D window: the new tab takes it (a live WebGL canvas there · the bar's layers),
// the first tab lets the slot go; the group's layer chosen in the first tab (a click on its FP run chart) reaches the moved
// 3D; the new tab closed — what the first tab has then (said, not judged: the frame's rule for a closed tab's windows).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/bar_tab_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  let after = null;
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    const p = await ctx.newPage();
    const watch = (pg, tag) => {
      pg.on('pageerror', (x) => errors.push(`${tag}: ${String(x).slice(0, 200)}`));
      pg.on('console', (m) => { if (m.type() === 'error' && !/status of 409/.test(m.text())) errors.push(`${tag} console: ${m.text().slice(0, 160)}`); });
    };
    watch(p, 'tab 1');
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click();
    const live = (pg) => pg.waitForFunction(() => { const e = document.querySelector('[data-testid=bar3d-body]'); const c = e?.querySelector('canvas'); return !!c && c.width > 10 && Number(e.getAttribute('data-layers') ?? 0) > 0; }, null, { timeout: 60000 });
    await live(p); await p.waitForTimeout(1200);
    const info = (pg) => pg.evaluate(() => { const e = document.querySelector('[data-testid=bar3d-body]'); if (!e) return null; return { uid: e.dataset.uid, layers: Number(e.dataset.layers), layer: e.dataset.layer ?? null, gl: [...e.querySelectorAll('canvas')].map((c) => { const g = c.getContext('webgl2') || c.getContext('webgl'); return !!g && !g.isContextLost(); }) }; });
    const i1 = await info(p);
    // the 3D window → a new tab: its quick menu's '새 탭으로 보내기' (win.toTab — 걸음 2-5: the Bar windows have the frame's
    // menu now; before, the line could not be reached from one and the tab was opened by its address)
    const w3 = p.locator('.core-win:has([data-testid=bar3d-body])').first();
    // (an empty place of the window — its middle is on a layer: that place's menu has no window lines)
    const hb = await w3.locator('[data-testid=bar3d-body]').first().boundingBox();
    await p.mouse.move(hb.x + 8, hb.y + hb.height - 8); await p.waitForTimeout(300);
    await p.mouse.click(hb.x + 8, hb.y + hb.height - 8, { button: 'right' }); await p.waitForTimeout(500);
    const line = await menuLine(p, 'win.toBrowserTab'); // (걸음 2-5 ②: under '창' when the menu is over twelve)
    check(`the 3D window's quick menu has '새 탭으로 보내기' (${await line.count()})`, (await line.count()) === 1, await p.locator('[data-testid=quick-menu] [data-cmd]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd'))));
    const [t2] = await Promise.all([ctx.waitForEvent('page'), line.first().click()]);
    await t2.waitForLoadState('domcontentloaded');
    watch(t2, 'tab 2');
    await t2.waitForLoadState('networkidle'); await live(t2); await t2.waitForTimeout(1500);
    const i2 = await info(t2);
    await p.bringToFront(); await p.waitForTimeout(800);
    const here = await p.locator('.core-win:has([data-testid=bar3d-body])').count();
    check(`the new tab takes it: a live WebGL canvas (${i2?.gl}) · the same bar (${i2?.uid?.split('|')[3]}) · ${i2?.layers} layers · the first tab let it go (${here} there)`,
      i2 && i2.gl.length === 1 && i2.gl[0] && i2.uid === i1.uid && i2.layers === i1.layers && here === 0, { i1, i2, here });
    // the group's layer chosen in the first tab: its FP run chart (a click picks a bar · layer — the group's selection)
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.fprun"]');
    const fp = p.getByTestId('fprun-body').first(); await fp.locator('[data-testid=fprun-chart] canvas').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
    const cv = await fp.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    // (judged as bar3d_check does — the moved 3D's own chosen layer: it changes after a click in the first tab, and again
    //  after a second click elsewhere — the FP chart's words carry no point line here)
    const layerAfter = async (was) => { let x = null; for (let i = 0; i < 40; i++) { await t2.waitForTimeout(250); x = await info(t2); if (x?.layer != null && x.layer !== was) break; } return x; };
    const l0 = (await info(t2))?.layer ?? null;
    await p.mouse.click(cv.x + cv.width * 0.02, cv.y + cv.height / 2); const i3 = await layerAfter(l0);
    await p.mouse.click(cv.x + cv.width * 0.6, cv.y + cv.height / 2); const i4 = await layerAfter(i3?.layer ?? null);
    check(`the group's layer from the first tab → the moved 3D: ${l0} → ${i3?.layer} (click 1) → ${i4?.layer} (click 2) · still live (${i4?.gl})`,
      i3?.layer != null && i3.layer !== l0 && i4?.layer != null && i4.layer !== i3.layer && i4.gl[0], { l0, i3, i4 });
    // the new tab closed: what the first tab has then
    await t2.close(); await p.waitForTimeout(2500);
    after = { bar3dHere: await p.locator('.core-win:has([data-testid=bar3d-body])').count(), wins: await p.locator('.core-win:not(.core-win-empty)').count(), say: ((await p.locator('.core-status, [role=status]').allInnerTexts()).join(' · ')).slice(0, 160) };
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got)}`}`);
  console.log(`after the new tab closed (said, not judged): ${JSON.stringify(after)}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 4))}` : ''}`);
  process.exit(res.length === 3 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
