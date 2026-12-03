// 5단계 차례 2 걸음 14 (START_S5 §3 ③ — as fpchart_frame_check): ③ cards' windows in four scenes (dark 1920 · the three + 롤
// 요약 again · dark 1366 · 프로파일 비교 + 롤 비교 · light 1920 · the three · dark 1920 · one 롤 비교): the chart cards' drawing
// share of their body (프로파일 비교 · 롤 비교 — ≥ 70 %) · 롤 요약 reaches its last card (the body scrolls) · no inner tool row ·
// no browser title in a window (the frame's tooltip) · the frame's tool row has the index · each body at least 320 × 220 ·
// no 4xx · 5xx asked · no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/cards_frame_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const Win = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const [BASE, OUT] = process.argv.slice(2);
const SCENES = [
  { name: 'd1920_four', w: 1920, h: 1080, theme: 'dark', open: ['rollsum', 'rollcmp', 'rollstats', 'rollsum'] },
  { name: 'd1366_two', w: 1366, h: 768, theme: 'dark', open: ['rollcmp', 'rollstats'] },
  { name: 'l1920_three', w: 1920, h: 1080, theme: 'light', open: ['rollsum', 'rollcmp', 'rollstats'] },
  { name: 'd1920_one', w: 1920, h: 1080, theme: 'dark', open: ['rollstats'] },
];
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
      await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] });
      const n = sc.open.length;
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click(`[data-cmd="arrange.${n >= 3 ? 'tile' : n === 2 ? 'side' : 'none'}"]`);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
      await Win.openSeq(p, sc.open); // (rc5 #1: a kind twice — the second is a copy of the first)
      await p.waitForTimeout(3000); await p.mouse.move(sc.w / 2, 8); await p.waitForTimeout(300);
      // (rc5 #4: 프로파일 비교 is a 2판 body now — rollcmp-body · its svg)
      const m = await p.locator('.core-win:has(.baro-cards-body), .core-win:has([data-testid=rollcmp-body])').evaluateAll((ws) => ws.map((w) => {
        const body = w.querySelector('.core-win-body').getBoundingClientRect(), card = w.querySelector('.baro-cards-body, [data-testid=rollcmp-body]');
        const kind = card.getAttribute('data-testid') === 'rollcmp-body' ? 'cmp' : card.getAttribute('data-testid').replace('cards-body-', '');
        const pic = card.querySelector('.recharts-surface, [data-testid=roll-stats] svg, [data-testid=rollcmp-svg]')?.getBoundingClientRect();
        return { kind, share: pic ? Math.round((100 * pic.height) / body.height) : null, w: Math.round(body.width), h: Math.round(body.height),
          titles: card.querySelectorAll('[title]').length, inner: card.querySelectorAll('.chart-tools').length,
          tools: [...w.querySelectorAll('.core-win-tools [data-cmd]')].map((x) => x.getAttribute('data-cmd')) };
      }));
      const charts = m.filter((x) => x.kind !== 'sum');
      check(`${sc.name}: the chart cards' drawing ${charts.map((x) => `${x.kind} ${x.share} %`).join(' · ')} of the body (≥ 70 %)`, charts.length > 0 && charts.every((x) => x.share >= 70), charts);
      // (a body's own title — e.g. 롤 요약's grade bar — is the frame's tooltip when pointed at, never the browser's: S4-60 ㄱ)
      let adopted = true;
      const titled = p.locator('.baro-cards-body [title]').first();
      if (await titled.count()) {
        const h = await titled.elementHandle(); const words = await h.getAttribute('title');
        await h.hover(); await p.waitForTimeout(1100);
        const tip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '');
        adopted = !!words && tip.includes(words.slice(0, 10)) && (await h.getAttribute('title')) == null;
        await p.mouse.move(sc.w / 2, 8); await p.waitForTimeout(300);
      }
      check(`${sc.name}: no inner tool row (${m.map((x) => x.inner).join(' · ')}) · a body's title is the frame's tooltip (${m.map((x) => x.titles).join(' · ')} titled · ${adopted ? 'taken' : 'left'})`, m.length === n && m.every((x) => x.inner === 0) && adopted, m);
      check(`${sc.name}: the frame's tool row has the index (${m.map((x) => x.tools.length).join(' · ')})`, m.every((x) => x.tools.includes('opt.rollsum.metric') || x.tools.includes('opt.rollcmp.metric') || x.tools.includes('opt.rollstats.metric')), m.map((x) => x.tools));
      check(`${sc.name}: each body at least 320 × 220 (${m.map((x) => `${x.w}×${x.h}`).join(' · ')})`, m.every((x) => x.w >= 320 && x.h >= 220), m.map((x) => [x.w, x.h]));
      if (sc.open.includes('rollsum')) { // (롤 요약: its last card reached — the body scrolls)
        const s = p.getByTestId('cards-body-sum').first();
        await s.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(300);
        const last = await s.evaluate((e) => { const box = e.getBoundingClientRect(), l = [...e.querySelectorAll('.panel > *')].pop()?.getBoundingClientRect(); return l ? Math.round(l.bottom - box.bottom) : null; });
        check(`${sc.name}: 롤 요약 reaches its last row (${last} px past the body's bottom)`, last != null && last <= 1, last);
      }
      check(`${sc.name}: no 4xx · 5xx asked (${bad.length})`, bad.length === 0, bad.slice(0, 4));
      if (OUT) await shot(p, { path: `${OUT}/S5_C14_cards_${sc.name}.png` });
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
