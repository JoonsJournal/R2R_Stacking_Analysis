// rc10 (U-187 · rc10_todo 차례 8 · 9): the Bar 원인 window's words became pictures — the detail pane's '결과' factor levels as
// bands (#28) · the rebased Datum's three grades as pills (#39). Each picture is compared with the same answer's numbers (data-*).
// Needs a DB-like data set (margins) — the big copy. Usage: node scripts/r10_bar_check.cjs <base> [outDir]   env: EQ
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || '';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const close = (a, b, e = 0.6) => Math.abs(Number(a) - Number(b)) <= e;

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const vw of [1920, 1366]) {
      const ctx = await b.newContext({ viewport: { width: vw, height: vw === 1920 ? 1065 : 768 }, colorScheme: 'dark' });
      await ctx.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.barcause', '0'); } catch { /* */ } }); // (rc8's CausePanel — the rebase table #39 lives there)
      const p = await ctx.newPage();
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
      await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p);
      await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barcause"]');
      const body = p.getByTestId('barcause-body').first(); await body.getByTestId('cause-panel').waitFor({ timeout: 90000 });
      await body.getByTestId('cause-conclusion').waitFor({ timeout: 90000 }).catch(() => {});
      const uid = await body.getAttribute('data-uid'), ds = await body.getAttribute('data-ds');
      const tag = `@${vw}`;
      // ── #28 the detail pane's '결과': factor levels as bands
      await p.locator('section.core-win.active .core-win-head').first().click({ position: { x: 50, y: 10 } }).catch(() => {});
      await p.keyboard.press('Control+.'); await p.waitForTimeout(400); if (!(await p.getByTestId('detail').count())) { await p.keyboard.press('Control+.'); await p.waitForTimeout(400); }
      await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(800);
      const fl = p.getByTestId('factor-levels').first(); await fl.waitFor({ timeout: 30000 });
      const api = await p.evaluate(async ([u, d]) => (await (await fetch(`/api/bars/u/${encodeURIComponent(u)}/factor-levels?dataset=${d}`)).json()), [uid, ds]);
      { const g = await fl.getByTestId('factor-bands').evaluate((e) => {
          const lo = Number(e.getAttribute('data-lo')), hi = Number(e.getAttribute('data-hi')), x0 = Number(e.getAttribute('data-x0')), w = Number(e.getAttribute('data-w'));
          const X = (v) => x0 + Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * w, cut = [];
          const rows = [...e.querySelectorAll('[data-testid=factor-band]')].map((s) => { const q = s.querySelector('[data-testid=factor-band-iqr]'), bd = s.querySelector('[data-testid=factor-band-bar]'), rl = s.querySelector('[data-testid=factor-band-roll]');
            return { key: s.getAttribute('data-key'), q25: s.getAttribute('data-q25'), q75: s.getAttribute('data-q75'), bar: Number(s.getAttribute('data-bar')), roll: s.getAttribute('data-roll'),
              iqr: q ? [Number(q.getAttribute('x')), Number(q.getAttribute('x')) + Number(q.getAttribute('width'))] : null, bx: Number(bd?.getAttribute('cx')), rx: rl ? Number(rl.getAttribute('data-cx')) : null,
              xq: [X(Number(s.getAttribute('data-q25'))), X(Number(s.getAttribute('data-q75')))], xb: X(Number(s.getAttribute('data-bar'))), xr: s.getAttribute('data-roll') === '' ? null : X(Number(s.getAttribute('data-roll'))) }; });
          const pane = e.closest('[role=tabpanel]')?.getBoundingClientRect() ?? document.body.getBoundingClientRect();
          for (const s of e.querySelectorAll('svg, span')) { const r = s.getBoundingClientRect(); if (r.width && (r.right > pane.right + 1 || r.left < pane.left - 1)) cut.push(s.tagName); }
          const names = [...e.children].filter((c) => c.tagName === 'SPAN' && c.title).map((c) => ({ t: c.title, cut: c.scrollWidth > c.clientWidth + 1 }));
          return { rows, cut, namesCut: names.filter((n) => n.cut).map((n) => n.t), table: !!e.parentElement.querySelector('details[data-testid=factor-levels-more]:not([open]) table') };
        });
        const ok = g.rows.length === api.factors.length && g.rows.every((r) => { const f = api.factors.find((x) => x.key === r.key);
          return f && close(r.bar, f.bar, 1e-6) && (f.q25 == null ? r.q25 === '' : close(r.q25, f.q25, 1e-6) && close(r.q75, f.q75, 1e-6) && close(r.iqr[0], r.xq[0]) && close(r.iqr[1], Math.max(r.xq[1], r.xq[0] + 1)))
            && close(r.bx, r.xb) && (api.roll_told && f.roll != null ? close(r.roll, f.roll, 1e-6) && close(r.rx, r.xr) : r.roll === '' && r.rx == null); });
        check(`#28 factor levels${tag}: ${g.rows.length} bands = factors ${api.factors.length} · band ends = q25 · q75 · ● = bar · ◇ = roll (the answer's) · table behind 자세히 ${g.table} · cut ${g.cut.length}`, ok && g.table && g.cut.length === 0, { rows: g.rows.slice(0, 2), cut: g.cut });
        if (g.namesCut.length) console.log(`     (names shortened with … — full on hover: ${g.namesCut.join(', ')})`);
        if (OUT && vw === 1920) await shot(fl, { path: `${OUT}/R10_28_bar_factor_bands_d1920.png` });
      }
      await ctx.close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
