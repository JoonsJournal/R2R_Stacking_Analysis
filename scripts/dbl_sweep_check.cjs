// 검토 S8-8 R-1 (field 12/15 — the 3D view's double click opened no detail pane): every window kind × '두 번 클릭 → 상세 창'
// (U-43 · U-129). Per kind: the window opened on one bar (a roll · an equipment window reads up from it) · the detail pane
// closed · a double click on the window's largest drawing (else its body) → the pane open with a head (됨) · none (안 됨) — a
// table. ① the 3D view itself: 됨, and its camera kept (the picture's view mark the same). ② the Bar windows: all 됨 (U-129).
// Usage: node scripts/dbl_sweep_check.cjs <base>   (the big copy)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 500)}`); };
const KINDS = (process.env.KINDS || 'eqmap eqmapb eqcompare eqtimeline eqsummary eqcontrol eqrank eqcand relation partcmp causeflow eqlevels eqpareto eqfactors causean bar3d barindex barfpall baroverlap barprof barcause barconcl barlayer fpchart fprun rollsum rollcmp rollstats rollmatrix rollpooled rollmargin rolloverlay rollchain rolltrend rolldiag rolldatum rollheat rollanim whatif impact' /* (the equipment's first — opened before the roll · Bar windows move the group's current one) */).split(' ');
const BAR = new Set(['bar3d', 'barindex', 'barfpall', 'baroverlap', 'barprof', 'barcause', 'barconcl', 'barlayer', 'fpchart']);
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  const table = [];
  try {
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await W.closeAll(p);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    if (process.env.START === 'root') { await row(1, 0).click(); await p.waitForTimeout(400); } // (S8-9 §2-2: the data set picked — the grids that want two equipments or more open on it)
    else { await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(600); await row(5, 0).click(); await p.waitForTimeout(400); } // (one bar)
    const openKind = async (k) => {
      for (const tab of ['tab.bar', 'tab.roll', 'tab.eq', 'tab.cause']) {
        await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`).catch(() => {}); await p.waitForTimeout(100);
        const btn = p.locator(`.core-ribbon [data-cmd="open.${k}"]`);
        if (await btn.count()) { if (await btn.first().isDisabled().catch(() => false)) return 'off'; await btn.first().click({ timeout: 3000 }); return 'ok'; }
      }
      return 'none';
    };
    let cam3d = null;
    const one = async (k) => {
      await W.closeAll(p).catch(() => {});
      let st = '안 됨', head = '';
      try {
        const o = await openKind(k);
        if (o !== 'ok') return [k, o === 'off' ? '열 수 없음(이 단계)' : '리본에 없음', ''];
        await p.waitForTimeout(k === 'bar3d' ? 6000 : 4000);
        const wn = p.locator('section.core-win').last();
        if (await p.locator('[data-testid=detail]').count()) { await p.locator('[data-cmd="detail.close"]').first().click().catch(() => {}); await p.waitForTimeout(300); }
        const el = await wn.evaluateHandle((w) => { const body = w.querySelector('.core-win-body') ?? w; const cs = [...body.querySelectorAll('canvas, svg')].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.width > 150 && x.r.height > 80).sort((a, c) => c.r.width * c.r.height - a.r.width * a.r.height); return cs[0]?.e ?? body; });
        const bb = await el.asElement()?.boundingBox();
        if (!bb) return [k, '그림 없음', ''];
        const v0 = k === 'bar3d' ? await p.getByTestId('bar3d-body').first().getAttribute('data-face').catch(() => null) : null;
        await p.mouse.dblclick(bb.x + bb.width * 0.5, bb.y + bb.height * 0.5); await p.waitForTimeout(1500);
        const open = await p.locator('[data-testid=detail]').count();
        head = open ? ((await p.locator('[data-testid=detail-head]').first().textContent().catch(() => '')) ?? '').trim() : '';
        st = open && head ? '됨' : '안 됨';
        if (k === 'bar3d') cam3d = { v0, v1: await p.getByTestId('bar3d-body').first().getAttribute('data-face').catch(() => null), st, head };
      } catch (e) { st = `안 됨(${String(e).slice(0, 40)})`; }
      return [k, st, head.slice(0, 30)];
    };
    for (const k of KINDS) table.push(await one(k));
    // (the kinds a bar cannot open — an equipment's · a model's: picked at that level, then again)
    for (const lv of [[2, 0], [3, 0], [1, 0]]) {
      const left = table.filter((x) => x[1] === '열 수 없음(이 단계)').map((x) => x[0]);
      if (!left.length) break;
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200); // (a fresh page: the tree as at first)
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      await W.closeAll(p).catch(() => {});
      if (lv[0] >= 3) { await row(2, 0).locator('.core-fold').click().catch(() => {}); await p.waitForTimeout(300); }
      await row(lv[0], lv[1]).click().catch(() => {}); await p.waitForTimeout(500);
      for (const k of left) { const r = await one(k); if (r[1] !== '열 수 없음(이 단계)') table[table.findIndex((x) => x[0] === k)] = r; }
    }
    console.log('| 창 | 두 번 클릭 → 상세 창 | 머리 |\n|---|---|---|\n' + table.map(([k, s, h]) => `| ${k} | ${s} | ${h} |`).join('\n'));
    check(`① 3D 보기 — ${cam3d?.st} · 머리 '${cam3d?.head}' · 카메라 그대로(${cam3d?.v0} → ${cam3d?.v1})`, cam3d?.st === '됨' && cam3d.v0 === cam3d.v1, cam3d);
    const barRows = table.filter(([k]) => BAR.has(k));
    check(`② Bar 창 ${barRows.length} — 됨 ${barRows.filter((x) => x[1] === '됨').length}`, barRows.length > 0 && barRows.every((x) => x[1] === '됨'), barRows);
    console.log(`all: 됨 ${table.filter((x) => x[1] === '됨').length} / ${table.length}`);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit((process.env.KINDS ? table.every((x) => x[1] === '됨') : res.length === 2 && res.every((r) => r.ok)) && !errors.length ? 0 : 1); // (KINDS given: every one of them 됨)
})();
