// 5단계 차례 5 걸음 4 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10): 롤 경향 in a 2판 window. One 롤 경향 on 홈 and on 롤
// 분석 (the old-frame rows gone) · the model only → the period's first roll (Q4), its head says so, rc8's own buttons not drawn
// (the window's options instead) · the view from the tool row → the camera rows · two rolls beside the FP run chart in one
// group → the trend asked once for both (the frame's store — the same question) · a span left out ('뺌') → the group's
// condition (the chip here) and the trend under it asked once · a double click → the detail pane on that bar.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/trend_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2], OUT = process.argv[3]; // (OUT: the glyph picture — 검토 S7-121)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, ...(OUT ? { colorScheme: 'dark', deviceScaleFactor: 2 } : {}) }) /* (OUT: dark · 2 × — the glyph column's picture, 검토 S7-122) */).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = [];
    p.on('request', (r) => { const u = r.url(); if (/\/roll-trend\?/.test(u)) { const s = new URL(u).searchParams; asked.push(`${s.get('rolls')}|${s.get('exclude') ?? ''}`); } });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    // (rc8's rows' places — 홈 › 자주 쓰는 도구 · 롤 분석 › 층 흐름; 홈's 창 group lists every kind besides)
    const ones = [];
    for (const [tab, group] of [['tab.roll', '층 흐름']]) { // (S7-58 §4: 홈's '자주 쓰는 도구' group is gone — 롤 경향 lives on its tab)
      await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(200);
      ones.push((await p.locator('.core-ribbon-panel .core-group', { has: p.locator('.core-group-name', { hasText: group }) }).locator('[data-cmd]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), (e.textContent ?? '').trim()]))).filter(([, w]) => w === '롤 경향').map(([c]) => c).join(','));
    }
    check(`step 4: one 롤 경향 in 롤 분석 › 층 흐름 (${ones.join(' | ')}) — the old-frame rows gone`, ones.every((x) => x === 'open.rolltrend'), ones);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rolltrend"]');
    const body = p.getByTestId('trend-body'), win = p.locator('.core-win', { has: body });
    const head = async () => ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    await body.getByTestId('rt-rows').waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    const g = await body.evaluate((e) => ({ rolls: e.dataset.rolls, rows: e.querySelectorAll('[data-testid^=rt-row-]').length, own: e.querySelectorAll('[data-testid=rt-view-cams], [data-testid^=rt-out-], [data-testid=rt-show]').length }));
    check(`Q4: the model only — the period's first roll (${g.rolls}) · ${g.rows} rows · rc8's own buttons not drawn (${g.own}) · its head "${await head()}"`,
      g.rolls && !g.rolls.includes(',') && g.rows >= 8 && g.own === 0 && /^첫 롤 — 롤을 고르면 그 롤들/.test(await head()), g);
    { // 7-나 R3 (검토 S7-148 §2-2): the band of the same equipment × model's other rolls behind each row — or, under three, said
      await p.waitForFunction(() => !!document.querySelector('[data-testid=trend-body] [data-testid=rt-ref-band], [data-testid=trend-body] [data-testid=rt-ref-none]'), null, { timeout: 30000 }).catch(() => {});
      const rb = await body.evaluate((e) => ({ bands: e.querySelectorAll('[data-testid=rt-ref-band]').length, none: e.querySelector('[data-testid=rt-ref-none]')?.textContent ?? null,
        tip: e.querySelector('[data-testid=rt-ref-band] title')?.textContent ?? '', rows: e.querySelectorAll('[data-testid^=rt-row-]').length }));
      check(`R3 기준 띠: ${rb.bands} rows of ${rb.rows} with a band · "${(rb.none ?? rb.tip).slice(0, 70)}"`, rb.none ? /모자람\(\d+\)/.test(rb.none) : rb.bands >= 8 && /설비 × 모델의 보통 — 다른 롤 \d+ · bar \d+/.test(rb.tip), rb); }
    { // 걸음 7: rc8's tool row not drawn — the window's tool row has the tool · 전체 범위 · 값 맞춤 (the part answers them)
      const tools = await win.locator('.core-win-tools [data-cmd]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), e.getAttribute('aria-disabled')]));
      const has = (id) => tools.find(([c]) => c === id);
      const own = await body.locator('[data-testid=rolltrend-tool], [data-testid$=-hint]').count();
      await win.locator('.core-win-tools [data-cmd="opt.rolltrend.tool.pan"]').click(); await p.waitForTimeout(300);
      const pan = await win.locator('.core-win-tools [data-cmd="opt.rolltrend.tool.pan"]').getAttribute('aria-pressed');
      await win.locator('.core-win-tools [data-cmd="trend.full"]').click(); await p.waitForTimeout(300);
      await win.locator('.core-win-tools [data-cmd="opt.rolltrend.tool.select"]').click(); await p.waitForTimeout(300);
      check(`step 7: rc8's tool row not drawn (${own}) · the window's: tool · 전체 범위 · 값 맞춤 (disabled: ${['trend.full', 'trend.valueFit'].map((x) => has(x)?.[1] ?? 'no').join(' · ')}) · 이동 pressed (${pan})`,
        own === 0 && has('opt.rolltrend.tool.select') && has('trend.full') && has('trend.full')[1] !== 'true' && has('trend.valueFit') && has('trend.valueFit')[1] !== 'true' && pan === 'true', tools);
    }
    { // (U-191 · 그림 문자: in the modes view each mode row with a B glyph has it under its name — the camera view none)
      const gl = await body.evaluate((e) => ({ rows: [...e.querySelectorAll('[data-testid^=rt-row-]')].filter((x) => x.querySelector('[data-testid=rt-glyph]')).length, ks: [...e.querySelectorAll('[data-testid=rt-glyph]')].map((x) => x.dataset.k) }));
      if (OUT) { const { shot } = require('./shot_guard.cjs'); await shot(p, { path: `${OUT}/U191_rolltrend_glyph_d1920.png` });
        const r0 = await body.locator('[data-testid^=rt-row-]').first().boundingBox(), gs = await body.getByTestId('rt-glyph').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return r.bottom; }));
        if (r0 && gs.length) await shot(p, { path: `${OUT}/U191_rolltrend_glyph_x2.png`, clip: { x: r0.x, y: r0.y, width: 100, height: Math.max(...gs) - r0.y + 8 } }); }
      check(`그림 문자: 모드 줄의 그림 ${gl.rows} (${gl.ks.join(',')})`, gl.rows >= 4 && gl.ks.every((k) => ['Tx', 'Ty', 'Sx', 'Sy', 'rot', 'shear', 'Kx', 'Ky', 'Ax', 'By'].includes(k)), gl); }
    await win.locator('.core-win-tools [data-cmd="opt.rolltrend.view.cams"]').click(); await p.waitForTimeout(1500); // (two values — the tool row's segment)
    const cams = await body.evaluate((e) => [...e.querySelectorAll('[data-testid^=rt-row-]')].map((x) => x.getAttribute('aria-label')).slice(0, 3));
    check(`step 4: the view from the tool row — the camera rows (${cams.join(' · ')})`, (await body.getAttribute('data-view')) === 'cams' && !cams.includes('이동 MD'), cams);
    await win.locator('.core-win-tools [data-cmd="opt.rolltrend.view.modes"]').click(); await p.waitForTimeout(800);
    // two rolls · the FP run chart in the same group: the trend asked once for both
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click(); await p.waitForTimeout(300);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(500);
    await p.click('.core-ribbon [data-cmd="open.fprun"]');
    await body.locator('[data-testid=rt-rows]').waitFor({ timeout: 120000 }); await p.getByTestId('fprun-body').waitFor({ timeout: 120000 }); await p.waitForTimeout(6000);
    const two = (await body.getAttribute('data-rolls')) ?? '';
    const plain = asked.filter((x) => x === `${two}|`);
    check(`two rolls beside the FP run chart — the trend asked once for both (${plain.length} × /roll-trend?rolls=${two.split(',').length} rolls)`, two.split(',').length === 2 && plain.length === 1, asked);
    // a span left out ('뺌'): the group's condition — the chip here · the trend under it asked once
    const sv = await body.locator('[data-testid=rt-row-Tx]').boundingBox();
    await p.mouse.move(sv.x + sv.width * 0.35, sv.y + sv.height / 2); await p.mouse.down(); await p.mouse.move(sv.x + sv.width * 0.5, sv.y + sv.height / 2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
    await body.getByTestId('rt-span-drop').click(); await p.waitForTimeout(6000);
    const chip = ((await body.getByTestId('rt-cond').textContent().catch(() => '')) ?? '').trim();
    const cut = asked.filter((x) => x.startsWith(`${two}|`) && x.length > two.length + 1);
    check(`'뺌' — the group's condition ("${chip}") · the trend under it asked once (${cut.length})`, /뺌/.test(chip) && cut.length === 1, { chip, asked });
    // a double click — the detail pane on that bar
    const pt = await body.evaluate((e) => { for (const c of e.querySelectorAll('[data-testid=rt-row-Tx] [data-testid=rt-pt]')) { const r = c.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); if (top === c || c.contains(top)) return { x, y, uid: c.getAttribute('data-uid') }; } return null; });
    if (pt) { await p.mouse.dblclick(pt.x, pt.y); await p.waitForTimeout(1500); }
    const dp = (await p.locator('[data-testid=detail]').textContent().catch(() => '')) ?? '';
    const lab = pt ? `Bar${pt.uid.split('|')[3].replace(/^Bar/, '')}` : '';
    check(`step 9: a double click — the detail pane on ${lab} (${dp.includes(lab)}) · the page stays`, !!pt && dp.includes(lab) && !/\/bar\//.test(p.url()), { pt, dp: dp.slice(0, 120) });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
