// 12/15 S8-6a §2-5: 판 7 ⑤ '무엇부터 고칠까' in the 만약 보기 window (the big copy · the first equipment's first model):
// 1 no chip → the panel · its button (or a kept answer) · rows ≥ 1 (M4) · 8 a chip added → '가정이 바뀜' · no job · 3 [다시 셈] → the
// chip M1 180° line '0 — 등급 그대로' · 6 [+ 가정에 넣기] → a chip · no job · 2 a line = that assumption alone run by [계산] (C-or-worse
// now · after, six decimals) · 4 'bar n' where a line used other bars · 5 a bar pressed → that many bars picked · 7 opened again → no
// job (the file) · 9 1366 light — no overflow · page errors 0 · pictures (OUT).
// Usage: [EQ=EQ003] node scripts/whatif_first_check.cjs <base> [outDir]   (EQ003: its P1 · M4 lines move bars)
const { chromium } = require('playwright');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ003';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const shotOf = async (p, name) => { if (!OUT) return; const { shot } = require('./shot_guard.cjs'); if (process.env.RAW) await p.screenshot({ path: `${OUT}/${name}.png` }); else await shot(p, { path: `${OUT}/${name}.png` }); };
async function open(b, w, h, scheme) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme: scheme })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const posts = []; p.on('request', (r) => { if (r.method() === 'POST' && /\/assume\/(first|run|prepare)/.test(r.url())) posts.push(r.url().replace(/\?.*/, '')); });
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
  for (let i = 0; i < 2 && (await p.evaluate(() => document.documentElement.dataset.theme)) !== scheme; i++) { await p.click('[data-cmd="theme"]'); await p.waitForTimeout(500); }
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
  await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(400);
  await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
  await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.whatif"]').first().click();
  const body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
  return { p, body, posts };
}
const listed = (body) => body.getByTestId('wi7-f-list').waitFor({ timeout: 600000 });
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const { p, body, posts } = await open(b, 1920, 1200, 'dark');
    const panel = body.getByTestId('wi7-p5');
    // 1 — no chip
    const go = panel.getByTestId('wi7-f-go'), had = (await panel.getByTestId('wi7-f-list').count()) > 0;
    if (!had) { check(`1 no chip: the panel · its button '${(await go.innerText()).trim()}' · ${(await panel.getByTestId('wi7-f-est').innerText()).trim()} · nothing started (${posts.length})`, (await go.count()) === 1 && posts.length === 0, { posts }); await go.click(); }
    await listed(panel);
    { await p.waitForTimeout(800); await panel.scrollIntoViewIfNeeded(); await shotOf(p, 'S8g_wi7_first_fresh_dark_1920'); } // (S8-9 §3: reckoned · no result yet — a kept answer draws the same panel)
    const rows0 = panel.getByTestId('wi7-f-row'), kinds0 = await rows0.evaluateAll((xs) => xs.map((x) => `${x.dataset.kind}:${x.dataset.src}`));
    check(`1 rows ${kinds0.join(' · ')} (M4 there)${had ? ' — a kept answer' : ''}`, kinds0.some((k) => k.startsWith('M4:auto')), kinds0);
    { const g = await panel.evaluate((el) => { const pw = el.getBoundingClientRect().width, bs = [...el.querySelectorAll('[data-testid=wi7-f-bar]:not([data-zero])')].map((b) => b.getBoundingClientRect());
        return { h: bs.map((r) => Math.round(r.height)), wmax: bs.length ? Math.round(Math.max(...bs.map((r) => r.width)) / pw * 100) : null }; });
      check(`F-1 bars ${g.h.join(' · ')} px high · the longest ${g.wmax} % of the panel`, g.h.every((h) => h >= 16 && h <= 20) && g.wmax != null && g.wmax >= 35 && g.wmax <= 55, g); }
    const notes = await panel.getByTestId('wi7-f-note').evaluateAll((xs) => xs.map((x) => x.dataset.note));
    // 8 — a chip added → '가정이 바뀜' · no job
    const n8 = posts.length;
    await body.getByTestId('wi-m1').check(); await body.getByTestId('wi-m1-cam').selectOption('0'); await body.getByTestId('wi-m1-turn').selectOption('180'); await p.waitForTimeout(1500);
    const st = panel.getByTestId('wi7-f-stale'), stOn = (await st.count()) > 0;
    check(`8 chip M1 FP1 180° added → ${stOn ? "'가정이 바뀜 — [다시 셈]' · the old picture faint" : 'a kept answer for these chips'} · no job (${posts.length - n8})`, posts.length === n8 && (stOn || (await panel.getByTestId('wi7-f-list').getAttribute('data-key')) !== null), { stOn });
    // 3 — [다시 셈] → the M1 180° line '0 — 등급 그대로'
    if (stOn) { await panel.getByTestId('wi7-f-again').click(); await panel.getByTestId('wi7-f-stale').waitFor({ state: 'detached', timeout: 600000 }); await p.waitForTimeout(800); }
    const m1 = panel.locator('[data-testid=wi7-f-row][data-kind=M1]');
    check(`3 the chip's line (● ${await m1.locator('span', { hasText: '●' }).count()}) M1 180° → '${(await m1.getByTestId('wi7-f-zero').innerText().catch(() => '')).trim()}' (Δ ${await m1.getAttribute('data-d')})`,
      (await m1.count()) === 1 && (await m1.getByTestId('wi7-f-zero').count()) === 1 && (await m1.getAttribute('data-src')) === 'chip', {});
    // 4 — 'bar n' where a line used other bars
    const ns = await panel.getByTestId('wi7-f-row').evaluateAll((xs) => xs.map((x) => Number(x.dataset.n))), mid = [...ns].sort((a, c) => a - c)[Math.floor(ns.length / 2)];
    const want4 = ns.filter((n) => Math.abs(n - mid) / mid > 0.05).length;
    check(`4 bars used per line ${ns.join(' · ')} → 'bar n' on ${await panel.getByTestId('wi7-f-barn').count()} (want ${want4})`, (await panel.getByTestId('wi7-f-barn').count()) === want4, { ns });
    // 6 — [+ 가정에 넣기] on M4 → a chip · no job
    const m4 = panel.locator('[data-testid=wi7-f-row][data-kind=M4][data-src=auto]'), c4 = [await m4.getAttribute('data-c0'), await m4.getAttribute('data-c1'), await m4.getAttribute('data-b0'), await m4.getAttribute('data-b1')], chips0 = await body.getByTestId('wi7-chip').count(), n6 = posts.length;
    await m4.getByTestId('wi7-f-add').click(); await p.waitForTimeout(1200);
    check(`6 [+ 가정에 넣기] on M4 → chips ${chips0} → ${await body.getByTestId('wi7-chip').count()} · no job (${posts.length - n6}) · F-4 the M4 line's button gone (${await m4.getByTestId('wi7-f-add').count()})`, (await body.getByTestId('wi7-chip').count()) === chips0 + 1 && posts.length === n6 && (await m4.getByTestId('wi7-f-add').count()) === 0, {});
    // 2 — M4 alone by [계산] = the line
    await body.locator('[data-testid=wi7-chip][data-kind=M1] [data-testid=wi7-chip-x]').click(); await p.waitForTimeout(500);
    await body.getByTestId('whatif-go').click(); await body.getByTestId('whatif-head').waitFor({ timeout: 600000 }); await p.waitForTimeout(800);
    const ans = await p.evaluate(async () => { const k = document.querySelector('[data-testid=whatif-body]')?.getAttribute('data-key'); const ds = new URL(location.href).searchParams.get('dataset') || '';
      const roots = await (await fetch('/api/datasets')).json(); const root = ds || roots.find((d) => d.active)?.id || roots[0].id;
      if (!k) return null; const r = await (await fetch(`/api/assume/result?dataset=${root}&key=${k}`)).json(); return [...r.le_c, ...r.le_b]; });
    const same = ans && ans.every((v, i) => Number(v).toFixed(6) === Number(c4[i]).toFixed(6));
    check(`2 M4 alone by [계산]: C · B-or-worse now / after ${JSON.stringify(ans)} = the line [${c4.join(', ')}]`, !!same, { ans, c4 });
    await panel.scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await shotOf(p, 'S8g_wi7_first_result_dark_1920'); // (S8-9 §3: with a result — ⑤ beside ⑥, the head's band above)
    { const g = await body.evaluate((el) => { const r = (s) => el.querySelector(s)?.getBoundingClientRect(); const band = r('[data-testid=wi7-band]') || r('[data-testid=whatif-head]'), p5 = r('[data-testid=wi7-p5]'), p6 = r('[data-testid=wi7-p6]');
        return { below: !!(band && p5 && p5.top > band.bottom), beside: !!(p5 && p6 && Math.abs(p5.top - p6.top) < 4), w: p5 && Math.round(p5.width), w6: p6 && Math.round(p6.width) }; });
      check(`F-2 with a result: ⑤ below the head's band (${g.below}) · beside ⑥ (${g.beside} · ${g.w} / ${g.w6} px)`, g.below && (g.beside || !g.w6), g); }
    // 5 — a bar pressed (last on this page: the pick moves the window's target, as ② ③) → that many bars picked
    const withBars = panel.locator('[data-testid=wi7-f-row]:not([data-changed="0"])').first();
    if (await withBars.count()) { const nc = Number(await withBars.getAttribute('data-changed')), kd = await withBars.getAttribute('data-kind'); await withBars.getByTestId('wi7-f-bar').click(); // (the pick may move the window's target — read first) await p.waitForTimeout(1500);
      const foot = (await p.locator('text=/^선택 bar \\d+/').last().innerText().catch(() => '')).trim(), nb = Number((foot.match(/bar (\d+)/) || [])[1]);
      check(`5 a bar pressed (${kd} · changed ${nc}) → '${foot}'`, nb === Math.min(nc, 200), { foot, nc }); }
    else check('5 a bar pressed — no line changed a bar here', true, {});
    // 7 — opened again → the file, no job
    await p.context().close();
    const q = await open(b, 1366, 768, 'light');
    await q.body.getByTestId('wi7-p5').waitFor(); await q.p.waitForTimeout(2500);
    check(`7 opened again (the same chips — none) → drawn from the file · no job (${q.posts.length})`, (await q.body.getByTestId('wi7-f-list').count()) === 1 && q.posts.length === 0, { posts: q.posts });
    const geo = await q.p.evaluate(() => { const pn = document.querySelector('[data-testid=wi7-p5]').getBoundingClientRect(), bd = document.querySelector('[data-testid=whatif-body]');
      return { over: [...document.querySelectorAll('[data-testid=wi7-p5] *')].filter((e) => e.getBoundingClientRect().right > pn.right + 1).length, scroll: bd.scrollWidth > bd.clientWidth + 1, w: Math.round(pn.width) }; });
    check(`9 1366 light: the panel ${geo.w} px · nothing past it (${geo.over}) · no side scroll`, geo.over === 0 && !geo.scroll, geo);
    await q.body.getByTestId('wi7-p5').scrollIntoViewIfNeeded(); await shotOf(q.p, 'S8g_wi7_first_light_1366');
    console.log(`notes: ${notes.join(' · ') || '—'}`);
    await q.p.context().close();
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 9 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
