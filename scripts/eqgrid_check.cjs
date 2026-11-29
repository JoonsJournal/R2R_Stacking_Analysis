// 7단계 차례 1 걸음 3-4 (S7_차례1_걸음3_걸음0 §1 · §3 · review S7-19 §3): 현상 지도 A in the work build — every equipment of
// the data set picked (an equipment row, then Ctrl + A), the window opened from 설비 분석 › 보기:
//   ① the first drawing ≤ 1 s at 1920 (the ribbon click → the grid's data-ready — the first opening, which asks the server;
//      two more said — they read the result store)
//   ② the states counted (data-states) add up to rows × cols · some · zero · short all there on the synthetic set
//   ③ a row picked in the map is the map's (the explorer's pick unchanged) · a drag marks a region (data-region)
//   ④ the region's menu has 거르기 ▸ 이 설비들로 · 빼고 · narrowing to it ≤ 0.3 s (the menu click → fewer rows drawn) —
//      three times (undone between), the middle one · the explorer's slice says the equipment count
//   ⑤ no page error.
// Headless Chrome against a work build whose backend has the eqview routes (rc4 — e.g. preview 8057 → 8067) and a data
// set with its L1 labels done. Usage: NODE_PATH=frontend/node_modules node scripts/eqgrid_check.cjs <base url> [img dir]
const { chromium } = require('playwright');

const BASE = process.argv[2], OUT = process.argv[3];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    // every equipment: an equipment row, then Ctrl + A (the list is drawn in part — the count is the explorer foot's)
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.keyboard.press(`${MOD}+a`); await p.waitForTimeout(500);
    const picked = async () => Number(((await p.evaluate(() => document.body.innerText.match(/([\d,]+)개 선택/)?.[1] ?? '0'))).replace(/,/g, ''));
    const nEq = await picked();
    const g = p.locator('[data-testid=eqgrid]');
    const close = async () => { while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); } };
    const open = async () => {
      await close();
      await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
      const t0 = Date.now();
      await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
      await p.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 30000 });
      return (Date.now() - t0) / 1000;
    };
    // ① first drawing
    const first = [];
    for (let i = 0; i < 3; i++) first.push(await open());
    // (the first opening asks the server; the next two read the result store — so the first, not the middle, is judged)
    check(`① the first drawing ≤ 1 s at 1920 — ${nEq} equipment picked · first (asks) ${first[0].toFixed(2)} s · again (the store) ${first.slice(1).map((x) => x.toFixed(2)).join(' · ')} s`, nEq >= 2 && first[0] <= 1, first);
    // ② the states
    const rows = Number(await g.getAttribute('data-rows')), cols = Number(await g.getAttribute('data-cols'));
    const st = JSON.parse(await g.getAttribute('data-states'));
    const sum = st.none + st.pending + st.short + st.zero + st.some;
    check(`② the states add up to rows × cols (${rows} × ${cols} = ${sum}) · some ${st.some} · zero ${st.zero} · short ${st.short}`, sum === rows * cols && st.some > 0 && st.zero > 0 && st.short > 0, st);
    // ③ a row picked in the map is the map's · a drag marks a region
    const left = await p.locator('[data-testid=eqgrid-rows]').boundingBox(), [kx, ky] = (await g.getAttribute('data-k')).split('x').map(Number);
    const body = await g.boundingBox();
    await p.mouse.click(left.x + 20, left.y + ky / 2); await p.waitForTimeout(150);
    await p.keyboard.down(MOD); await p.mouse.click(left.x + 20, left.y + ky * 1.5); await p.keyboard.up(MOD); await p.waitForTimeout(150);
    const still = await picked();
    check(`③ two rows picked in the map (data-picked ${await g.getAttribute('data-picked')}) — the explorer's pick unchanged (${still} / ${nEq})`, (await g.getAttribute('data-picked')) === '2' && still === nEq);
    await p.mouse.move(body.x + kx / 2, body.y + ky / 2); await p.mouse.down();
    await p.mouse.move(body.x + kx * 2.5, body.y + ky * 3.5, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(200);
    const reg = await g.getAttribute('data-region');
    check(`③ a drag marks a region (data-region ${reg})`, reg === '4x3', reg);
    // ④ the region's menu · narrowing to it
    await p.mouse.click(body.x + kx * 1.5, body.y + ky * 1.5, { button: 'right' }); await p.waitForTimeout(300);
    await p.locator('[role=menu] [data-cmd="baro.filter"]').first().hover(); await p.waitForTimeout(250);
    const lines = await p.evaluate(() => [...document.querySelectorAll('[data-sub="baro.filter"] [data-cmd]')].map((e) => e.getAttribute('data-cmd')));
    check(`④ the region's menu: 거르기 ▸ ${lines.join(' · ')}`, lines.includes('baro.filter.eq') && lines.includes('baro.filter.eqOut'), lines);
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    const narrow = [];
    let slice = '';
    for (let i = 0; i < 3; i++) {
      await p.mouse.move(body.x + kx / 2, body.y + ky / 2); await p.mouse.down();
      await p.mouse.move(body.x + kx * 1.5, body.y + ky * 2.5, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(150);
      await p.mouse.click(body.x + kx / 2, body.y + ky * 1.5, { button: 'right' }); await p.waitForTimeout(250);
      await p.locator('[role=menu] [data-cmd="baro.filter"]').first().hover(); await p.waitForTimeout(250);
      const before = await g.getAttribute('data-rows');
      const t0 = Date.now();
      await p.locator('[data-sub="baro.filter"] [data-cmd="baro.filter.eq"]').first().click();
      await p.waitForFunction((n) => document.querySelector('[data-testid=eqgrid]')?.getAttribute('data-rows') !== n, before, { timeout: 15000 });
      narrow.push((Date.now() - t0) / 1000);
      slice = (await p.evaluate(() => (document.querySelector('.baro-slice, [data-testid=slice]')?.textContent ?? '').replace(/\s+/g, ' ')));
      if (i < 2) { await p.locator('.baro-slice [data-cmd="slice.clear.eq"]').first().click(); await p.waitForTimeout(300);
        await p.waitForFunction((n) => document.querySelector('[data-testid=eqgrid]')?.getAttribute('data-rows') === n, before, { timeout: 15000 }).catch(() => {}); }
    }
    check(`④ narrowing to the region ≤ 0.3 s — ${narrow.map((x) => x.toFixed(2)).join(' · ')} s (middle ${mid(narrow).toFixed(2)}) · rows ${await g.getAttribute('data-rows')} · slice "${slice.slice(0, 40)}"`,
      mid(narrow) <= 0.3 && (await g.getAttribute('data-rows')) === '3' && /설비 3/.test(slice), narrow);
    if (OUT) { await p.mouse.move(960, 10); await p.screenshot({ path: `${OUT}/S7_3_eqmap_d1920.png` });
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/S7_3_eqmap_d1366.png` }); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 6 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
