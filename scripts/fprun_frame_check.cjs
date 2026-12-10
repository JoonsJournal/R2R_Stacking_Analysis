// Stage 4 차례 4 걸음 11 (ARCH_05 6.9 ⑦ · review S4-16 §3 · S4-38 · S4-48): the FP 연속 차트 window with the tool row in
// the frame — in four scenes (dark 1920 × 1080 · four windows · dark 1366 × 768 · two · light 1920 · four · one window):
// the share of each window's body height that is the drawing (a canvas or the strips' svg over that line — ≥ 70 %) · the
// band between the tool row and the drawing (no empty band) · no inner tool row (the chart's own rows hidden) · no
// browser title left in the window (S4-48 — the frame's tooltip only) · the frame's tool row has the eight · step 12: the
// body scrolls to the rows below (a plain wheel) · a window narrower than its smallest width (1024 × 768 · four) keeps it and
// scrolls sideways · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_frame_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const [BASE, OUT] = process.argv.slice(2);
const SCENES = [
  { name: 'd1920_four', w: 1920, h: 1080, n: 4, theme: 'dark' },
  { name: 'd1366_two', w: 1366, h: 768, n: 2, theme: 'dark' },
  { name: 'l1920_four', w: 1920, h: 1080, n: 4, theme: 'light' },
  { name: 'd1920_one', w: 1920, h: 1080, n: 1, theme: 'dark' },
];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    for (const sc of SCENES) {
      const p = await (await b.newContext({ viewport: { width: sc.w, height: sc.h } })).newPage();
      p.on('pageerror', (x) => errors.push(`${sc.name}: ${String(x).slice(0, 160)}`));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
      await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const theme = await p.evaluate(() => document.documentElement.dataset.theme);
      if (theme !== sc.theme) { await p.click('.core-merged-right [data-cmd="theme"]'); await p.waitForTimeout(300); }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
      await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
      if (sc.n === 2) { await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]'); }
      if (sc.n === 4) { await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); }
      await W.openN(p, 'fprun', sc.n); // (rc5 #1: one, then 새 창으로 복제 — the ribbon brings an open one forward)
      const bodies = p.locator('[data-testid=fprun-body]');
      for (let i = 0; i < sc.n; i++) await bodies.nth(i).locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 60000 });
      await p.waitForTimeout(2500);
      await p.mouse.move(sc.w / 2, 8); await p.waitForTimeout(300);
      if (OUT) await shot(p, { path: `${OUT}/S4_11_${sc.name}.png` });
      const m = await p.evaluate(() => [...document.querySelectorAll('.core-win')].filter((w) => w.querySelector('[data-testid=fprun-body]')).map((w) => {
        const body = w.querySelector('.core-win-body').getBoundingClientRect();
        const tools = w.querySelector('.core-win-tools');
        const draws = [...w.querySelectorAll('[data-testid=fprun] canvas, [data-testid=fprun] svg')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 40 && r.height > 4);
        let drawn = 0;
        for (let y = Math.ceil(body.top); y < body.bottom; y++) if (draws.some((r) => r.top <= y && r.bottom > y)) drawn++;
        const first = draws.length ? Math.min(...draws.map((r) => r.top)) : null;
        // (U-202 · 검토 S7-163f §1-2: the turn buttons are the FP window's tool row — the band is measured below them)
        const top = Math.max(body.top, ...[...w.querySelectorAll('[data-testid=turn-bar], [data-testid=turn-head]')].map((e) => e.getBoundingClientRect().bottom));
        return {
          body: Math.round(body.height), drawn, share: body.height ? Math.round((drawn / body.height) * 1000) / 10 : 0,
          band: first != null ? Math.round(first - top) : null,
          tools: tools ? [...tools.querySelectorAll('[data-cmd]')].map((x) => x.dataset.cmd) : [],
          inner: w.querySelectorAll('[data-testid=fprun-tools], [data-testid=fprun-show], .chart-sel, [data-testid=fprun-info], [data-testid=fprun-bundle-all]').length,
          titles: w.querySelectorAll('[data-testid=fprun] [title]').length + w.querySelectorAll('[data-testid=fprun] svg title').length,
        };
      }));
      const minShare = Math.min(...m.map((x) => x.share));
      check(`${sc.name}: the drawing is ${m.map((x) => `${x.share} %`).join(' · ')} of each body (≥ 70 %)`, m.length === sc.n && minShare >= 70, m.map(({ tools, ...x }) => x));
      check(`${sc.name}: no empty band over the drawing (${m.map((x) => x.band).join(' · ')} px)`, m.every((x) => x.band != null && x.band <= 24), m.map((x) => x.band));
      const lines = await p.evaluate(() => [...document.querySelectorAll('.baro-fprun-body .fprun-label .muted')].slice(0, 8).map((e) => e.getClientRects().length));
      check(`${sc.name}: each row's value range on one line (S4-24 — ${lines.join(' · ')})`, lines.length > 0 && lines.every((n) => n === 1), lines);
      check(`${sc.name}: no inner tool row in the window`, m.every((x) => x.inner === 0), m.map((x) => ({ inner: x.inner, titles: x.titles })));
      if (sc.name === 'd1920_one') { // (S4-48 · S4-60 (ㄱ): the body's own titles become the frame's tooltip on the way — none stays a browser title)
        const els = await p.locator('[data-testid=fprun] [title]').elementHandles();
        const seen = [];
        for (const el of els.slice(0, 4)) {
          const words = await el.getAttribute('title'); if (!(await el.isVisible())) continue;
          await el.hover(); await p.waitForTimeout(1000);
          const tip = (await p.locator('.core-tip').textContent().catch(() => '')) ?? '';
          seen.push({ words: (words ?? '').slice(0, 20), tip: tip.slice(0, 20), left: await el.getAttribute('title') });
          await p.mouse.move(sc.w / 2, 8); await p.waitForTimeout(300);
        }
        check(`${sc.name}: S4-48 · S4-60 — the body's titles (${m[0].titles}) → the frame's tooltip on hover · no browser title left (${seen.length} hovered)`, seen.length >= 2 && seen.every((x) => x.left == null && x.tip.startsWith(x.words.slice(0, 8))), seen);
      }
      // (review S5-21a: + 가로축 on the row — the frame shows 10, so 옵션 goes to ⋯; it is also the head's ⋯ · the quick menu's 창 옵션)
      // (걸음 2-6: '옵션' keeps its place in the row — before the '⋯' (review S6-22 §3); before, it went behind '⋯'. So the last
      //  of the others — 값 맞춤 — goes behind '⋯' now: asked in NOW)
      check(`${sc.name}: the frame's tool row has the eight + 가로축 (${m[0]?.tools.length} buttons · 옵션 · 값 맞춤 in the row — 전체 | 홀 | 짝 one place: no ⋯)`, m.every((x) => ['opt.fprun.value', 'opt.fprun.parity', 'opt.fprun.xmode', /* (S7-57b: 전체 · 홀 · 짝 one button + its list) */ 'opt.fprun.tool.select', 'fprun.full', 'fprun.valueFit', 'fprun.options'].every((c) => x.tools.includes(c)) && !x.tools.includes('win.toolsMore')), m[0]?.tools);
      if (sc.name === 'd1366_two') { // (review S4-49: the tree's roll names are told apart at 1366 — cut in the middle)
        const names = await p.locator('[role=treeitem][aria-level="4"] .core-row-label').evaluateAll((e) => e.slice(0, 5).map((x) => [x.textContent, x.dataset.full ?? null]));
        check(`${sc.name}: the five rolls' names are told apart (${names.map((x) => x[0]).join(' · ')})`, names.length === 5 && new Set(names.map((x) => x[0])).size === 5 && names.some((x) => x[1]), names);
      }
      if (sc.name === 'd1366_two') { // (step 12: the body scrolls — the rows below the window are reached by the wheel)
        const body = p.locator('.core-win-body').first(); const bb = await body.boundingBox();
        await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.wheel(0, 600); await p.waitForTimeout(500);
        const top = await body.evaluate((e) => [e.scrollTop, e.scrollHeight, e.clientHeight]);
        check(`${sc.name}: a plain wheel over the chart scrolls the body to the rows below (scrollTop ${top[0]} of ${top[1] - top[2]})`, top[0] > 0, top);
      }
      // (review S4-22 §5: every window's body reaches its last row — scrolled to the end, the last row is in view)
      const ends = await p.evaluate(() => [...document.querySelectorAll('.core-win')].filter((w) => w.querySelector('[data-testid=fprun-body]')).map((w) => {
        const b = w.querySelector('.core-win-body'); b.scrollTop = b.scrollHeight;
        const box = b.getBoundingClientRect(), rows = [...w.querySelectorAll('[data-testid=fprun-chart]')];
        const last = rows[rows.length - 1]?.getBoundingClientRect();
        return { rows: rows.length, lastBottom: last ? Math.round(last.bottom) : null, bodyBottom: Math.round(box.bottom), lastTop: last ? Math.round(last.top) : null, bodyTop: Math.round(box.top) };
      }));
      check(`${sc.name}: each body reaches its last row (${ends.map((x) => x.rows).join(' · ')} rows — the last in view)`, ends.length === sc.n && ends.every((x) => x.rows > 0 && x.lastBottom <= x.bodyBottom + 1 && x.lastTop >= x.bodyTop - 1), ends);
      await p.context().close();
    }
    { // (step 12 — min: a window narrower than its smallest width scrolls sideways; the chart is not squeezed)
      const p = await (await b.newContext({ viewport: { width: 1024, height: 768 } })).newPage();
      p.on('pageerror', (x) => errors.push(`narrow: ${String(x).slice(0, 160)}`));
      await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
      await row(4, 0).click();
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]');
      await W.openN(p, 'fprun', 4);
      await p.locator('[data-testid=fprun-body] [data-testid=fprun-chart]').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(2500);
      const n = await p.evaluate(() => [...document.querySelectorAll('.core-win-body')].map((e) => ({ w: e.clientWidth, sw: e.scrollWidth, min: e.firstElementChild?.getBoundingClientRect().width | 0 })));
      check(`1024 × 768 · four windows: a body narrower than 420 (${n.map((x) => x.w).join(' · ')}) keeps 420 and scrolls sideways (${n.map((x) => x.sw).join(' · ')})`, n.length === 4 && n.every((x) => x.w < 420 && x.min >= 420 && x.sw >= 420), n);
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
