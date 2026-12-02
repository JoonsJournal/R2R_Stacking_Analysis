// 검토 S7-14 §2 (U-151 — rc8's ▶): the 3D window's '층 재생' — on its tool row and in its menu · pressed: the layers play from
// the one in use and the play head goes to the group's pointer (층 성분 follows — its data-hover moves) · pressed again: stopped (the pointer let go, nothing moves). Headless Chrome against a built app.
// Usage: NODE_PATH=frontend/node_modules node scripts/play_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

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
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(1200); await p.locator('[role=treeitem][aria-level="5"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
    for (const k of ['bar3d', 'barprof']) { await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(2500); }
    await p.waitForTimeout(2500); await p.mouse.move(5, 1060);
    const w3 = p.locator('.core-win:has([data-testid=bar3d-body])').first();
    const btn = w3.locator('.core-win-tools [data-cmd="bar3d.play"]');
    const prof = p.getByTestId('barprof-body').first();
    const hovers = async (n, ms) => { const out = []; for (let i = 0; i < n; i++) { out.push(await prof.getAttribute('data-hover')); await p.waitForTimeout(ms); } return out; };
    const h0 = await hovers(3, 300);
    await btn.click(); await p.mouse.move(5, 1060); await p.waitForTimeout(400);
    const h1 = await hovers(6, 400);
    const moving = new Set(h1.filter(Boolean)).size;
    check(`층 재생 pressed: the group's pointer moves in 층 성분 (${h1.join(' ')} — ${moving} layers) · before: none (${h0.join(' ')})`, moving >= 3 && h0.every((x) => !x), { h0, h1 });
    await btn.click(); await p.mouse.move(5, 1060); await p.waitForTimeout(800);
    const h2 = await hovers(4, 300);
    check(`pressed again: stopped (${h2.join(' ')}) — the pointer let go`, h2.every((x) => !x), h2);
    // the window's menu has it too (its own lines)
    const bb = await p.getByTestId('bar3d-body').first().boundingBox();
    await p.mouse.move(bb.x + 8, bb.y + bb.height - 8); await p.mouse.click(bb.x + 8, bb.y + bb.height - 8, { button: 'right' }); await p.waitForTimeout(500);
    const l = await menuLine(p, 'bar3d.play'); const inMenu = await l.count();
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    check(`the 3D's menu has 층 재생 (${inMenu})`, inMenu === 1, inMenu);
    // ── the gesture table ①: ↑ ↓ in the 3D (rc8's LayerControl keys) — the layer in use one up · Shift ten (층 성분 shows it) ──
    const b3 = await p.getByTestId('bar3d-body').first().boundingBox();
    await p.mouse.click(b3.x + b3.width * 0.5, b3.y + b3.height * 0.45); await p.waitForTimeout(500); await p.mouse.move(5, 1060);
    const k0 = Number(await prof.getAttribute('data-layer'));
    await p.keyboard.press('ArrowUp'); await p.waitForTimeout(400); const k1 = Number(await prof.getAttribute('data-layer'));
    await p.keyboard.press('Shift+ArrowUp'); await p.waitForTimeout(400); const k2 = Number(await prof.getAttribute('data-layer'));
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(400); const k3 = Number(await prof.getAttribute('data-layer'));
    check(`↑ ↓ in the 3D: ${k0} → ↑ ${k1} → Shift+↑ ${k2} → ↓ ${k3}`, k0 > 0 && k1 === k0 + 1 && k2 === k1 + 10 && k3 === k2 - 1, { k0, k1, k2, k3 });
    // ── S7-16 §2 ②: Q · E — a 90° turn (the view's front corners change · E then Q: back) ──
    const fr = () => p.getByTestId('bar3d-body').first().getAttribute('data-front');
    const f0 = await fr(); await p.keyboard.press('e'); await p.waitForTimeout(1500); const f1 = await fr(); await p.keyboard.press('q'); await p.waitForTimeout(1500); const f2 = await fr();
    check(`Q · E in the 3D: front ${f0} → E ${f1} → Q ${f2}`, !!f0 && f1 !== f0 && f2 === f0, { f0, f1, f2 });
    // ── S7-17 §1: two 3D windows — Q · E turn the pressed window alone (rc8 had one 3D; the request now names its window) ──
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.waitForTimeout(300);
    // (rc5 #1: the ribbon brings the open 3D forward — the second 3D is its 새 창으로 복제, taking a cell)
    await p.locator('section.core-win:has([data-testid=bar3d-body]) .core-win-name').first().click({ button: 'right' }); await p.waitForTimeout(150);
    await p.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click(); await p.waitForTimeout(4000);
    const bodies = p.getByTestId('bar3d-body'); const n3 = await bodies.count();
    const frs = async () => { const out = []; for (let i = 0; i < n3; i++) out.push(await bodies.nth(i).getAttribute('data-front')); return out; };
    const bA = await bodies.nth(0).boundingBox();
    await p.mouse.click(bA.x + bA.width * 0.5, bA.y + bA.height * 0.45); await p.waitForTimeout(500); await p.mouse.move(5, 1060);
    const g0 = await frs(); await p.keyboard.press('e'); await p.waitForTimeout(1500); const g1 = await frs(); await p.keyboard.press('q'); await p.waitForTimeout(1500); const g2 = await frs();
    check(`two 3D windows (${n3}): E in the first turns it alone — first ${g0[0]} → ${g1[0]} · second ${g0[1]} → ${g1[1]} · Q back (${g2.join(' | ')})`,
      n3 === 2 && !!g0[0] && !!g0[1] && g1[0] !== g0[0] && g1[1] === g0[1] && g2[0] === g0[0] && g2[1] === g0[1], { n3, g0, g1, g2 });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
