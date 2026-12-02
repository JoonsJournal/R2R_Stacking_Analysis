// 5단계 차례 3-가 걸음 14 (START_S5 §3 ③ — as cards_frame_check): the roll matrix window in four scenes (dark 1920 · the matrix
// with 롤 요약 and 롤 비교 · dark 1366 · the matrix and 롤 요약 · light 1920 · the matrix alone · dark 1920 · two matrices): the
// cells take all the width the row heads and the right column leave (head → cells ≤ 16 px · cells → the body's right ≤ 140 px
// — rc8's fixed columns; the share of the body's width reported) · the body reaches the matrix's last
// row and its notes (the body scrolls) · no inner buttons (− · + · 맞춤 · 선택 영역 확대 · 선택 해제) or rc8's help line ·
// no browser title in a window · the frame's tool row has the index · each body at least 320 × 220 · no 4xx · 5xx asked ·
// no page error.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_frame_check.cjs <base url> [photo dir]
const { chromium } = require('playwright');
const Win = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const [BASE, OUT] = process.argv.slice(2);
const SCENES = [
  { name: 'd1920_four', w: 1920, h: 1080, theme: 'dark', open: ['rollmatrix', 'rollsum', 'rollstats'] },
  { name: 'd1366_two', w: 1366, h: 768, theme: 'dark', open: ['rollmatrix', 'rollsum'] },
  { name: 'l1920_one', w: 1920, h: 1080, theme: 'light', open: ['rollmatrix'] },
  { name: 'd1920_twomx', w: 1920, h: 1080, theme: 'dark', open: ['rollmatrix', 'rollmatrix'] },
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
      await row(3, 0).click(); // (the model)
      const n = sc.open.length;
      await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click(`[data-cmd="arrange.${n >= 3 ? 'tile' : n === 2 ? 'side' : 'none'}"]`);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
      await Win.openSeq(p, sc.open); // (rc5 #1: a kind twice — the second is a copy of the first)
      await p.waitForTimeout(3000); await p.mouse.move(sc.w / 2, 8); await p.waitForTimeout(300);
      const m = await p.locator('.core-win:has([data-testid=matrix-body])').evaluateAll((ws) => ws.map((w) => {
        const body = w.querySelector('.core-win-body').getBoundingClientRect(), mx = w.querySelector('[data-testid=matrix-body]');
        const cells = mx.querySelector('[data-testid=mx-main]')?.getBoundingClientRect(), head = mx.querySelector('[data-testid=mx-head]')?.getBoundingClientRect();
        const btns = [...mx.querySelectorAll('button')].map((x) => (x.textContent ?? '').trim()).filter((t) => /^(−|\+|맞춤|선택 영역 확대|선택 해제)$/.test(t));
        const lab = mx.querySelector('.mx-proflab')?.getBoundingClientRect();
        return { narrow: mx.dataset.narrow, minis: mx.querySelectorAll('.mx-mini').length, capH: lab ? Math.round(lab.height) : null,
          share: cells ? Math.round((100 * cells.width) / body.width) : null, gapL: cells && head ? Math.round(cells.left - head.right) : null, gapR: cells ? Math.round(body.right - cells.right) : null, w: Math.round(body.width), h: Math.round(body.height),
          titles: mx.querySelectorAll('[title]').length, btns, help: /휠|드래그 = /.test(mx.textContent ?? ''),
          tools: [...w.querySelectorAll('.core-win-tools [data-cmd]')].map((x) => x.getAttribute('data-cmd')) };
      }));
      check(`${sc.name}: the cells take the width left (${m.map((x) => `${x.share} % · head → ${x.gapL} · → right ${x.gapR} px`).join(' | ')})`, m.length === sc.open.filter((k) => k === 'rollmatrix').length && m.every((x) => x.gapL != null && x.gapL <= 16 && x.gapR <= 140), m);
      // (a body's own title — the head width's handle — is the frame's tooltip when pointed at, never the browser's: S4-60 ㄱ)
      let adopted = true;
      const titled = p.locator('[data-testid=matrix-body] [title]').first();
      if (await titled.count()) {
        const h = await titled.elementHandle(); const words = await h.getAttribute('title');
        await h.hover(); await p.waitForTimeout(1100);
        const tip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '');
        adopted = !!words && tip.includes(words.slice(0, 6)) && (await h.getAttribute('title')) == null;
        await p.mouse.move(sc.w / 2, 8); await p.waitForTimeout(300);
      }
      check(`${sc.name}: no inner buttons (${m.map((x) => x.btns.length).join(' · ')}) · no help line (${m.map((x) => x.help).join(' · ')}) · a body's title is the frame's tooltip (${adopted ? 'taken' : 'left'})`, m.every((x) => x.btns.length === 0 && !x.help) && adopted, m);
      // 3-나 걸음 5 (review S5-5 ⑦ · S5-6): a window under 720 px — no minimap · the captions one line (their long words the tooltip)
      check(`${sc.name}: under 720 px narrow (${m.map((x) => `${x.w} px → ${x.narrow === '1' ? 'narrow' : 'wide'} · minimap ${x.minis} · captions ${x.capH} px`).join(' | ')})`,
        m.every((x) => (x.w < 720 ? x.narrow === '1' && x.minis === 0 && x.capH != null && x.capH <= 20 : x.narrow === '0' && x.minis === 1)), m.map((x) => [x.w, x.narrow, x.minis, x.capH]));
      check(`${sc.name}: the frame's tool row has the index (${m.map((x) => x.tools.length).join(' · ')})`, m.every((x) => x.tools.includes('opt.rollmatrix.metric')), m.map((x) => x.tools));
      check(`${sc.name}: each body at least 320 × 220 (${m.map((x) => `${x.w}×${x.h}`).join(' · ')})`, m.every((x) => x.w >= 320 && x.h >= 220), m.map((x) => [x.w, x.h]));
      { // the body reaches the matrix's last row and the notes under it (scrolled)
        const s = p.locator('.core-win:has([data-testid=matrix-body]) .core-win-body').first();
        await s.evaluate((e) => { const sc = [e, ...e.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(x).overflowY)); if (sc) sc.scrollTop = sc.scrollHeight; });
        await p.waitForTimeout(300);
        const last = await s.evaluate((e) => { const box = e.getBoundingClientRect(), l = e.querySelector('[data-testid=matrix-body]')?.lastElementChild?.getBoundingClientRect(); return l ? Math.round(l.bottom - box.bottom) : null; });
        check(`${sc.name}: the body reaches the matrix's last part (${last} px past the body's bottom)`, last != null && last <= 1, last);
      }
      check(`${sc.name}: no 4xx · 5xx asked (${bad.length})`, bad.length === 0, bad.slice(0, 4));
      if (OUT) await shot(p, { path: `${OUT}/S5_MX14_matrix_${sc.name}.png` });
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
