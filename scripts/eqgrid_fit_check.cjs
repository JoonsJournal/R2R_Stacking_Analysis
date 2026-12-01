// 검토 S7-57e §2-1 (NOTE_1201c): rc8's grid [맞춤] and its size words — 설비 비교's tool row '맞춤' (back to the whole grid,
// zoom 1) · the head line '칸 w×h px'. Usage: node scripts/eqgrid_fit_check.cjs http://127.0.0.1:8057 [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8057', OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(700);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqcompare"]').first().click();
    const g = p.locator('[data-testid=eqgrid]'); await p.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 30000 });
    const k0 = await g.getAttribute('data-k'), head = (await p.locator('.core-win').first().innerText()).split('\n').slice(0, 8).join(' · ');
    const [kx, ky] = k0.split('x').map((x) => Math.round(Number(x)));
    check(`the head line says the cell "${head.match(/칸 [^ ·]+ px/)?.[0] ?? '—'}" (the grid's ${kx}×${ky})`, head.includes(`칸 ${kx}×${ky} px`), { head, k0 });
    const box = await g.boundingBox(); await p.mouse.move(box.x + 40, box.y + 40);
    await p.keyboard.down('Control'); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -200); await p.waitForTimeout(150); } await p.keyboard.up('Control'); await p.waitForTimeout(400);
    const z1 = await g.getAttribute('data-z');
    await p.locator('.core-win-tools [data-cmd="eqcompare.fit"]').first().click(); await p.waitForTimeout(500);
    const z2 = await g.getAttribute('data-z');
    if (OUT) await shot(p, { path: `${OUT}/S7_57e_eqcompare_fit_d1920.png` });
    check(`Ctrl + wheel zooms (z ${z1}) → tool row 맞춤 → z ${z2}`, Number(z1) > 1 && z2 === '1.00', { z1, z2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
