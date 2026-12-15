// 검토 S8-8 R-3 (field 12/15 — '구간 선택 확대' lost moving to 2판): the FP continuous chart · a span dragged → [⤢ 확대] at its end
// → the zoom is the span (data-zoom ⊂ the span's bars) · the span kept ① · the same zoom from Z ② · the quick menu ③ · the
// ribbon's 보기 ④ · [전체 보기] back ⑤. Then the sweep: the 2D charts that pick a span with the common navigation — per
// window: a drag → the button (됨) · none (구간 고름이 없음) — a table, said.
// Usage: node scripts/span_zoom_check.cjs <base>   (the big copy — a roll of the first equipment)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { menuLine } = require('./lib/menuLine.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const SWEEP = ['fpchart', 'rollcmp', 'rolloverlay', 'rollchain', 'rolltrend', 'barfpall', 'barprof', 'rolldatum', 'rollheat', 'eqcontrol', 'partcmp', 'eqtimeline'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await W.closeAll(p);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await p.waitForTimeout(200);
    await W.openN(p, 'fprun', 1);
    const body = p.locator('[data-testid=fprun-body]').first();
    await body.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2000);
    const root = body.getByTestId('fprun').first();
    const cv = async () => body.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    const pickSpan = async () => { const c = await cv(), y = c.y + c.height / 2; await p.mouse.move(c.x + c.width * 0.30, y); await p.mouse.down(); await p.mouse.move(c.x + c.width * 0.45, y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(900); return root.getAttribute('data-sel'); };
    const full = async () => { const c = await cv(); await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await p.keyboard.press('Home'); await p.waitForTimeout(1200); };
    const zoomNow = async () => root.getAttribute('data-zoom');
    // ①
    const sel1 = await pickSpan(), btn = p.getByTestId('span-zoom-btn');
    const shown = await btn.count();
    if (OUT && shown) { const { shot } = require('./shot_guard.cjs'); const c = await cv(), bb = await btn.first().boundingBox(); // (S8-9 §3: the button's place right after the drag)
      await shot(p, { path: `${OUT}/S8g_R3_span_zoom_btn.png`, clip: { x: Math.max(0, c.x - 40), y: Math.max(0, c.y - 60), width: Math.min(1900 - c.x, c.width + 80), height: Math.max(bb.y + bb.height, c.y + c.height) - c.y + 80 } }); }
    if (shown) await btn.first().click(); await p.waitForTimeout(1500);
    const z1 = await zoomNow(), selAfter = await root.getAttribute('data-sel');
    check(`① 끌어 고름(${sel1}) → [⤢ 확대] ${shown} → 확대 ${z1} · 고름 남음(${selAfter})`, shown === 1 && !!z1 && !!selAfter && (await btn.count()) === 0, { sel1, z1, selAfter });
    // ② Z
    await full(); const z0 = await zoomNow(); await pickSpan(); await p.keyboard.press('Escape').catch(() => {}); // (Esc: the button goes — and the span? it stays a press: see below)
    await pickSpan(); { const c = await cv(); await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2); } await p.keyboard.press('z'); await p.waitForTimeout(1500);
    const z2 = await zoomNow();
    check(`② 글쇠 Z → 확대 ${z2} (① 과 같음 · 전체 보기 ${z0 || '없음'})`, z2 === z1 && !z0, { z0, z1, z2 });
    // ③ the quick menu
    await full(); await pickSpan();
    { const c = await cv(); await p.mouse.click(c.x + c.width * 0.37, c.y + c.height / 2, { button: 'right' }); await p.waitForTimeout(400); }
    const ml = await menuLine(p, 'fprun.spanZoom'), mlN = await ml.count(), first = mlN ? await ml.evaluate((e) => { const items = [...(e.closest('[role=menu]') ?? e.parentElement).querySelectorAll('[role=menuitem]')]; return items.indexOf(e.closest('[role=menuitem]') ?? e); }) : -1;
    if (mlN) await ml.click(); await p.waitForTimeout(1500);
    const z3 = await zoomNow();
    check(`③ 오른쪽 클릭 메뉴 '고른 구간으로 확대'(${first + 1} 번째 줄) → 확대 ${z3}`, mlN > 0 && z3 === z1, { mlN, first, z3 });
    // ④ the ribbon › 보기
    await full(); await pickSpan();
    await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(300);
    const rb = p.locator('.core-ribbon [data-cmd="baro.span.zoom"]').first(), rbN = await rb.count();
    if (rbN) await rb.click(); await p.waitForTimeout(1500);
    const z4 = await zoomNow();
    check(`④ 리본 › 보기 '고른 구간으로 확대' → 확대 ${z4}`, rbN > 0 && z4 === z1, { rbN, z4 });
    // ⑤ back
    await full(); const z5 = await zoomNow();
    check(`⑤ 전체 보기(Home) → 확대 없음 '${z5}'`, !z5, { z5 });
    // the sweep
    const table = [];
    const openKind = async (k) => { // (the tab that has its ribbon button)
      for (const tab of ['tab.roll', 'tab.bar', 'tab.eq', 'tab.cause']) {
        await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`).catch(() => {}); await p.waitForTimeout(120);
        if (await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).count()) { await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click({ timeout: 3000 }); return true; }
      }
      return false;
    };
    const barKinds = new Set(['fpchart', 'barfpall', 'barprof']);
    const sweep = async (k) => {
      await W.closeAll(p).catch(() => {});
      let st = '열지 못함';
      try {
        if (!(await openKind(k))) return '리본에 없음';
        await p.waitForTimeout(4000);
        const wn = p.locator('section.core-win').last();
        // (S8-9 §2-1: the largest drawing, else the window's body — two answers only: 됨 · 구간 고름 없음)
        const el = await wn.evaluateHandle((w) => { const body = w.querySelector('.core-win-body') ?? w; const cs = [...body.querySelectorAll('canvas, svg')].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.width > 150 && x.r.height > 60).sort((a, c) => c.r.width * c.r.height - a.r.width * a.r.height); return cs[0]?.e ?? body; });
        const bb = await el.asElement()?.boundingBox();
        if (!bb) return '구간 고름이 없음';
        const y = bb.y + bb.height / 2; await p.mouse.move(bb.x + bb.width * 0.3, y); await p.mouse.down(); await p.mouse.move(bb.x + bb.width * 0.5, y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(700);
        if (!(await p.getByTestId('span-zoom-btn').count())) { // (a chart whose main axis is up — ④'s layers: the drag along it)
          const x = bb.x + bb.width / 2; await p.mouse.move(x, bb.y + bb.height * 0.3); await p.mouse.down(); await p.mouse.move(x, bb.y + bb.height * 0.6, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(700); }
        const n = await p.getByTestId('span-zoom-btn').count();
        if (n) { const before = await wn.innerHTML(); await p.getByTestId('span-zoom-btn').first().click(); await p.waitForTimeout(1500); st = (await wn.innerHTML()) !== before ? '됨' : '단추만(바뀜 없음)'; } else st = '구간 고름이 없음';
        await p.keyboard.press('Escape').catch(() => {});
      } catch (e) { st = `열지 못함(${String(e).slice(0, 40)})`; }
      return st;
    };
    const eqKinds = new Set(['eqcontrol', 'eqtimeline']);
    for (const k of SWEEP.filter((x) => !barKinds.has(x) && !eqKinds.has(x))) table.push([k, await sweep(k)]);
    await row(2, 0).click().catch(() => {}); await p.waitForTimeout(300); // (an equipment)
    for (const k of SWEEP.filter((x) => eqKinds.has(x))) table.push([k, await sweep(k)]);
    await row(4, 0).click().catch(() => {}); await p.waitForTimeout(300);
    await row(4, 0).locator('.core-fold').click().catch(() => {}); await p.waitForTimeout(400); await row(5, 0).click().catch(() => {}); await p.waitForTimeout(300); // (a bar)
    for (const k of SWEEP.filter((x) => barKinds.has(x))) table.push([k, await sweep(k)]);
    console.log('| 창 | 구간으로 확대 |\n|---|---|\n' + table.map(([k, s]) => `| ${k} | ${s} |`).join('\n'));
    check(`⑥ 훑기 ${table.length} 창 — 단추가 나오면 확대가 됨(${table.filter((x) => x[1] === '됨').length} 됨 · barprof 는 구간 = 범위)`, table.every((x) => x[1] === '됨' || x[1] === '구간 고름이 없음') && table.filter((x) => x[1] === '됨').length >= 6, table);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 6 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
