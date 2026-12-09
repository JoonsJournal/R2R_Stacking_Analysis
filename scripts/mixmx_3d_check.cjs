// 검토 S7-145 §1-5: the equipment-mixed roll matrix → a bar cell of another equipment · roll → the bar-level 3D window follows
// ('지금' = the clicked bar → 3D data-uid = it · its head names it). Path: a bar picked → 3D opened → two equipments picked →
// 롤 매트릭스 (two sections) → cells in both sections. A click that does not move '지금' (between bars) is not counted.
// Usage: NODE_PATH=frontend/node_modules node scripts/mixmx_3d_check.cjs <base>
const { chromium } = require('playwright');
const res = [];
const check = (name, ok, got) => { res.push(!!ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ` — ${JSON.stringify(got).slice(0, 300)}`}`); };
const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const errs = []; let p, b3;
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  const OTHERS = [['barlayer', 'barlayer-body'], ['barindex', 'barindex-body'], ['fpchart', 'fpchart-body'], ['barcause', 'barcause-body']];
  let withOthers = process.env.MX3D_OTHERS !== '0';
  const fresh = async (unreckoned = false) => { // (a fresh context for each path — the explorer's folds · windows as at the start)
    p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
    // (검토 S7-156 §2-2 '대표 셈 전 세트': the representatives' answer comes back empty — the app says '대표를 아직 셈하지 않음'; the data set is not touched)
    if (unreckoned) await p.route('**/api/eqview/base/rep?*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ groups: {}, version: 0 }) }));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    for (const l of [2, 3, 4]) { await row(l, 0).locator('.core-fold').click(); await p.waitForTimeout(500); }
    await row(5, 0).click(); await p.waitForTimeout(600);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.bar3d"]');
    b3 = p.getByTestId('bar3d-body'); await b3.first().waitFor({ timeout: 90000 }); await p.waitForTimeout(3000);
    // (§2-3: the other Bar windows opened with the bar picked (a Bar window opens on bars only — U-153) · they follow from here)
    if (withOthers) for (const [k] of OTHERS) { await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click(`.core-ribbon [data-cmd="open.${k}"]`); await p.waitForTimeout(1500); }
    if (withOthers) { await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(2500); }
  };
  await fresh(process.env.MX3D_PATH === 'unreckoned');
  console.log('3D opened on', await b3.first().getAttribute('data-uid'));
  const head = async () => (await p.locator('.core-win:has([data-testid=bar3d-body]) .core-win-head').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 90);
  const cells = async (sec, what) => { // (click cells of one section: '지금' moved → 3D data-uid = it)
    const mx = p.getByTestId('matrix-body'); let last = '', moved = 0;
    const g = await mx.getByTestId('mx-main').nth(sec).boundingBox();
    for (const [fx, fy] of [[0.2, 0.2], [0.6, 0.8], [0.35, 0.5]]) {
      await p.mouse.click(g.x + g.width * fx, g.y + g.height * fy); await p.waitForTimeout(3000);
      const st = (await p.locator('[data-area=status]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').match(/지금: (.*?) (되돌리기|✕)/)?.[1] ?? '';
      const full = st.split(' · ')[0], u3 = await b3.first().getAttribute('data-uid').catch(() => '');
      // ('지금' reads the whole id under a model · 'Bar 13 · R00101001' under a roll — then: the same bar and the head names the roll)
      const short = st.match(/^Bar (\d+) · (\S+)$/), h3 = await head();
      if (full.includes('|') && full !== last) { moved++; check(`${what}: 지금 ${full.split('|').filter((_, i) => i === 0 || i === 3).join(' ')} → 3D`, u3 === full, { full, u3, head: h3 }); }
      else if (short && st !== last) { moved++; check(`${what}: 지금 Bar${short[1]} ${short[2]} → 3D`, (u3 ?? '').split('|')[3] === `Bar${short[1]}` && h3.includes(short[2]) && !h3.includes('따르지 않음'), { st, u3, head: h3 }); }
      last = full.includes('|') ? full : st; if (process.env.MX3D_LOG) console.log(`  ${what} (${fx},${fy}) 지금 ${st} | 3D ${u3}`);
    }
    check(`${what}: a cell moved '지금' (${moved})`, moved >= 1, moved);
  };
  // (검토 S7-156 §2-2: the model path — a model whose 3D says '따르지 않음 — 대표 …' (two shapes · not reckoned), then the matrix's cells)
  const modelPath = async (tag, word) => {
    let held = '';
    for (let i = 0; i < 8 && !held; i++) {
      if (!(await row(3, i).count())) break;
      await row(3, i).click(); await p.waitForTimeout(1500);
      const h = await head(); if (h.includes('따르지 않음') && h.includes(word)) held = `${await row(3, i).innerText()} — ${h.split('따르지 않음')[1].slice(0, 40)}`.replace(/\s+/g, ' ');
    }
    check(`${tag}: a model held — ${held || '(none)'}`, !!held, held);
    if (!held) return;
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click(`[data-cmd="arrange.${withOthers ? 'tile' : 'side'}"]`); await p.waitForTimeout(3000); // (six windows: 바둑판)
    await p.getByTestId('matrix-body').getByTestId('mx-main').first().waitFor({ timeout: 120000 }).catch(async (e) => { if (process.env.MX3D_SHOT) await p.screenshot({ path: process.env.MX3D_SHOT }); throw e; }); await p.waitForTimeout(3000);
    await cells(0, `${tag} path`);
    // (§2-3: the other Bar windows behind the same gate — opened now, then one more cell: each draws that bar)
    if (withOthers) {
      const g = await p.getByTestId('matrix-body').getByTestId('mx-main').first().boundingBox();
      await p.mouse.click(g.x + g.width * 0.5, g.y + g.height * 0.3); await p.waitForTimeout(4000);
      const st = (await p.locator('[data-area=status]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').match(/지금: (.*?) (되돌리기|✕)/)?.[1] ?? '';
      const u3 = await b3.first().getAttribute('data-uid').catch(() => ''), bn = st.match(/Bar (\d+)/)?.[1]; // ('지금' long or short — the bar is 3D's)
      const full = (u3 ?? '').split('|')[3] === `Bar${bn}` ? u3 : st.split(' · ')[0];
      for (const [k, tid] of OTHERS) {
        const u = await p.getByTestId(tid).first().getAttribute('data-uid').catch(() => '(not open)');
        const h = (await p.locator(`.core-win:has([data-testid=${tid}]) .core-win-head`).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
        check(`${tag} · ${k}: 지금 ${full.split('|').filter((_, i) => i === 0 || i === 3).join(' ')} → ${k}`, full.includes('|') && u === full && !h.includes('따르지 않음'), { full, u, head: h.slice(0, 90) });
      }
    }
    // (§2-2 the roll path: a roll head pressed (the roll picked) → 3D says what it does · then the cells)
    const hb = await p.getByTestId('matrix-body').getByTestId('mx-head').first().boundingBox();
    await p.mouse.click(hb.x + hb.width * 0.5, hb.y + Math.min(hb.height * 0.3, 60)); await p.waitForTimeout(3000);
    const st = (await p.locator('[data-area=status]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    console.log(`${tag} · roll head pressed:`, st.slice(0, 60), '| 3D', await b3.first().getAttribute('data-uid').catch(() => ''), '|', await head());
    await cells(0, `${tag} · roll path`);
  };
  const want = process.env.MX3D_PATH ?? 'all';
  if (want === 'all' || want === 'model') { await modelPath('model', '두 갈래'); await p.context().close(); await fresh(true); }
  if (want === 'all' || want === 'unreckoned') { await modelPath('not reckoned', '아직 셈하지'); withOthers = false; await p.context().close(); await fresh(); }
  if (want !== 'all' && want !== 'eq') { check('no page error', errs.length === 0, errs); await b.close(); process.exit(res.every(Boolean) ? 0 : 1); }
  await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(2, 0).click(); await row(2, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(800);
  await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
  await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); await p.waitForTimeout(3000);
  const mx = p.getByTestId('matrix-body'); await mx.getByTestId('mx-main').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(3000);
  const n = await mx.getByTestId('mx-main').count(); console.log('sections', n, '3D now', await b3.first().getAttribute('data-uid').catch(() => '(gone)'));
  let last = '', other = 0;
  check(`two sections (${n})`, n >= 2, n);
  for (let k = 0; k < n; k++) {
    const g = await mx.getByTestId('mx-main').nth(k).boundingBox();
    for (const [fx, fy] of [[0.2, 0.2], [0.6, 0.8], [0.35, 0.5], [0.8, 0.2], [0.1, 0.9]]) {
      await p.mouse.click(g.x + g.width * fx, g.y + g.height * fy); await p.waitForTimeout(3000);
      const st = (await p.locator('[data-area=status]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').match(/지금: (.*?) (되돌리기|✕)/)?.[1] ?? '';
      const ms = await mx.getAttribute('data-sel').catch(() => '');
      const u3 = await b3.first().getAttribute('data-uid').catch(() => ''), full = st.split(' · ')[0];
      if (full.includes('|') && full !== last) { check(`section ${k}: 지금 ${full.split('|').filter((_, i) => i === 0 || i === 3).join(' ')} → 3D ${(u3 ?? '').split('|').filter((_, i) => i === 0 || i === 3).join(' ')}`, u3 === full, { full, u3 }); if (k === 1) other++; }
      last = full;
      console.log(`  section ${k} (${fx},${fy}) | mx ${ms} | 지금 ${st} | 3D ${await b3.first().getAttribute('data-uid').catch(() => '(gone)')} | head ${await head()}`);
    }
  }
  check(`a bar of the other equipment followed (${other})`, other >= 1, other);
  check('no page error', errs.length === 0, errs);
  await b.close();
  process.exit(res.every(Boolean) ? 0 : 1);
})();
