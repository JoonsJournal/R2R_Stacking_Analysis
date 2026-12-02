// 5단계 차례 1 걸음 14 (START_S5 §3 ③ — as the first exemplar's fprun_frame_check): ④ FP 차트 windows in four scenes (dark
// 1920 × 1080 · four windows · dark 1366 × 768 · two · light 1920 · four · dark 1920 · one): the share of each body's height
// that is the drawing (the two charts' svg — ≥ 70 %) · no empty band between the tool row and the drawing · no inner tool
// row · no browser title in the window (the frame's tooltip only) · the frame's tool row has the kind's buttons · each body
// at least the kind's smallest size (280 × 220) · no 4xx · 5xx asked · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fpchart_frame_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { rollToBars } = require('./lib/pickBars.cjs');

const [BASE, OUT] = process.argv.slice(2);
const SCENES = [
  { name: 'd1920_four', w: 1920, h: 1080, n: 4, theme: 'dark' },
  { name: 'd1366_two', w: 1366, h: 768, n: 2, theme: 'dark' },
  { name: 'l1920_four', w: 1920, h: 1080, n: 4, theme: 'light' },
  { name: 'd1920_one', w: 1920, h: 1080, n: 1, theme: 'dark' },
];
const TOOLS = ['opt.fpchart.cam', 'opt.fpchart.value', 'fpchart.full', 'fpchart.valueFit']; // (+ 표시 옵션 — in the row or its ⋯ list: UI_04 R-6)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    for (const sc of SCENES) {
      const p = await (await b.newContext({ viewport: { width: sc.w, height: sc.h } })).newPage();
      const bad = [];
      p.on('pageerror', (x) => errors.push(`${sc.name}: ${String(x).slice(0, 160)}`));
      p.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/')) bad.push(`${r.status()} ${r.url().split('?')[0]}`); });
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== sc.theme) { await p.click('.core-merged-right [data-cmd="theme"]'); await p.waitForTimeout(300); }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
      await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p); /* (걸음 2-4: bars through 넘기기) */ await p.click('.core-ribbon-tabs [data-tab="tab.home"]');
      await p.click(`[data-cmd="arrange.${sc.n === 4 ? 'tile' : sc.n === 2 ? 'side' : 'none'}"]`).catch(() => {});
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]');
      await W.openN(p, 'fpchart', sc.n); await p.waitForTimeout(500); // (rc5 #1: one, then 새 창으로 복제 — the ribbon brings an open one forward)
      const wins = p.locator('.core-win:has([data-testid=fpchart-body])');
      await wins.nth(sc.n - 1).locator('[data-testid=fp-chart-x]').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
      await p.mouse.move(sc.w / 2, 8); await p.waitForTimeout(300);
      const m = await wins.evaluateAll((ws) => ws.map((w) => {
        const body = w.querySelector('.core-win-body').getBoundingClientRect();
        const tools = w.querySelector('.core-win-tools')?.getBoundingClientRect();
        const svgs = [...w.querySelectorAll('[data-testid=fp-chart-x] svg, [data-testid=fp-chart-y] svg')].map((s) => s.getBoundingClientRect());
        const top = Math.min(...svgs.map((r) => r.top)), bottom = Math.max(...svgs.map((r) => r.bottom));
        return { share: Math.round((100 * (bottom - top)) / body.height), band: tools ? Math.round(top - tools.bottom) : null, w: Math.round(body.width), h: Math.round(body.height),
          inner: w.querySelectorAll('[data-testid=fp-tools]').length, titles: w.querySelectorAll('[data-testid=fpchart-body] [title]').length,
          tools: [...w.querySelectorAll('.core-win-tools [data-cmd]')].map((x) => x.getAttribute('data-cmd')) };
      }));
      check(`${sc.name}: the drawing is ${m.map((x) => `${x.share} %`).join(' · ')} of each body (≥ 70 %)`, m.length === sc.n && m.every((x) => x.share >= 70), m);
      check(`${sc.name}: no empty band over the drawing (${m.map((x) => x.band).join(' · ')} px)`, m.every((x) => x.band != null && x.band <= 24), m.map((x) => x.band));
      check(`${sc.name}: no inner tool row · no browser title (${m.map((x) => `${x.inner}/${x.titles}`).join(' · ')})`, m.every((x) => x.inner === 0 && x.titles === 0), m.map((x) => [x.inner, x.titles]));
      check(`${sc.name}: the frame's tool row has the kind's buttons (${TOOLS.length} + 표시 옵션 or ⋯)`, m.every((x) => TOOLS.every((k) => x.tools.includes(k)) && (x.tools.includes('fpchart.options') || x.tools.includes('win.toolsMore'))), m.map((x) => x.tools));
      if (sc.n === 1) { // (the tools past the tenth: in the ⋯ list — none dropped; 표시 옵션 from there opens the option tab)
        const w0 = wins.first();
        // (S7-10 §3 — one choice's values (전체 | 홀 | 짝) take one place: a wide window may need no ⋯ at all; then every tool
        //  is on the row and 표시 옵션 is pressed there)
        const hasMore = (await w0.locator('.core-win-tools [data-cmd="win.toolsMore"]').count()) > 0;
        let more = [];
        if (hasMore) {
          await w0.locator('.core-win-tools [data-cmd="win.toolsMore"]').click(); await p.waitForTimeout(300);
          more = await p.locator('[data-list="win.toolsMore"] [data-cmd]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
          await p.locator('[data-list="win.toolsMore"] [data-cmd="fpchart.options"]').click(); await p.waitForTimeout(500);
        } else { await w0.locator('.core-win-tools [data-cmd="fpchart.options"]').click(); await p.waitForTimeout(500); }
        const opts = await p.locator('[data-testid=detail-options]').count();
        const row0 = m[0].tools;
        check(`${sc.name}: ${hasMore ? `the ⋯ list (${more.join(' · ')})` : `no ⋯ — all on the row (${row0.length})`} · none dropped — 표시 옵션 opens the option tab (${opts})`,
          (hasMore ? more.includes('fpchart.options') : row0.includes('fpchart.options')) && TOOLS.every((k) => row0.includes(k) || more.includes(k)) && opts === 1, { more, row0, opts });
      }
      check(`${sc.name}: each body at least 280 × 220 (${m.map((x) => `${x.w}×${x.h}`).join(' · ')})`, m.every((x) => x.w >= 280 && x.h >= 220), m.map((x) => [x.w, x.h]));
      check(`${sc.name}: no 4xx · 5xx asked (${bad.length})`, bad.length === 0, bad.slice(0, 4));
      if (OUT) await shot(p, { path: `${OUT}/S5_14_fpchart_${sc.name}.png` });
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
