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
const floorAll = async (loc, name) => { const got = await loc.first().evaluate((el) => [...el.querySelectorAll('svg text, span, div, b, summary, i')].filter((x) => x.getClientRects().length && [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(x).fontSize) < 12)
  .map((x) => `${getComputedStyle(x).fontSize} '${(x.textContent || '').slice(0, 16)}'`)).catch(() => null); if (got) { floored.push(name); for (const g of got) small.push(`${name}: ${g}`); } }; // (rc10 차례 18 ~: the html words too)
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
      // ── #29 층 성분 '결과': the trend table's rows as bars on one layer strip (bars = rows · ends = k_start · k_end · colour = the
      // rail's by class · height = |margin_pp| on one scale) · the table under it · clicking a bar chooses that row
      { await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barprof"]').first().click();
        const pb = p.getByTestId('barprof-body').first(); await pb.locator('[data-testid=event-rail][data-on="1"]').waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(600);
        await pb.click({ position: { x: 30, y: 30 } }).catch(() => {});
        if (!(await p.getByTestId('detail').count())) { await p.keyboard.press('Control+.'); await p.waitForTimeout(400); }
        await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(800);
        const part = p.getByTestId('detail-part-result').first(); await part.locator('[data-testid=barprof-result]').waitFor({ timeout: 60000 });
        const puid = await pb.getAttribute('data-uid').catch(() => null) ?? uid, pds = await pb.getAttribute('data-ds').catch(() => null) ?? ds;
        const ans = await p.evaluate(async ([u, d]) => (await (await fetch(`/api/bars/u/${encodeURIComponent(u)}/results?dataset=${d}`)).json()), [puid, pds]);
        const want = (ans.segments ?? []).filter((x) => x.class !== 'flat').sort((a, b) => a.k_start - b.k_start || a.metric.localeCompare(b.metric));
        const g = await part.evaluate((el) => { const st = el.querySelector('[data-testid=trend-strip]'); if (!st) return null;
          const lo = Number(st.dataset.lo), hi = Number(st.dataset.hi), x0 = Number(st.dataset.x0), w = Number(st.dataset.w), mm = Number(st.dataset.mmax);
          const X = (k) => (hi > lo ? x0 + Math.max(0, Math.min(1, (k - lo) / (hi - lo))) * w : x0 + w / 2);
          const pane = (el.closest('[role=tabpanel]') ?? document.body).getBoundingClientRect(), cut = [];
          for (const s of st.querySelectorAll('svg, span')) { const r = s.getBoundingClientRect(); if (r.width && (r.right > pane.right + 1 || r.left < pane.left - 1)) cut.push(s.tagName); }
          const segs = [...st.querySelectorAll('[data-testid=trend-strip-seg]')].map((r) => ({ m: r.dataset.metric, a: Number(r.dataset.from), b: Number(r.dataset.to), cls: r.dataset.class, col: r.dataset.color, mp: r.dataset.margin, h: Number(r.dataset.h),
            x: Number(r.getAttribute('x')), xe: Number(r.getAttribute('x')) + Number(r.getAttribute('width')), xa: X(Number(r.dataset.from)), xb: Math.max(X(Number(r.dataset.from)) + 2, X(Number(r.dataset.to))) }));
          const below = !!(st.compareDocumentPosition(el.querySelector('[data-testid=trend-table]') ?? st) & Node.DOCUMENT_POSITION_FOLLOWING);
          return { segs, mm, cut, below, rows: el.querySelectorAll('[data-testid=trend-row]').length }; });
        if (!want.length) check(`#29 trend strip${tag}: no trend rows — no strip`, g === null, g);
        else {
          const COL = { up: '#C2410C', weak_up: '#C2410C', down: '#1F5FBF', weak_down: '#1F5FBF', jitter_up: '#9AA3AF' };
          const mm = want.reduce((a, x) => Math.max(a, x.margin_pp == null ? 0 : Math.abs(x.margin_pp)), 0);
          const ok = g && g.segs.length === want.length && g.rows === want.length && g.below && g.cut.length === 0 && close(g.mm, mm, 1e-9) && g.segs.every((x) => {
            const w = want.find((y) => y.metric === x.m && y.k_start === x.a); if (!w) return false;
            const h = w.margin_pp == null || !(mm > 0) ? 3 : 3 + Math.min(1, Math.abs(w.margin_pp) / mm) * 9;
            return x.b === w.k_end && x.cls === w.class && x.col === COL[w.class] && close(x.h, h, 0.01) && close(x.x, x.xa) && close(x.xe, x.xb); });
          // (a bar pressed → that row chosen in the table)
          let chose = null; if (ok) { await part.locator('[data-testid=trend-strip-seg]').first().click(); await p.waitForTimeout(500);
            chose = await part.locator('[data-testid=trend-row][data-chosen="1"]').getAttribute('data-metric').catch(() => null); await part.locator('[data-testid=trend-strip-seg]').first().click(); await p.waitForTimeout(300); }
          check(`#29 trend strip${tag}: bars ${g?.segs.length} = table rows ${want.length} · ends = k_start · k_end · colour = the rail's class · height = |margin_pp| ÷ ${mm.toFixed(2)} · table under it ${g?.below} · pressed → row ${chose} · cut ${g?.cut.length}`,
            ok && chose === g.segs[0].m, { g: g && { ...g, segs: g.segs.slice(0, 3) }, want: want.slice(0, 3) });
          await floorAll(part.getByTestId('trend-strip'), '#29');
          if (OUT && vw === 1920) await shot(part.getByTestId('trend-strip'), { path: `${OUT}/R10_29_barprof_trend_strip_d1920.png` });
        }
      }
      await ctx.close();
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check(`font floor 12 px: svg text in ${floored.length} pictures (${[...new Set(floored)].join(' · ')}) · under 12 px ${small.length}`, small.length === 0 && floored.length > 0, small.slice(0, 8));
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
