// rc10 (U-187 · rc10_todo 차례 8 · 9): the Bar 원인 window's words became pictures — the detail pane's '결과' factor levels as
// bands (#28) · the rebased Datum's three grades as pills (#39). Each picture is compared with the same answer's numbers (data-*).
// Needs a DB-like data set (margins) — the big copy. Usage: node scripts/r10_bar_check.cjs <base> [outDir]   env: EQ
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || '';
const res = [], errors = [];
const small = [], floored = []; // (검토 S8-27b ②: the rc10 pictures' svg text never under 12 px — the field reads from afar)
const floor = async (loc, name) => { const got = await loc.first().evaluate((el) => [...el.querySelectorAll('svg text')].filter((x) => x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12)
  .map((x) => `${getComputedStyle(x).fontSize} '${(x.textContent || '').slice(0, 16)}'`)).catch(() => null); if (got) { floored.push(name); for (const g of got) small.push(`${name}: ${g}`); } };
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
      // ── #39 the rebased Datum: three grade pills (the answer's final grades) · the table behind 자세히
      { const mc = await p.evaluate(async ([u, d]) => (await (await fetch(`/api/bars/u/${encodeURIComponent(u)}/margin-cause?dataset=${d}`)).json()), [uid, ds]);
        const rb = mc.rebase ?? null, dx = body.getByTestId('cause-datum').first();
        if (!rb) check(`#39 rebase pills${tag}: the answer has no rebase — skipped`, (await body.getByTestId('rebase-pills').count()) === 0, null);
        else {
          await dx.scrollIntoViewIfNeeded();
          const std = rb[Object.keys(rb).find((k) => k !== 'mid' && k !== 'trend')];
          const want = { std, mid: rb.mid, trend: rb.trend };
          const g = await dx.evaluate((e) => { const box = e.closest('[data-testid=barcause-body]').getBoundingClientRect();
            return { pills: [...e.querySelectorAll('[data-testid=rebase-pill]')].map((x) => { const r = x.getBoundingClientRect(); return { base: x.getAttribute('data-base'), grade: x.getAttribute('data-grade'), margin: x.getAttribute('data-margin'), text: x.querySelector('b')?.textContent, cut: r.right > box.right + 1 || r.left < box.left - 1 }; }),
              table: !!e.querySelector('details[data-testid=rebase-more]:not([open]) table[data-testid=rebase]') }; });
          const ok = g.pills.length === 3 && g.pills.every((x) => { const w = want[x.base]; const wg = w?.status === 'no_layers' ? '' : (w?.final_grade ?? '');
            return x.grade === wg && x.text === (wg || '–') && (wg === '' || Math.abs(Number(x.margin) - Number(w.final_margin)) < 1e-6); });
          check(`#39 rebase pills${tag}: ${g.pills.map((x) => `${x.base} ${x.grade || '–'}`).join(' · ')} = the answer's final grades · table behind 자세히 ${g.table} · cut ${g.pills.filter((x) => x.cut).length}`, ok && g.table && !g.pills.some((x) => x.cut), { g, want });
          await floor(dx, '#39');
          if (OUT && vw === 1920) await shot(dx, { path: `${OUT}/R10_39_bar_rebase_pills_d1920.png` });
        }
      }
      { // (검토 S8-27b ②) the Datum cloud's legend · scale words (raised to 12 px): on screen · nothing over another
        const cl = body.getByTestId('datum-cloud');
        if (await cl.count()) { await cl.first().scrollIntoViewIfNeeded();
          const ov = await cl.first().evaluate((sv) => { const ts = [...sv.querySelectorAll('text')].filter((x) => x.getClientRects().length && !/^[✕◇]$/.test((x.textContent || '').trim())).map((x) => ({ t: (x.textContent || '').slice(0, 12), r: x.getBoundingClientRect() })), box = sv.getBoundingClientRect(), bad = [];
            for (let i = 0; i < ts.length; i++) { const a = ts[i].r; if (a.right > box.right + 1 || a.left < box.left - 1) bad.push(`${ts[i].t} out`); for (let j = i + 1; j < ts.length; j++) { const q = ts[j].r; if (a.left < q.right - 1 && q.left < a.right - 1 && a.top < q.bottom - 1 && q.top < a.bottom - 1) bad.push(`${ts[i].t} × ${ts[j].t}`); } }
            return { n: ts.length, bad }; });
          check(`cloud words${tag}: ${ov.n} words · overlap / out ${ov.bad.length}`, ov.bad.length === 0, ov.bad);
          await floor(cl, 'cloud'); if (OUT && vw === 1920) await shot(cl.first(), { path: `${OUT}/R10_bar_cloud_legend_d1920.png` }); }
      }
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
        await floor(fl, '#28');
        if (OUT && vw === 1920) await shot(fl, { path: `${OUT}/R10_28_bar_factor_bands_d1920.png` });
      }
      await ctx.close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check(`font floor 12 px: svg text in ${floored.length} pictures (${[...new Set(floored)].join(' · ')}) · under 12 px ${small.length}`, small.length === 0 && floored.length > 0, small.slice(0, 8));
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
