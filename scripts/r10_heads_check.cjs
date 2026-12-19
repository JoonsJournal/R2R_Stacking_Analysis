// rc10 (U-187 · rc10_todo 차례 13 ~ 17 · 23 ~ 33): the results' heads — words became small pictures next to them: 설비 요약 '결과' effect
// bar (#8) · 관계 보기 '결과' state bar + a line per relation (#4) · the same bar on the body's head (#21) · Bar 지수 결론 layer strip (#30) · 롤 진단 머리 bars (#31). Each picture is compared with the same answer's numbers (data-*), at 1920 and 1366 (nothing cut).
// Needs a DB-like data set (margins) — the big copy. Usage: node scripts/r10_heads_check.cjs <base> [outDir]   env: EQ · ONLY (e.g. "8")
// 판 3 견줌 줄 (part G3): on a scene copy whose group has others — ONLY=G3 CMP_EQ=SCX33A [CMP_ROLLS=5] node scripts/r10_heads_check.cjs <scene base>
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || '';
const CMP_EQ = process.env.CMP_EQ || '', CMP_ROLLS = Number(process.env.CMP_ROLLS || 5); // (판 3 견줌 줄 — a scene's equipment · its rolls)
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), want = (n) => !ONLY.length || ONLY.includes(String(n));
const res = [], errors = [];
const small = [], floored = []; // (검토 S8-27b ②: the rc10 pictures' svg text never under 12 px — the field reads from afar)
const floor = async (loc, name) => { const got = await loc.first().evaluate((el) => [...el.querySelectorAll('svg text')].filter((x) => x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12)
  .map((x) => `${getComputedStyle(x).fontSize} '${(x.textContent || '').slice(0, 16)}'`)).catch(() => null); if (got) { floored.push(name); for (const g of got) small.push(`${name}: ${g}`); } };
const check = (name, ok, detail) => { res.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const close = (a, b, e = 0.6) => Math.abs(Number(a) - Number(b)) <= e;
const floorAll = async (loc, name) => { const got = await loc.first().evaluate((el) => [...el.querySelectorAll('svg text, span, div, b, summary, i')].filter((x) => x.getClientRects().length && [...x.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(x).fontSize) < 12)
  .map((x) => `${getComputedStyle(x).fontSize} '${(x.textContent || '').slice(0, 16)}'`)).catch(() => null); if (got) { floored.push(name); for (const g of got) small.push(`${name}: ${g}`); } }; // (rc10 차례 18 ~: the html words of the picture too)
const cutIn = (el) => { const pane = (el.closest('[role=tabpanel]') ?? document.body).getBoundingClientRect(), out = [];
  for (const s of el.querySelectorAll('svg, span, b')) { const r = s.getBoundingClientRect(); if (r.width && (r.right > pane.right + 1 || r.left < pane.left - 1)) out.push(s.tagName); }
  return out; };

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const vw of [1920, 1366]) {
      const ctx = await b.newContext({ viewport: { width: vw, height: vw === 1920 ? 1065 : 768 }, colorScheme: 'dark' });
      await ctx.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.diag', '0'); } catch { /* */ } }); // (#31: rc8's panel — the one page D1 stays off)
      const p = await ctx.newPage(), tag = `@${vw}`;
      let diagAns = null; p.on('response', async (r) => { if (/\/roll-diagnosis\?/.test(r.url()) && r.status() === 200) diagAns = await r.json().catch(() => diagAns); });
      p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      const eqAns = {}; p.on('response', async (r) => { const m = r.url().match(/\/eqview\/(map|control|candidates|pareto|profiles|levels|flowmany|records|rollmarks|parts|impact(?=\?))\b/); if (m && r.status() === 200 && !/piece=split/.test(r.url())) eqAns[m[1]] = await r.json().catch(() => eqAns[m[1]]); }); // (차례 23 ~: the equipment windows' answers)
      p.on('response', async (r) => { if (/\/eqview\/(map\?kind=B|quality\?)/.test(r.url()) && !/piece=split/.test(r.url()) && r.status() === 200) eqAns.grid = await r.json().catch(() => eqAns.grid); }); // (#20: the grid's answer — map B · quality)
      await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
      await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
      if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
      const unfold = async (loc) => { if ((await loc.getAttribute('aria-expanded')) !== 'true') { await loc.locator('.core-fold').click(); await p.waitForTimeout(400); } }; // (the tree keeps its folds over a reload)
      const fresh = async () => { await W.closeAll(p).catch(() => {}); await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200); // (each part from a fresh page — the tree's folds as at first)
        if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
        if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
        if (!(await p.locator('[role=treeitem][aria-level="2"]').count())) { await p.locator('[role=treeitem][aria-level="1"]').first().locator('.core-fold').click(); await p.waitForTimeout(500); } }; // (a part before may leave the root folded)
      const detail = async () => { if (!(await p.locator('[role=tab][id=dtab-result]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(600); }
        await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(900); };
      // ── #8 설비 요약 '결과': the effect as one interval bar (● = effect · line = ci_lo ~ ci_hi · a tick at 0)
      if (want(8)) {
        await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(300);
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
        await p.getByTestId('eqsummary-body').waitFor({ timeout: 60000 }); await detail();
        const rs = p.getByTestId('eqsummary-result').first(); await rs.waitFor({ timeout: 60000 });
        const eq = await rs.getAttribute('data-eq'), ds = await p.getByTestId('eqsummary-body').first().getAttribute('data-ds');
        const api = await p.evaluate(async ([e, d]) => (await (await fetch(`/api/compare/equip/${encodeURIComponent(e)}?cut=C&dataset=${d}`)).json()), [eq, ds]);
        const e = api.available ? api.effect : null;
        if (!e) check(`#8 설비 요약 effect${tag}: ${eq} has no effect — no bar`, (await p.getByTestId('eqsummary-effect').count()) === 0, null);
        else {
          await p.getByTestId('eqsummary-effect-bar').waitFor({ timeout: 30000 });
          const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
            const s = el.querySelector('[data-testid=eqsummary-effect-bar]'), m = Number(s.dataset.m), x0 = Number(s.dataset.x0), w = Number(s.dataset.w);
            const ci = s.querySelector('[data-testid=eqsummary-effect-ci]'), dot = s.querySelector('[data-testid=eqsummary-effect-dot]');
            const z = s.querySelector('[data-testid=eqsummary-effect-zero]');
            return { svgs: el.querySelectorAll('svg').length, effect: s.dataset.effect, lo: s.dataset.lo, hi: s.dataset.hi, cls: s.dataset.cls,
              cx: dot ? Number(dot.getAttribute('cx')) : null, x1: ci ? Number(ci.getAttribute('x1')) : null, x2: ci ? Number(ci.getAttribute('x2')) : null,
              zx: z ? Number(z.getAttribute('x1')) : null, m, x0, w,
              lines: el.querySelector('[data-testid=eqsummary-effect]').querySelectorAll('.t-body').length, cut: cut(el) }; }, cutIn.toString());
          const X = (v) => g.x0 + Math.max(0, Math.min(1, (v + g.m) / (2 * g.m))) * g.w;
          const ok = g.svgs === 1 && close(g.effect, e.effect, 1e-9) && close(g.lo, e.ci_lo, 1e-9) && close(g.hi, e.ci_hi, 1e-9) && g.cls === e.cls
            && close(g.cx, X(e.effect)) && close(g.x1, X(e.ci_lo)) && close(g.x2, X(e.ci_hi)) && close(g.zx, X(0)) && g.zx > g.x0 && g.zx < g.x0 + g.w && g.lines <= 1 && g.cut.length === 0;
          check(`#8 설비 요약 effect${tag} ${eq}: one bar · ● ${Number(g.effect).toFixed(2)} = effect · ends ${Number(g.lo).toFixed(2)} ~ ${Number(g.hi).toFixed(2)} = ci · 0 tick inside · ${g.cls} = cls · number lines ${g.lines} · cut ${g.cut.length}`, ok, { g, e });
          await floor(rs, '#8');
          if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_8_eqsummary_effect_d1920.png` });
        }
        await W.closeAll(p);
      }
      // ── #35 · 차례 34 설비 요약 진단 (the window's body): 'within the equipment's variance' as one 100 % bar — cells = the answer's
      // variance (sum 100 ± 1) · a ▾ for each test with p < 0.05 (count = the tests' same count) · the table below as it was
      if (want(35)) {
        await fresh();
        await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(300);
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
        const bd = p.getByTestId('eqsummary-body').first(); await bd.waitFor({ timeout: 60000 });
        const dg = bd.getByTestId('cmp-diag').first(); await dg.getByTestId('cmp-var').waitFor({ timeout: 120000 });
        const eq = await dg.getAttribute('data-equip'), ds = await bd.getAttribute('data-ds');
        const api = await p.evaluate(async ([e, d]) => (await (await fetch(`/api/compare/equip/${encodeURIComponent(e)}?cut=C&dataset=${d}`)).json()), [eq, ds]);
        const g = await dg.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), v = el.querySelector('[data-testid=cmp-var]'), sv = v.querySelector('[data-testid=cmp-var-svg]');
          const segs = [...sv.querySelectorAll('[data-testid=cmp-var-seg]')].map((r) => ({ k: r.dataset.key, v: Number(r.dataset.v), x: Number(r.getAttribute('x')), w: Number(r.getAttribute('width')) }));
          const marks = [...sv.querySelectorAll('[data-testid=cmp-var-mark]')].map((m) => { const xs = (m.getAttribute('d').match(/-?[\d.]+/g) || []).map(Number); return { part: m.dataset.part, k: m.dataset.key, p: Number(m.dataset.p), x: xs[4] }; });
          const tbl = el.querySelector('[data-testid=cmp-tests]');
          return { W: Number(sv.dataset.w), segs, marks, oldLine: [...el.querySelectorAll('div.small')].some((d) => /^설비 안 변동:/.test(d.textContent || '')),
            below: !tbl || !!(v.compareDocumentPosition(tbl) & Node.DOCUMENT_POSITION_FOLLOWING), cut: cut(el) }; }, cutIn.toString());
        const wantK = ['model', 'roll', 'bar'].filter((k) => api.variance?.[k] != null && api.variance[k] > 0), sum = g.segs.reduce((a, x) => a + x.v, 0);
        const cellOf = { 모델: 'model', 롤: 'roll', '롤 위치': 'bar', bar: 'bar' };
        const sig = (api.tests ?? []).filter((t) => t.p != null && t.p < 0.05 && wantK.includes(cellOf[t.part]));
        const okV = g.segs.length === wantK.length && g.segs.every((x, i) => x.k === wantK[i] && close(x.v, api.variance[x.k], 1e-9) && close(x.w / g.W, x.v / sum, 0.005)) && Math.abs(sum - 1) <= 0.01;
        const okM = g.marks.length === sig.length && g.marks.every((m, i) => m.part === sig[i].part && close(m.p, sig[i].p, 1e-12) && m.k === cellOf[m.part]
          && (() => { const c = g.segs.find((x) => x.k === m.k); return c && m.x >= c.x - 0.5 && m.x <= c.x + c.w + 0.5; })());
        check(`#35 설비 요약 진단${tag} ${eq}: one 100 % bar · ${g.segs.map((x) => `${x.k} ${(x.v * 100).toFixed(0)} %`).join(' · ')} = variance (sum ${(sum * 100).toFixed(1)} %) · ▾ ${g.marks.map((m) => m.part).join(' · ') || '없음'} = tests p < 0.05 (${sig.length}) · each ▾ over its cell · old line gone ${!g.oldLine} · table below ${g.below} · cut ${g.cut.length}`,
          okV && okM && !g.oldLine && g.below && g.cut.length === 0, { g, v: api.variance, t: api.tests });
        await floorAll(dg.getByTestId('cmp-var'), '#35');
        if (OUT && vw === 1920) await shot(dg.getByTestId('cmp-var'), { path: `${OUT}/R10_35_eqsummary_varbar_d1920.png` });
        await W.closeAll(p);
      }
      // ── N1 설비 요약 진단 '먼저 움직이는 카메라': per camera two bars on one 0 ~ 100 % scale — dark = lead_share · light = event_share
      // (= GET /equipments/{eq}/cam-lead) · the top camera bold · the table behind '자세히' (closed)
      if (want('N1')) {
        await fresh();
        await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(300);
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
        const bd = p.getByTestId('eqsummary-body').first(); await bd.waitFor({ timeout: 60000 });
        const dg = bd.getByTestId('cmp-diag').first(); await dg.getByTestId('cmp-camlead').waitFor({ timeout: 120000 });
        const eq = await dg.getAttribute('data-equip'), ds = await bd.getAttribute('data-ds');
        const api = await p.evaluate(async ([e, d]) => (await (await fetch(`/api/equipments/${encodeURIComponent(e)}/cam-lead?dataset=${d}`)).json()), [eq, ds]);
        if (!api.n_moved) check(`N1 먼저 움직이는 카메라${tag} ${eq}: no moved bar — no picture`, (await dg.getByTestId('cmp-camlead-svg').count()) === 0, api);
        else {
          const g = await dg.getByTestId('cmp-camlead').evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), sv = el.querySelector('[data-testid=cmp-camlead-svg]'), W0 = Number(sv.dataset.w);
            const rows = [...sv.querySelectorAll('[data-testid=cmp-camlead-row]')].map((r) => ({ cam: r.dataset.cam, lead: r.dataset.lead, ev: r.dataset.event, top: r.dataset.top,
              lw: Number(r.querySelector('[data-testid=cmp-camlead-lead]').getAttribute('width')), ew: Number(r.querySelector('[data-testid=cmp-camlead-event]').getAttribute('width')),
              bold: getComputedStyle(r.querySelector('text')).fontWeight }));
            const more = el.querySelector('[data-testid=cmp-camlead-more]');
            return { W0, rows, tableHidden: !!more && !more.open && !!more.querySelector('[data-testid=cmp-camlead-table]'), read: !!el.querySelector('[data-testid=cmp-camlead-read]'), few: el.dataset.few, cut: cut(el) }; }, cutIn.toString());
          const bad = [];
          if (g.rows.length !== api.cams.length) bad.push(`rows ${g.rows.length} ≠ cams ${api.cams.length}`);
          g.rows.forEach((r, i) => { const c = api.cams[i]; if (!c) return;
            if (r.cam !== c.cam) bad.push(`#${i} ${r.cam} ≠ ${c.cam}`);
            if (!close(r.lead, c.lead_share ?? '', 1e-12) || !close(r.ev, c.event_share ?? '', 1e-12)) bad.push(`#${i} data ${r.lead} · ${r.ev} ≠ ${c.lead_share} · ${c.event_share}`);
            if (!close(r.lw, (c.lead_share ?? 0) * g.W0, 0.01) || !close(r.ew, (c.event_share ?? 0) * g.W0, 0.01)) bad.push(`#${i} lengths ${r.lw} · ${r.ew}`);
            if ((r.top === '1') !== (c.cam === api.top) || (r.top === '1') !== (Number(r.bold) >= 600)) bad.push(`#${i} top ${r.top} bold ${r.bold}`); });
          if (g.few !== (api.few ? '1' : '0')) bad.push(`few ${g.few}`);
          if (!g.tableHidden) bad.push('table not behind 자세히'); if (!g.read) bad.push('no 읽는 법'); if (g.cut.length) bad.push(`cut ${g.cut.length}`);
          check(`N1 먼저 움직이는 카메라${tag} ${eq}: ${g.rows.map((r) => `${r.cam}${r.top === '1' ? '*' : ''} ${(Number(r.lead) * 100).toFixed(1)} / ${(Number(r.ev) * 100).toFixed(1)} %`).join(' · ')} = cam-lead lead_share / event_share · top ${api.top} bold · few ${api.few} · table behind 자세히 · cut 0`, bad.length === 0, bad);
          await floorAll(dg.getByTestId('cmp-camlead'), 'N1');
          if (OUT && vw === 1920) await shot(dg.getByTestId('cmp-camlead'), { path: `${OUT}/R10_N1_eqsummary_camlead_d1920.png` });
        }
        await W.closeAll(p);
      }
      // ── N2 설비 요약 진단 '설비 만약 분석' [계산]: per group a dumbbell (● now → that group removed) on one axis · the top factors' gain_pp
      // bars (one scale = the largest) — both = the same GET /equipments/{eq}/whatif-equip the press asked · the words behind '자세히'
      if (want('N2')) {
        await fresh();
        await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(300);
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
        const bd = p.getByTestId('eqsummary-body').first(); await bd.waitFor({ timeout: 60000 });
        const dg = bd.getByTestId('cmp-diag').first(); await dg.getByTestId('cmp-whatif-run').waitFor({ timeout: 120000 });
        const eq = await dg.getAttribute('data-equip');
        const got = p.waitForResponse((r) => /\/whatif-equip\?/.test(r.url()) && r.status() === 200, { timeout: 180000 });
        await dg.getByTestId('cmp-whatif-run').click(); const api = await (await got).json();
        await dg.getByTestId('cmp-whatif-result').waitFor({ timeout: 60000 });
        const g = await dg.getByTestId('cmp-whatif').evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), rs = el.querySelector('[data-testid=cmp-whatif-result]');
          const bl = el.querySelector('[data-testid=cmp-whatif-bells]'), W0 = Number(bl?.dataset.w ?? 0), gs = el.querySelector('[data-testid=cmp-whatif-gains]'), FW = Number(gs?.dataset.w ?? 0);
          const bells = [...el.querySelectorAll('[data-testid=cmp-whatif-bell]')].map((b) => ({ k: b.dataset.key, v: Number(b.dataset.v), gain: Number(b.dataset.gain),
            now: Number(b.querySelector('[data-testid=cmp-whatif-bell-now]').getAttribute('cx')), at: Number(b.querySelector('[data-testid=cmp-whatif-bell-g]').getAttribute('cx')) }));
          const gains = [...el.querySelectorAll('[data-testid=cmp-whatif-gain]')].map((b) => ({ k: b.dataset.key, v: Number(b.dataset.v), len: Number(b.querySelector('rect').getAttribute('width')) }));
          const more = el.querySelector('[data-testid=cmp-whatif-more]');
          return { now: Number(rs.dataset.now), top: Number(rs.dataset.top), W0, FW, bells, gains, wordsHidden: !!more && !more.open && /요인 상위 5/.test(more.textContent || ''),
            read: !!el.querySelector('[data-testid=cmp-whatif-read]'), cut: cut(el) }; }, cutIn.toString());
        const bad = [], X = (v) => 4 + Math.max(0, Math.min(1, v / g.top)) * g.W0, gs = api.groups ?? [], fs = api.factors ?? [];
        const topG = Math.max(0, ...fs.map((f) => f.gain_pp));
        if (!close(g.now, api.now, 1e-12)) bad.push(`now ${g.now} ≠ ${api.now}`);
        if (![0.1, 0.2, 0.5, 1].includes(g.top) || Math.max(api.now ?? 0, ...gs.map((x) => x.share)) > g.top + 1e-12) bad.push(`axis ${g.top}`);
        if (g.bells.length !== gs.length) bad.push(`bells ${g.bells.length} ≠ groups ${gs.length}`);
        g.bells.forEach((b, i) => { const a = gs[i]; if (!a) return; if (b.k !== a.key || !close(b.v, a.share, 1e-12) || !close(b.gain, a.gain_pp, 1e-9)) bad.push(`bell #${i} ${b.k} ${b.v}`);
          if (!close(b.now, X(api.now ?? 0), 0.01) || !close(b.at, X(a.share), 0.01)) bad.push(`bell #${i} x ${b.now} · ${b.at}`); });
        if (g.gains.length !== fs.length) bad.push(`gains ${g.gains.length} ≠ factors ${fs.length}`);
        g.gains.forEach((b, i) => { const a = fs[i]; if (!a) return; if (b.k !== a.key || !close(b.v, a.gain_pp, 1e-9)) bad.push(`gain #${i} ${b.k}`);
          if (!close(b.len, topG > 0 ? (Math.max(0, a.gain_pp) / topG) * g.FW : 0, 0.01)) bad.push(`gain #${i} len ${b.len}`); });
        if (!g.wordsHidden) bad.push('words not behind 자세히'); if (!g.read) bad.push('no 읽는 법'); if (g.cut.length) bad.push(`cut ${g.cut.length}`);
        check(`N2 설비 만약 분석${tag} ${eq}: now ${(g.now * 100).toFixed(1)} % · ${g.bells.map((b) => `${b.k} → ${(b.v * 100).toFixed(1)} %`).join(' · ')} (axis 0 ~ ${g.top * 100} %) · gains ${g.gains.map((b) => b.v.toFixed(1)).join(' · ')} %p = whatif-equip · words behind 자세히 · cut 0`, bad.length === 0, bad);
        await floorAll(dg.getByTestId('cmp-whatif'), 'N2');
        if (OUT && vw === 1920) await shot(dg.getByTestId('cmp-whatif'), { path: `${OUT}/R10_N2_eqsummary_whatif_d1920.png` });
        await W.closeAll(p);
      }
      // ── N8 설비 요약 진단 '결정 카메라': a bar per camera (the answer's order · one scale = the largest n · n beside) = GET /compare/equip cameras
      if (want('N8')) {
        await fresh();
        await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(300);
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
        const bd = p.getByTestId('eqsummary-body').first(); await bd.waitFor({ timeout: 60000 });
        const dg = bd.getByTestId('cmp-diag').first(); await dg.getByTestId('cmp-var').waitFor({ timeout: 120000 });
        const eq = await dg.getAttribute('data-equip'), ds = await bd.getAttribute('data-ds');
        const api = await p.evaluate(async ([e, d]) => (await (await fetch(`/api/compare/equip/${encodeURIComponent(e)}?cut=C&dataset=${d}`)).json()), [eq, ds]);
        const cams = api.cameras ?? [];
        if (!cams.length) check(`N8 결정 카메라${tag} ${eq}: no camera — no bars`, (await dg.getByTestId('cmp-deccam').count()) === 0, null);
        else {
          const g = await dg.getByTestId('cmp-deccam').evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
            return { W0: Number(el.dataset.w), rows: [...el.querySelectorAll('[data-testid=cmp-deccam-row]')].map((r) => ({ cam: r.dataset.cam, n: Number(r.dataset.n),
              len: Number(r.querySelector('[data-testid=cmp-deccam-bar]').getAttribute('width')), txt: r.lastElementChild.textContent })),
              oldLine: /결정 카메라:/.test(el.closest('[data-testid=cmp-diag]').textContent || ''), cut: cut(el) }; }, cutIn.toString());
          const top = Math.max(...cams.map((c) => c.n)), bad = [];
          if (g.rows.length !== cams.length) bad.push(`rows ${g.rows.length} ≠ ${cams.length}`);
          g.rows.forEach((r, i) => { const c = cams[i]; if (!c) return; if (r.cam !== c.cam || r.n !== c.n || r.txt !== String(c.n)) bad.push(`#${i} ${r.cam} ${r.n} '${r.txt}'`);
            if (!close(r.len, (c.n / top) * g.W0, 0.01)) bad.push(`#${i} len ${r.len}`); });
          if (g.oldLine) bad.push('old line'); if (g.cut.length) bad.push(`cut ${g.cut.length}`);
          check(`N8 결정 카메라${tag} ${eq}: ${g.rows.map((r) => `${r.cam} ${r.n}`).join(' · ')} = compare cameras · bar = n ÷ ${top} × ${g.W0} · old line gone · cut 0`, bad.length === 0, bad);
          await floorAll(dg.getByTestId('cmp-deccam'), 'N8');
          if (OUT && vw === 1920) await shot(dg.getByTestId('cmp-deccam'), { path: `${OUT}/R10_N8_eqsummary_deccam_d1920.png` });
        }
        await W.closeAll(p);
      }
      // ── N3 관계 보기 '선택 항목': the pressed row's three views (전체 · 설비 안 · 층마다) as interval bars on −1 ~ 1 — ● = rho · line = lo ~ hi
      // ('part' no line) · 0 tick · colour = the band's state colour — all = the same GET /eqview/relation row
      if (want('N3')) {
        await fresh();
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
        await p.locator('.core-ribbon [data-cmd="open.relation"]').first().click();
        await p.getByTestId('relation-row').first().waitFor({ timeout: 120000 }); await detail();
        await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(500);
        const ds = await p.evaluate(() => (document.querySelector('[role=treeitem][aria-level="1"]')?.id ?? '').replace(/^tree-/, '').split(/[|/]/)[0]);
        const api = await p.evaluate(async (d) => { const r = await fetch(`/api/eqview/relation?y=final_margin&dataset=${encodeURIComponent(d)}`); return r.ok ? r.json() : null; }, ds).catch(() => null);
        const row = p.getByTestId('relation-row').first(), x = await row.getAttribute('data-x'); await row.click(); await p.waitForTimeout(1000);
        const pk = p.getByTestId('relation-picked').first(); await pk.getByTestId('relation-picked-views').waitFor({ timeout: 30000 });
        const g = await pk.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), sv = el.querySelector('[data-testid=relation-picked-views]'), W0 = Number(sv.dataset.w);
          return { x: el.dataset.x, W0, views: [...sv.querySelectorAll('[data-testid=relation-picked-view]')].map((v) => { const ci = v.querySelector('[data-testid=relation-picked-ci]'), dot = v.querySelector('[data-testid=relation-picked-dot]'), z = v.querySelector('[data-testid=relation-picked-zero]');
            return { k: v.dataset.view, st: v.dataset.state, rho: v.dataset.rho, lo: v.dataset.lo, hi: v.dataset.hi, c: v.dataset.c, cx: dot ? Number(dot.getAttribute('cx')) : null, dotFill: dot?.getAttribute('fill') ?? null,
              x1: ci ? Number(ci.getAttribute('x1')) : null, x2: ci ? Number(ci.getAttribute('x2')) : null, zx: Number(z.getAttribute('x1')) }; }),
            oldWords: [...el.querySelectorAll('dd')].some((d) => / · n /.test(d.textContent || '') || /^상관|^판단 불가|^마진의 성분/.test(d.textContent || '')), cut: cut(el) }; }, cutIn.toString());
        const ar = api?.rows?.find((r) => r.x === x), bad = [], COL = { strong: '#E07B00', weak: '#F2B266', none: '#9AA3AF', cannot: '#D5DAE1', part: '#9AA3AF' };
        const X = (v) => 6 + Math.max(0, Math.min(1, (v + 1) / 2)) * (g.W0 - 12), num = (v) => (v === '' ? null : Number(v));
        if (!ar) bad.push(`no answer row for ${x}`);
        else {
          if (g.x !== x || g.views.length !== 3) bad.push(`picked ${g.x} · views ${g.views.length}`);
          for (const v of g.views) { const a = ar.views[v.k];
            if (v.st !== a.state || num(v.rho) != a.rho || num(v.lo) != a.lo || num(v.hi) != a.hi) bad.push(`${v.k} data ${v.st} ${v.rho} ≠ ${a.state} ${a.rho}`);
            if ((a.rho == null) !== (v.cx == null) || (a.rho != null && !close(v.cx, X(a.rho), 0.01))) bad.push(`${v.k} dot ${v.cx}`);
            const ci = a.lo != null && a.hi != null && a.state !== 'part';
            if (ci !== (v.x1 != null) || (ci && (!close(v.x1, X(a.lo), 0.01) || !close(v.x2, X(a.hi), 0.01)))) bad.push(`${v.k} ci ${v.x1} ~ ${v.x2}`);
            if (!close(v.zx, X(0), 0.01)) bad.push(`${v.k} zero ${v.zx}`); if (v.c !== COL[a.state]) bad.push(`${v.k} colour ${v.c}`); }
        }
        if (g.oldWords) bad.push('old view words left'); if (g.cut.length) bad.push(`cut ${g.cut.length}`);
        check(`N3 관계 보기 '선택 항목'${tag} ${x}: ${g.views.map((v) => `${v.k} ${v.st} ρ ${v.rho === '' ? '—' : Number(v.rho).toFixed(2)}${v.lo !== '' && v.st !== 'part' ? ` (${Number(v.lo).toFixed(2)} ~ ${Number(v.hi).toFixed(2)})` : ''}`).join(' · ')} = relation row · 0 tick · colours = band · cut 0`, bad.length === 0, bad);
        await floorAll(pk, 'N3');
        if (OUT && vw === 1920) await shot(pk, { path: `${OUT}/R10_N3_relation_picked_d1920.png` });
        await W.closeAll(p);
      }
      // ── #4 관계 보기 상세 '결과': one stacked state bar (parts = the answer's counts) · a line per parameter marked with its state —
      // the frame's band (S8-20 §5b) counts the lines · the bar's colours = the band's
      if (want(4) || want(21)) {
        await fresh();
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
        await p.locator('.core-ribbon [data-cmd="open.relation"]').first().click();
        await p.getByTestId('relation-row').first().waitFor({ timeout: 120000 }); await detail();
        const rs = p.getByTestId('relation-result').first(); await rs.getByTestId('relation-result-bar').waitFor({ timeout: 60000 });
        const y = await p.locator('[data-testid=relation-result] dd').first().innerText();
        const ds = await p.evaluate(() => (document.querySelector('[role=treeitem][aria-level="1"]')?.id ?? '').replace(/^tree-/, '').split(/[|/]/)[0]);
        const api = await p.evaluate(async (d) => { const r = await fetch(`/api/eqview/relation?y=final_margin&dataset=${encodeURIComponent(d)}`); return r.ok ? r.json() : null; }, ds).catch(() => null);
        if (!api) console.log(`     (no answer for the data set "${ds}")`);
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), toRgb = (c) => { const d = document.createElement('i'); d.style.color = c; document.body.appendChild(d); const v = getComputedStyle(d).color; d.remove(); return v; };
          const sv = el.querySelector('[data-testid=relation-result-bar-svg]'), W = Number(sv.dataset.w);
          const segs = [...sv.querySelectorAll('[data-testid=relation-result-bar-seg]')].map((r) => ({ st: r.dataset.state, v: Number(r.dataset.v), w: Number(r.getAttribute('width')), c: toRgb(r.dataset.c) }));
          const lines = [...el.querySelectorAll('[data-testid=relation-result-lines] li')].map((l) => ({ x: l.dataset.x, st: l.dataset.state, band: l.dataset.band, c: getComputedStyle(l.querySelector('i')).backgroundColor }));
          const band = [...document.querySelectorAll('[data-testid=detail-band] button')].map((b) => ({ id: b.dataset.state, n: Number(b.dataset.n), c: getComputedStyle(b.querySelector('i')).backgroundColor }));
          return { W, segs, lines, band, n: Number(el.dataset.n), svgs: el.querySelectorAll('svg').length, cut: cut(el) }; }, cutIn.toString());
        const ID = { strong: 'band-big', weak: 'band-small', none: 'band-none', cannot: 'band-cannot' };
        const by = {}; for (const r of (api?.rows ?? []).filter((r) => !r.part)) by[r.views.all.state] = (by[r.views.all.state] ?? 0) + 1;
        const total = Object.values(by).reduce((a, n) => a + n, 0);
        const okBar = g.svgs === 1 && g.segs.every((s) => s.v === (by[s.st] ?? 0) && close(s.w / g.W, s.v / total, 0.005)) && g.segs.reduce((a, s) => a + s.v, 0) === total;
        const okLines = g.lines.length === total && g.n === total && g.lines.every((l) => l.band === ID[l.st]);
        const okBand = Object.entries(ID).every(([st, id]) => { const b = g.band.find((x) => x.id === id); return b && b.n === (by[st] ?? 0); });
        const okColour = g.segs.every((s) => g.band.find((b) => b.id === ID[s.st])?.c === s.c) && g.lines.every((l) => g.band.find((b) => b.id === l.band)?.c === l.c);
        check(`#4 관계 보기 '결과'${tag} (${y}): one bar · parts ${g.segs.map((s) => `${s.st} ${s.v}`).join(' · ')} = the answer's counts (total ${total}) · lines ${g.lines.length} = relations · the frame band counts ${g.band.map((b) => b.n).join(' / ')} · colours = the band's · cut ${g.cut.length}`,
          api && okBar && okLines && okBand && okColour && g.cut.length === 0, { okBar, okLines, okBand, okColour, g: { ...g, lines: g.lines.slice(0, 3) }, by });
        { // #21 관계 보기 몸의 머리: the same bar (the same part) — the parts = the answer's counts · the same lengths as the pane's (#4)
          const hb = await p.getByTestId('relation-head-bar').first().evaluate((el) => ({ total: Number(el.dataset.total), segs: [...el.querySelectorAll('[data-testid=relation-head-bar-seg]')].map((r) => ({ st: r.dataset.state, v: Number(r.dataset.v), x: Number(r.getAttribute('x')), w: Number(r.getAttribute('width')), c: r.getAttribute('fill') })),
            above: (() => { const t = el.closest('[data-testid=relation-body]').querySelector('[data-testid=relation-table]'); return !t || el.getBoundingClientRect().bottom <= t.getBoundingClientRect().top + 1; })() }));
          const same = hb.segs.length === g.segs.length && hb.segs.every((s, i) => s.st === g.segs[i].st && s.v === g.segs[i].v && close(s.w, g.segs[i].w, 1e-6));
          check(`#21 관계 보기 머리${tag}: the bar ${hb.segs.map((s) => `${s.st} ${s.v}`).join(' · ')} = the answer's counts (total ${hb.total}) · the same lengths as the pane's (#4) · above the table ${hb.above}`,
            same && hb.total === total && hb.segs.every((s) => s.v === (by[s.st] ?? 0)) && hb.above, { hb, pane: g.segs });
          await floor(p.getByTestId('relation-head-bar'), '#21');
          if (OUT && vw === 1920) { const bx = await p.getByTestId('relation-body').first().boundingBox(); await shot(p, { path: `${OUT}/R10_21_relation_head_bar_d1920.png`, clip: { x: bx.x, y: bx.y, width: Math.min(bx.width, 900), height: Math.min(bx.height, 240) } }); } // (the head · the bar · the table's first rows)
        }
        await floor(rs, '#4');
        if (OUT && vw === 1920) await shot(rs.locator('xpath=ancestor::*[@role="tabpanel"][1]'), { path: `${OUT}/R10_4_relation_result_band_d1920.png` }); // (with the frame's band above it)
        await W.closeAll(p);
      }
      // ── #30 Bar 지수 '결과' 결론: one layer strip — marks = the story's segments (not flat) · events (not spikes) · decisive layers ·
      // each at its layer · the sentence one line · the buttons behind 자세히. Every card at 1920 (the first with marks is the photo) · tilt at 1366.
      if (want(30)) {
        await fresh();
        const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
        await unfold(row(2, 0)); await unfold(row(3, 0)); await unfold(row(4, 0)); await row(5, 0).click(); await p.waitForTimeout(400);
        await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.barindex"]').first().click();
        const body = p.getByTestId('barindex-body').last(); await body.getByTestId('card-tilt').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(1200);
        const uid = await body.getAttribute('data-uid'), ds = await body.getAttribute('data-ds');
        let shotDone = false, segShot = false;
        for (const k of vw === 1920 ? ['tilt', 'bow', 'zigzag', 'scale', 'twist', 'overlap'] : ['tilt']) {
          const card = body.getByTestId(`card-${k}`).first(); if (!(await card.count())) continue;
          if ((await card.getAttribute('aria-pressed')) !== 'true') { await card.click(); await p.waitForTimeout(1500); }
          const st = p.getByTestId('index-story').first(); await st.getByTestId('index-story-svg').waitFor({ timeout: 60000 });
          const api = await p.evaluate(async ([u, i, d]) => (await (await fetch(`/api/bars/u/${encodeURIComponent(u)}/story?index=${i}&dataset=${d}`)).json()), [uid, k, ds]);
          const g = await st.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), sv = el.querySelector('[data-testid=index-story-svg]'), d = sv.dataset;
            const lo = Number(d.lo), hi = Number(d.hi), x0 = Number(d.x0), w = Number(d.w), X = (l) => (hi > lo ? x0 + Math.max(0, Math.min(1, (l - lo) / (hi - lo))) * w : x0 + w / 2);
            const off = (sel, attr, key) => [...sv.querySelectorAll(sel)].filter((m) => Math.abs(Number(m.getAttribute(attr)) - X(Number(m.dataset[key]))) > 0.6).length;
            return { n: { seg: Number(d.nSeg), event: Number(d.nEvent), dec: Number(d.nDec) },
              m: { seg: sv.querySelectorAll('[data-testid=story-strip-seg]').length, event: sv.querySelectorAll('[data-testid=story-strip-event]').length, dec: sv.querySelectorAll('[data-testid=story-strip-dec]').length },
              layers: { seg: [...sv.querySelectorAll('[data-testid=story-strip-seg]')].map((m) => `${m.dataset.from}~${m.dataset.to}`), event: [...sv.querySelectorAll('[data-testid=story-strip-event]')].map((m) => m.dataset.layer), dec: [...sv.querySelectorAll('[data-testid=story-strip-dec]')].map((m) => m.dataset.layer) },
              off: off('[data-testid=story-strip-seg]', 'data-x1', 'from') + off('[data-testid=story-strip-event]', 'data-x', 'layer') + off('[data-testid=story-strip-dec]', 'data-x', 'layer'),
              sentence: el.querySelectorAll('[data-testid=index-story-sentence]').length, svgs: el.querySelectorAll('svg').length,
              folded: !!el.querySelector('details[data-testid=index-story-more]:not([open])'), cut: cut(el) }; }, cutIn.toString());
          const want30 = { seg: api.segments.filter((s) => s.class !== 'flat'), event: api.events.filter((e) => e.kind !== 'spike'), dec: api.decisive };
          const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
          const ok = g.n.seg === want30.seg.length && g.n.event === want30.event.length && g.n.dec === want30.dec.length && g.m.seg === g.n.seg && g.m.event === g.n.event && g.m.dec === g.n.dec
            && same(g.layers.seg, want30.seg.map((s) => `${s.k_start}~${s.k_end}`)) && same(g.layers.event, want30.event.map((e) => String(e.layer))) && same(g.layers.dec, want30.dec.map((x) => String(x.layer)))
            && g.off === 0 && g.sentence === 1 && g.svgs === 1 && g.folded && g.cut.length === 0;
          check(`#30 지수 결론 ${k}${tag}: one strip · 구간 ${g.m.seg} · 사건 ${g.m.event} · 결정 층 ${g.m.dec} = the story's (${want30.seg.length} · ${want30.event.length} · ${want30.dec.length}) · each at its layer · sentence 1 · buttons behind 자세히 · cut ${g.cut.length}`, ok, { g, n: { seg: want30.seg.length, ev: want30.event.length, dec: want30.dec.length } });
          await floor(st, '#30');
          if (OUT && vw === 1920 && !shotDone && g.m.seg + g.m.event + g.m.dec > 0) { await shot(st, { path: `${OUT}/R10_30_barindex_story_strip_d1920.png` }); shotDone = true; }
          if (OUT && vw === 1920 && !segShot && g.m.seg > 0) { await shot(st, { path: `${OUT}/R10_30_barindex_story_segs_d1920.png` }); segShot = true; }
        }
        await W.closeAll(p);
      }
      // ── #31 롤 진단 머리: one line of words · 되돌아감 bar = head.rho_v (= the number head.rho says) · the margin bar's parts =
      // margin_parts (= the numbers margin_line says) · the sentence behind 자세히
      if (want(31)) {
        await fresh();
        await unfold(p.locator('[role=treeitem][aria-level="2"]').first()); await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
        await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rolldiag"]');
        const pn = p.getByTestId('diag-panel').first(); await p.locator('[data-testid=diag-panel][data-level]').first().waitFor({ timeout: 300000 }); await p.waitForTimeout(800);
        const d = diagAns;
        const g = await pn.getByTestId('diag-head').evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
          const vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
          const rb = el.querySelector('[data-testid=diag-rho-bar]'), fill = el.querySelector('[data-testid=diag-rho-fill]');
          const segs = [...el.querySelectorAll('[data-testid=diag-margin-seg]')].map((r) => ({ k: r.dataset.level, v: Number(r.dataset.v), w: Number(r.getAttribute('width')) }));
          const box = (el.closest('[data-testid=diag-panel]') ?? el).getBoundingClientRect(), out = [...el.querySelectorAll('svg, span, p')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > box.right + 1 || r.left < box.left - 1); }).length;
          return { lines: [...el.querySelectorAll(':scope > p')].filter(vis).length, rho: rb ? Number(rb.dataset.v) : null, fillW: fill ? Number(fill.getAttribute('width')) : null, W: rb ? Number(rb.getAttribute('width')) : null,
            segs, mW: Number(el.querySelector('[data-testid=diag-margin-bar]')?.getAttribute('width') ?? 0), folded: !!el.querySelector('details[data-testid=diag-margin-more]:not([open]) [data-testid=diag-margin]'), hasLine: !!el.querySelector('[data-testid=diag-margin]'), out }; }, cutIn.toString());
        if (!d) check(`#31 롤 진단 머리${tag}: the diagnosis answer was not seen`, false, null);
        else {
          const rhoWords = d.head.rho ? Number((d.head.rho.match(/(\d+)\s*%/) ?? [])[1]) : null;
          const lineNums = d.margin_line ? [...d.margin_line.matchAll(/\)\s*(\d+)\s*%/g)].map((m) => Number(m[1])) : [];
          const mp = d.margin_parts, wantSegs = mp && !mp.all_no_margin ? ['none', 'small', 'big', 'grade'].map((k) => mp[k]) : null;
          const okRho = d.head.rho_v == null ? g.rho == null : g.rho === Math.min(100, Math.max(0, Math.round(100 * d.head.rho_v))) && g.rho === rhoWords && close(g.fillW, (g.W * g.rho) / 100, 0.01);
          const tot = wantSegs ? wantSegs.reduce((a, v) => a + v, 0) : 0;
          const okM = !wantSegs ? g.segs.length === 0 : g.segs.filter((x) => x.v > 0).length === wantSegs.filter((v) => v > 0).length && g.segs.every((x) => x.v === mp[x.k] && close(x.w, (x.v / tot) * g.mW, 0.01))
            && lineNums.slice(0, 4).join(',') === wantSegs.join(',');
          check(`#31 롤 진단 머리${tag}: words ${g.lines} line · 되돌아감 ${g.rho} % = head.rho_v = '${d.head.rho}' · margin ${g.segs.map((x) => `${x.k} ${x.v}`).join(' · ') || '—'} = margin_parts = the line's ${lineNums.slice(0, 4).join(' · ') || '—'} · sentence behind 자세히 ${g.folded} · out ${g.out}`,
            g.lines <= 1 && okRho && okM && (!g.hasLine || g.folded) && g.out === 0, { g, head: d.head, mp, lineNums });
          await floor(pn.getByTestId('diag-head'), '#31');
          if (OUT && vw === 1920) await shot(pn.getByTestId('diag-head'), { path: `${OUT}/R10_31_rolldiag_head_bars_d1920.png` });
        }
        await W.closeAll(p);
      }
      // ── #32 · 차례 35 롤 진단 ④ 후보: each candidate's '% (lo ~ hi)' as 원인 분석's candidate bar (● · fill = p · whisker ends = range_p
      // — the numbers its range words are built from) · the range words only in the balloon · ⑤ 맞는 / 어긋난 words on one line per factor
      if (want(32)) {
        await fresh(); diagAns = null;
        await unfold(p.locator('[role=treeitem][aria-level="2"]').first()); await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
        await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rolldiag"]');
        const pn = p.getByTestId('diag-panel').first(); await p.locator('[data-testid=diag-panel][data-level]').first().waitFor({ timeout: 300000 }); await p.waitForTimeout(800);
        const d = diagAns;
        await pn.evaluate((el) => el.querySelectorAll('[data-testid=diag-cands] details').forEach((x) => { x.open = true; }));
        const g = await pn.evaluate((el) => {
          const cands = [...el.querySelectorAll('[data-testid=diag-cand]')].map((c) => { const sv = c.querySelector(':scope > summary [data-testid=cand-bar]'), W = Number(sv?.dataset.w ?? 0);
            const rg = sv?.querySelector('[data-testid=cand-bar-range]'), dot = sv?.querySelector('[data-testid=cand-bar-dot]'), sm = c.querySelector(':scope > summary').cloneNode(true);
            sm.querySelectorAll('svg').forEach((x) => x.remove());
            return { id: c.dataset.id, bars: c.querySelectorAll(':scope > summary [data-testid=cand-bar]').length, p: sv ? Number(sv.dataset.p) : null, W,
              cx: dot ? Number(dot.getAttribute('cx')) - 3 : null, x1: rg ? Number(rg.getAttribute('x1')) - 3 : null, x2: rg ? Number(rg.getAttribute('x2')) - 3 : null,
              tip: sv?.querySelector('title')?.textContent ?? '', text: sm.textContent }; });
          const facs = [...el.querySelectorAll('[data-testid=diag-factor-match]')].map((f) => ({ h: f.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(f).lineHeight) || parseFloat(getComputedStyle(f).fontSize) * 1.4 }));
          const box = el.getBoundingClientRect(), out = [...el.querySelectorAll('[data-testid=diag-cands] svg, [data-testid=diag-cands] span')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.right > box.right + 1 || r.left < box.left - 1); }).length;
          return { cands, facs, out }; });
        if (!d) check(`#32 롤 진단 후보${tag}: the diagnosis answer was not seen`, false, null);
        else {
          const by = Object.fromEntries(d.candidates.map((c) => [c.id, c])), X = (v, w) => Math.max(0, Math.min(w, v * w));
          const bad = g.cands.filter((x) => { const c = by[x.id]; if (!c) return true; const r = c.range_p;
            return x.bars !== 1 || !close(x.p, c.p, 1e-9) || !close(x.cx, X(c.p, x.W), 0.01) || (r ? !(close(x.x1, X(Math.min(...r), x.W), 0.01) && close(x.x2, X(Math.max(...r), x.W), 0.01)) : x.x1 != null)
              || x.tip !== `${c.pct} (${c.range[0]} ~ ${c.range[1]})` || x.text.includes(`(${c.range[0]} ~ ${c.range[1]})`); });
          const multi = g.facs.filter((f) => f.h > f.lh * 1.5).length, withR = d.candidates.filter((c) => c.range_p).length;
          check(`#32 롤 진단 후보${tag}: ${g.cands.length} candidates = the answer's ${d.candidates.length} · one bar each · ● = p · whisker ends = range_p (${withR} with numbers) · range words only in the balloon · bad ${bad.length} · 맞는 / 어긋난 lines > 1: ${multi} of ${g.facs.length} · out ${g.out}`,
            g.cands.length === d.candidates.length && withR === d.candidates.length && bad.length === 0 && multi === 0 && g.out === 0, { bad: bad.slice(0, 3), facs: g.facs.slice(0, 3) }); // (no candidate in the answer → no bar: the big copy's first rolls · the scene X33 (EQ=SCX33A) has five)
          await floorAll(pn.getByTestId('diag-cands'), '#32');
          if (OUT && vw === 1920) await shot(pn.getByTestId('diag-cands'), { path: `${OUT}/R10_32_rolldiag_cand_bars_d1920.png` });
        }
        await W.closeAll(p);
      }
      // ── #7 설비 순위 머리: rc8's summary sentence drawn from its numbers — the variance shares as one stacked bar (parts = /compare
      // variance · sum 1 ± 0.01) · the margin-use top three as bars on one scale (= factors[0..2].mean_pp) · one visible line · the sentence behind 자세히
      if (want(7) || want(9)) {
        await fresh();
        await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
        await p.locator('.core-ribbon [data-cmd="open.eqrank"]').first().click();
        const bd = p.getByTestId('eqrank-body').first(); await bd.getByTestId('cmp-summary').waitFor({ timeout: 120000 });
        const ds = await p.evaluate(() => (document.querySelector('[role=treeitem][aria-level="1"]')?.id ?? '').replace(/^tree-/, '').split(/[|/]/)[0]);
        const api = await p.evaluate(async (d) => (await (await fetch(`/api/compare?cut=C&dataset=${encodeURIComponent(d)}`)).json()), ds);
        if (want(7)) {
          const hd = bd.getByTestId('cmp-summary');
          const g = await hd.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
            const vs = [...el.querySelectorAll('[data-testid=eqrank-var-seg]')].map((r) => ({ k: r.dataset.key, v: Number(r.dataset.v), w: Number(r.getAttribute('width')) }));
            const us = [...el.querySelectorAll('[data-testid=eqrank-use-bar]')].map((r) => ({ k: r.dataset.key, v: Number(r.dataset.v), w: Number(r.querySelector('rect').getAttribute('width')) }));
            const more = el.querySelector('details[data-testid=eqrank-head-more]');
            const lines = [...el.children].filter((c) => c.tagName === 'DIV' && c.offsetParent !== null && !c.querySelector('svg')).length;
            return { svgs: el.querySelectorAll('[data-testid=eqrank-var-svg]').length, W: Number(el.querySelector('[data-testid=eqrank-var-svg]')?.dataset.w), vs, us, lines,
              folded: !!more && !more.open, say: more?.querySelector('div')?.textContent ?? '', cut: cut(el) }; }, cutIn.toString());
          const want7 = ['equipment', 'model', 'roll', 'bar'].filter((k) => api.variance?.[k] != null), sum = g.vs.reduce((a, x) => a + x.v, 0);
          const okV = g.svgs === 1 && g.vs.length === want7.length && g.vs.every((x, i) => x.k === want7[i] && close(x.v, api.variance[x.k], 1e-9) && close(x.w / g.W, x.v / sum, 0.005)) && Math.abs(sum - 1) <= 0.01;
          const top = (api.factors ?? []).slice(0, 3), mx = Math.max(...top.map((f) => Math.abs(f.mean_pp)));
          const okU = g.us.length === top.length && g.us.every((x, i) => x.k === top[i].factor && close(x.v, top[i].mean_pp, 1e-9) && close(x.w, Math.abs(x.v) / mx * 140, 0.6));
          check(`#7 설비 순위 머리${tag}: one stacked bar · ${g.vs.map((x) => `${x.k} ${(x.v * 100).toFixed(0)} %`).join(' · ')} = /compare variance (sum ${(sum * 100).toFixed(1)} %) · use bars ${g.us.map((x) => x.v.toFixed(1)).join(' · ')} = factors top 3 · visible word lines ${g.lines} · sentence behind 자세히 ${g.folded} · cut ${g.cut.length}`,
            okV && okU && g.lines <= 1 && g.folded && g.say === api.summary && g.cut.length === 0, { g, v: api.variance, top });
          await floorAll(hd, '#7');
          if (OUT && vw === 1920) await shot(hd, { path: `${OUT}/R10_7_eqrank_head_d1920.png` });
        }
        if (want(9)) { // ── #9 설비 순위 '결과': the classes as one stacked bar (part = cls count ÷ the equipment · counts in balloons) · one word line
          await detail(); const rs = p.getByTestId('eqrank-result').first(); await rs.getByTestId('eqrank-cls-svg').waitFor({ timeout: 60000 });
          const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), sv = el.querySelector('[data-testid=eqrank-cls-svg]');
            return { n: Number(el.dataset.n), W: Number(sv.dataset.w), svgs: el.querySelectorAll('svg').length,
              segs: [...sv.querySelectorAll('[data-testid=eqrank-cls-seg]')].map((r) => ({ c: r.dataset.cls, v: Number(r.dataset.v), w: Number(r.getAttribute('width')), tip: r.querySelector('title')?.textContent ?? '' })),
              keys: [...el.querySelectorAll('[data-testid=eqrank-cls-key]')].map((k) => k.textContent.trim()), dd: el.querySelectorAll('dd').length,
              folded: !!el.querySelector('details[data-testid=eqrank-result-more]:not([open])'), say: el.querySelector('[data-testid=eqrank-result-say]')?.textContent ?? '', cut: cut(el) }; }, cutIn.toString());
          const by = {}; for (const e of api.effects) by[e.cls] = (by[e.cls] ?? 0) + 1;
          const order = ['문제', '보통', '우수', '표본 적음', '자료 부족'].filter((k) => by[k]);
          const ok = g.svgs === 1 && g.n === api.effects.length && g.segs.length === order.length && g.segs.every((x, i) => x.c === order[i] && x.v === by[x.c] && close(x.w / g.W, by[x.c] / g.n, 0.005) && x.tip === `${x.c} ${x.v} / ${g.n}`)
            && g.keys.join('|') === order.join('|') && g.dd <= 1 && g.folded && g.say === api.summary && g.cut.length === 0;
          check(`#9 설비 순위 '결과'${tag}: one stacked bar · ${g.segs.map((x) => `${x.c} ${x.v}`).join(' · ')} = the answer's classes ÷ ${g.n} · counts in balloons · key words only · word lines ${g.dd} · summary behind 자세히 ${g.folded} · cut ${g.cut.length}`, ok, { g, by });
          await floorAll(rs, '#9');
          if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_9_eqrank_result_cls_d1920.png` });
        }
        await W.closeAll(p);
      }
      // ── #25 롤 비교 '결과': per group its rolls' means as dots on one axis (dots = the group's lines in the body · each = the mean of
      // that roll's matrix values · NG out — the body's own points) · a tick at the middle (sorted means [n / 2]) · words in balloons
      if (want(25)) {
        await fresh();
        const mats = {}; const onResp = async (r) => { const m = r.url().match(/\/equipments\/([^/]+)\/matrix\?(.*)$/); if (m && r.status() === 200) { const q = new URLSearchParams(m[2]); mats[`${decodeURIComponent(m[1])}|${q.get('product')}`] = await r.json().catch(() => null); } };
        p.on('response', onResp);
        await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        const eqs = p.locator('[role=treeitem][aria-level="2"]');
        const firstRoll = async (i) => { const e = eqs.nth(i); await unfold(e); const m = e.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]'); await unfold(m);
          const rs = m.locator('xpath=following::*[@role="treeitem"][@aria-level="4"]');
          for (let k = 0; k < 4; k++) { const open4 = p.locator('[role=treeitem][aria-level="4"][aria-expanded="true"]').first(); // (a part before (#30) leaves a roll unfolded to its bars — the next roll then sits off the virtual list)
            if (!(await open4.count())) break; await open4.locator('.core-fold').click(); await p.waitForTimeout(400); }
          return rs; };
        const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
        const a1 = await firstRoll(0); await a1.nth(0).click(); await a1.nth(1).click({ modifiers: [MOD] }); await a1.nth(2).click({ modifiers: [MOD] }); await p.waitForTimeout(200);
        const b1 = await firstRoll(1); await b1.nth(0).click({ modifiers: [MOD] }); await b1.nth(1).click({ modifiers: [MOD] }); await p.waitForTimeout(400);
        await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollcmp"]').first().click();
        await p.getByTestId('rollcmp-body').waitFor({ timeout: 30000 }); await p.waitForSelector('[data-testid=rollcmp-line]', { timeout: 120000 }).catch(() => {}); await p.waitForTimeout(1000);
        const lines = await p.getByTestId('rollcmp-line').evaluateAll((l) => l.map((e) => ({ g: e.getAttribute('data-group'), r: e.getAttribute('data-roll') })));
        await detail(); const rs = p.getByTestId('rollcmp-result').first(); await rs.getByTestId('rollcmp-r-row').first().waitFor({ timeout: 30000 });
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), lo = Number(el.dataset.lo), hi = Number(el.dataset.hi), x0 = Number(el.dataset.x0), w = Number(el.dataset.w);
          const X = (v) => x0 + ((v - lo) / (hi - lo)) * w;
          return { rows: [...el.querySelectorAll('[data-testid=rollcmp-r-row]')].map((r) => ({ g: r.dataset.group, n: Number(r.dataset.n), mid: Number(r.dataset.mid), mx: Number(r.querySelector('[data-testid=rollcmp-r-mid]').getAttribute('x1')), xm: X(Number(r.dataset.mid)),
            say: r.querySelector(':scope > title')?.textContent ?? '', dots: [...r.querySelectorAll('[data-testid=rollcmp-r-dot]')].map((d) => ({ r: d.dataset.roll, v: Number(d.dataset.v), cx: Number(d.getAttribute('cx')), x: X(Number(d.dataset.v)) })) })),
            words: [...el.querySelectorAll('.t-label, .t-body')].filter((x) => x.offsetParent !== null && !x.closest('[data-testid=rollcmp-r-row]') && x.dataset.testid === 'rollcmp-r-read').length, cut: cut(el) }; }, cutIn.toString());
        const meanOf = (gk, roll) => { const m = mats[gk]; if (!m) return null; const r = m.rows.findIndex((x) => x.roll_id === roll), c = m.cells, ys = [];
          c.row.forEach((rr, i) => { if (rr === r && !(c.flags[i] & 1) && c.value[i] != null) ys.push(c.value[i]); }); return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : null; };
        const okRows = g.rows.length === new Set(lines.map((x) => x.g)).size && g.rows.every((r) => { const mine = lines.filter((x) => x.g === r.g), ms = mine.map((x) => meanOf(r.g, x.r));
          const sorted = ms.filter((v) => v != null).sort((a, b) => a - b), mid = sorted[Math.floor(sorted.length / 2)];
          return r.n === mine.length && r.dots.length === mine.length && r.dots.every((d) => { const want = meanOf(r.g, d.r); return want != null && close(d.v, want, 1e-9) && close(d.cx, d.x); }) && close(r.mid, mid, 1e-9) && close(r.mx, r.xm) && /평균의 가운데/.test(r.say); });
        check(`#25 롤 비교 '결과'${tag}: rows ${g.rows.length} = groups · dots ${g.rows.map((r) => r.dots.length).join(' · ')} = the body's lines · each = its roll's matrix mean · middle tick = sorted[n / 2] · words in balloons · read line ${g.words} · cut ${g.cut.length}`,
          okRows && g.words === 1 && g.cut.length === 0, { rows: g.rows.map((r) => ({ ...r, dots: r.dots.slice(0, 3) })), lines, have: Object.keys(mats) });
        await floorAll(rs, '#25');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_25_rollcmp_result_dots_d1920.png` });
        p.off('response', onResp); await W.closeAll(p);
      }
      // ── #26 롤 겹침 '결과': the five farthest bars as bars (length = deviation ÷ the largest · data-v) — the first pressed → '선택 항목'
      // shows the same bar and the same µm, rank 1 · each group's repeat layers as ticks (count = repeatLayers ≤ 3 · at their layer) · no list words
      if (want(26)) {
        await fresh();
        await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        const e0 = p.locator('[role=treeitem][aria-level="2"]').first(); await unfold(e0);
        await e0.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]').click(); await p.waitForTimeout(300);
        await p.locator('.core-ribbon [data-cmd="open.rolloverlay"]').first().click();
        await p.getByTestId('overlay-canvas').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(1200);
        await detail(); const rs = p.getByTestId('overlay-result').first(); await rs.getByTestId('overlay-r-far-bar').first().waitFor({ timeout: 30000 });
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), W = Number(el.querySelector('[data-testid=overlay-r-far]').dataset.w);
          const bars = [...el.querySelectorAll('[data-testid=overlay-r-far-bar]')].map((b) => ({ uid: b.dataset.uid, v: Number(b.dataset.v), w: Number(b.querySelector('rect').getAttribute('width')) }));
          const reps = [...el.querySelectorAll('[data-testid=overlay-r-repeat]')].map((r) => { const n = Number(r.dataset.layers), x0 = Number(r.dataset.x0), w = Number(r.dataset.w);
            return { g: r.dataset.group, n: Number(r.dataset.n), ticks: [...r.querySelectorAll('[data-testid=overlay-r-tick]')].map((tk) => ({ k: Number(tk.dataset.layer), x: Number(tk.getAttribute('x1')), want: n > 1 ? x0 + Math.max(0, Math.min(1, (Number(tk.dataset.layer) - 1) / (n - 1))) * w : x0 + w / 2, tip: tk.querySelector('title')?.textContent ?? '' })) }; });
          const listWords = [...el.querySelectorAll('dd, li')].length;
          return { W, bars, reps, listWords, cut: cut(el) }; }, cutIn.toString());
        const mx = g.bars.length ? g.bars[0].v : 0;
        const okBars = g.bars.length === 5 && g.bars.every((b, i) => (i === 0 || b.v <= g.bars[i - 1].v) && close(b.w, Math.max(1, (b.v / mx) * g.W)));
        const okReps = g.reps.length > 0 && g.reps.every((r) => r.ticks.length === r.n && r.n <= 3 && r.ticks.every((tk) => close(tk.x, tk.want) && new RegExp(`층 ${tk.k}\\(`).test(tk.tip)));
        await rs.getByTestId('overlay-r-far-bar').first().click(); await p.waitForTimeout(500);
        await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(600);
        const pk = p.getByTestId('overlay-picked').first(), pu = await pk.getAttribute('data-uid'), ptxt = (await pk.innerText()).replace(/\s+/g, ' ');
        const pum = (ptxt.match(/([\d.]+) µm/) ?? [])[1], prank = (ptxt.match(/(\d+) \/ (\d+)/) ?? [])[1];
        const okPick = pu === g.bars[0]?.uid && pum != null && Math.abs(Number(pum) - g.bars[0].v) < 0.006;
        await p.locator('[role=tab][id=dtab-result]').first().click(); await p.waitForTimeout(500);
        check(`#26 롤 겹침 '결과'${tag}: far bars ${g.bars.length} (${g.bars.map((b) => b.v.toFixed(2)).join(' · ')} µm · longest = largest · one scale) · first pressed → '선택 항목' the same bar ${pu === g.bars[0]?.uid} · ${pum} µm (rank ${prank}) · repeat ticks ${g.reps.map((r) => `${r.g} ${r.ticks.length}`).join(' · ')} at their layers · list words ${g.listWords} · cut ${g.cut.length}`,
          okBars && okReps && okPick && g.listWords === 0 && g.cut.length === 0, { g: { ...g, reps: g.reps.slice(0, 2) }, pu, ptxt });
        await floorAll(rs, '#26');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_26_rolloverlay_result_bars_d1920.png` });
        await W.closeAll(p);
      }
      // ── #19 현상 지도 '결과': per phenomenon a bar = the highest equipment's share (one scale = the map legend's end) · a state strip
      // under it (parts = that column's cells by state) · one word per phenomenon (that equipment + value)
      const eqWin = async (cmd, ready) => { await fresh(); await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        await p.evaluate(() => { for (const el of document.querySelectorAll('*')) if (el.scrollTop > 0 && el.querySelector('[role=treeitem]')) el.scrollTop = 0; }); await p.waitForTimeout(300); // (a part before leaves the tree scrolled — the data set's row off the virtual list at 768)
        await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
        await p.locator(`.core-ribbon [data-cmd="${cmd}"]`).first().click(); await p.locator(ready).first().waitFor({ timeout: 180000 }); await p.waitForTimeout(1200); };
      if (want(19)) {
        await eqWin('open.eqmap', '[data-testid=eqgrid][data-ready="1"]'); await detail();
        const rs = p.getByTestId('eqmap-result').first(); await rs.getByTestId('eqmap-r-ph').first().waitFor({ timeout: 60000 });
        const a = eqAns.map?.map;
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
          return { hi: Number(el.dataset.hi), ph: [...el.querySelectorAll('[data-testid=eqmap-r-ph]')].map((s) => ({ ph: s.dataset.ph, n: Number(s.dataset.n), eq: s.dataset.eq, v: s.dataset.v === '' ? null : Number(s.dataset.v), W: Number(s.dataset.w),
            bw: s.querySelector('[data-testid=eqmap-r-top]') ? Number(s.querySelector('[data-testid=eqmap-r-top]').getAttribute('width')) : 0,
            st: [...s.querySelectorAll('[data-testid=eqmap-r-st]')].map((r) => ({ k: r.dataset.state, v: Number(r.dataset.v) })) })),
            says: el.querySelectorAll('[data-testid=eqmap-r-say]').length, dd: el.querySelectorAll('dd').length, keys: [...el.querySelectorAll('[data-testid=eqmap-r-key]')].map((k) => ({ k: k.dataset.state, v: Number(k.dataset.v) })), cut: cut(el) }; }, cutIn.toString());
        if (!a) check(`#19 현상 지도 '결과'${tag}: the map answer was not seen`, false, null);
        else {
          let hi = 0; for (const c of Object.values(a.cells)) if (c.v != null && c.v > hi) hi = c.v; hi = Math.max(0.1, hi);
          const wantPh = a.cols.map((c) => { const st = {}; let top = null, n = 0;
            for (const r of a.rows) { const x = a.cells[`${r.id}|${c.id}`]; if (!x) continue; st[x.state] = (st[x.state] ?? 0) + 1; if (x.state === 'some') { n += 1; if (!top || (x.v ?? 0) > top.v) top = { eq: r.id, v: x.v ?? 0 }; } }
            return { ph: c.id, n, top, st }; });
          const okPh = g.ph.length === wantPh.length && g.ph.every((x, i) => { const w = wantPh[i]; return x.ph === w.ph && x.n === w.n && (w.top ? x.eq === w.top.eq && close(x.v, w.top.v, 1e-9) && close(x.bw, Math.max(1, (w.top.v / hi) * x.W)) : x.v == null && x.bw === 0)
            && x.st.length === Object.keys(w.st).length && x.st.every((s) => s.v === w.st[s.k]); });
          const all = {}; for (const c of Object.values(a.cells)) all[c.state] = (all[c.state] ?? 0) + 1;
          const okKeys = g.keys.length === Object.keys(all).length && g.keys.every((k) => k.v === all[k.k]);
          check(`#19 현상 지도 '결과'${tag}: rows ${g.ph.length} = phenomena · bars = the highest share (${g.ph.filter((x) => x.v != null).map((x) => `${x.ph} ${x.eq} ${(x.v * 100).toFixed(1)}`).join(' · ')} %) on the legend's scale ${(hi * 100).toFixed(1)} % · strips = the column's states · key totals = the cells (${Object.entries(all).map(([k, v]) => `${k} ${v}`).join(' · ')}) · words ${g.says} (one per phenomenon) · list words ${g.dd} · cut ${g.cut.length}`,
            okPh && okKeys && close(g.hi, hi, 1e-9) && g.says === g.ph.length && g.dd === 0 && g.cut.length === 0, { g: { ...g, ph: g.ph.slice(0, 3) }, wantPh: wantPh.slice(0, 3) });
        }
        await floorAll(rs, '#19');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_19_eqmap_result_bars_d1920.png` });
        await W.closeAll(p);
      }
      // ── N4 현상 지도 고른 칸 카드: the cell's value as a gauge (fill = v · whisker = lo ~ hi — the map's own cell) · its rolls as marks
      // (filled = hit · ring = none · grey = not read · — = not seen — the same /eqview/cell answer) · the roll list stays
      if (want('N4')) {
        await eqWin('open.eqmap', '[data-testid=eqgrid][data-ready="1"]');
        let cellAns = null; const onCell = async (r) => { if (/\/eqview\/cell\?/.test(r.url()) && r.status() === 200) cellAns = await r.json().catch(() => cellAns); }; p.on('response', onCell);
        const gd = p.getByTestId('eqgrid').first(), bb = await gd.boundingBox(), [kx, ky] = (await gd.getAttribute('data-k')).split('x').map(Number);
        let got = false;
        for (let i = 0; i < 24 && !got; i++) { cellAns = null; await p.mouse.click(bb.x + kx * (0.5 + (i % 8)), bb.y + ky * (0.5 + Math.floor(i / 8))); await p.waitForTimeout(700);
          if (await p.getByTestId('cell-card-gauge').count()) { await p.waitForSelector('[data-testid=cell-card][data-n]:not([data-n=""])', { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(400); got = true; } }
        p.off('response', onCell);
        if (!got) check(`N4 현상 지도 칸 카드${tag}: no cell with a value found in the first rows`, false, null);
        else {
          const card = p.getByTestId('cell-card').first();
          const g = await card.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), gg = el.querySelector('[data-testid=cell-card-gauge]'), ci = gg.querySelector('[data-testid=cell-card-gauge-ci]');
            return { eq: el.dataset.eq, ph: el.dataset.ph, v: gg.dataset.v, lo: gg.dataset.lo, hi: gg.dataset.hi, W0: Number(gg.dataset.w), fill: Number(gg.querySelector('[data-testid=cell-card-gauge-fill]').getAttribute('width')),
              x1: ci ? Number(ci.dataset.x1) : null, x2: ci ? Number(ci.dataset.x2) : null, num: gg.querySelector('span').textContent,
              marks: [...el.querySelectorAll('[data-testid=cell-card-mark]')].map((m) => ({ roll: m.dataset.roll, m: m.dataset.mark })), list: el.querySelectorAll('ol li button[data-roll]').length,
              read: !!el.querySelector('[data-testid=cell-card-read]'), cut: cut(el) }; }, cutIn.toString());
          const mc = eqAns.map?.map?.cells?.[`${g.eq}|${g.ph}`], bad = [], f = (v) => Math.max(0, Math.min(1, v));
          if (!mc) bad.push(`no map cell ${g.eq}|${g.ph}`);
          else { if (Number(g.v) !== mc.v || (g.lo === '' ? null : Number(g.lo)) != mc.lo || (g.hi === '' ? null : Number(g.hi)) != mc.hi) bad.push(`data ${g.v} ${g.lo} ${g.hi} ≠ ${mc.v} ${mc.lo} ${mc.hi}`);
            if (!close(g.fill, f(mc.v) * g.W0, 0.01)) bad.push(`fill ${g.fill}`);
            if (mc.lo != null && mc.hi != null ? !(close(g.x1, f(mc.lo) * g.W0, 0.01) && close(g.x2, f(mc.hi) * g.W0, 0.01)) : g.x1 != null) bad.push(`whisker ${g.x1} ~ ${g.x2}`);
            const pct = (v) => `${Math.round(v * 1000) / 10} %`; if (g.num !== `${mc.hit ?? 0} / ${mc.seen ?? 0} = ${pct(mc.v)}`) bad.push(`num '${g.num}'`); }
          const mk = (r) => (!r.read ? 'pending' : !r.seen ? 'unseen' : r.hit ? 'hit' : 'none'), rs = cellAns?.rolls ?? [];
          if (!cellAns) bad.push('cell answer not caught');
          if (g.marks.length !== rs.length || g.marks.some((m, i) => m.roll !== rs[i].roll || m.m !== mk(rs[i]))) bad.push(`marks ${g.marks.map((m) => m.m).join(',')} ≠ ${rs.map(mk).join(',')}`);
          if (g.list !== rs.length) bad.push(`list ${g.list}`); if (!g.read) bad.push('no 읽는 법'); if (g.cut.length) bad.push(`cut ${g.cut.length}`);
          const cnt = (k) => g.marks.filter((m) => m.m === k).length;
          check(`N4 현상 지도 칸 카드${tag} ${g.eq} · ${g.ph}: gauge ${(Number(g.v) * 100).toFixed(1)} % (${g.lo === '' ? '—' : (Number(g.lo) * 100).toFixed(1)} ~ ${g.hi === '' ? '—' : (Number(g.hi) * 100).toFixed(1)}) = map cell · '${g.num}' · marks ${g.marks.length} (hit ${cnt('hit')} · none ${cnt('none')} · pending ${cnt('pending')} · unseen ${cnt('unseen')}) = /eqview/cell rolls · list kept`, bad.length === 0, bad);
          await floorAll(card, 'N4');
          if (OUT && vw === 1920) await shot(card, { path: `${OUT}/R10_N4_eqmap_cellcard_d1920.png` });
        }
        await W.closeAll(p);
      }
      // ── N5 현상 지도 · 현상 지도 B '선택 항목': each pressed row's (· column's) highest cells — the words kept, each led by a bar on the
      // map's colour scale (length = v ÷ the legend's end (mapHi) × 40 · at least 1 px) — items = the same answer's cells (state some / told · top 4 · the words' order)
      if (want('N5')) {
        for (const k of ['eqmap', 'eqmapb']) {
          eqAns.map = null; eqAns.grid = null;
          await eqWin(`open.${k}`, 'main [data-testid=eqgrid][data-ready="1"]'); await detail();
          await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(500);
          const gd = p.locator('main [data-testid=eqgrid]').first(), [kx, ky] = (await gd.getAttribute('data-k')).split('x').map(Number), left = await p.locator('main [data-testid=eqgrid-rows]').first().boundingBox();
          await p.mouse.click(left.x + 20, left.y + ky * 0.5); await p.waitForTimeout(300);
          await p.keyboard.down(process.platform === 'darwin' ? 'Meta' : 'Control'); await p.mouse.click(left.x + 20, left.y + ky * 1.5); await p.keyboard.up(process.platform === 'darwin' ? 'Meta' : 'Control'); await p.waitForTimeout(900);
          const tid = k === 'eqmap' ? 'eqmap-pbars' : 'eqgrid-pbars', pk = p.getByTestId(k === 'eqmap' ? 'eqmap-picked' : 'eqgrid-picked').first();
          await pk.getByTestId(tid).waitFor({ timeout: 30000 });
          const g = await pk.evaluate((el, [cutSrc, tid]) => { const cut = new Function(`return ${cutSrc}`)(), b = el.querySelector(`[data-testid=${tid}]`);
            return { hi: Number(b.dataset.hi), W0: Number(b.dataset.w), lines: [...b.querySelectorAll(`[data-testid=${tid}-line]`)].map((l) => ({ id: l.dataset.id,
              items: [...l.querySelectorAll(`[data-testid=${tid}-item]`)].map((x) => ({ k: x.dataset.k, v: Number(x.dataset.v), len: Number(x.querySelector(`[data-testid=${tid}-bar]`).getAttribute('width')), txt: x.textContent })) })),
              read: !!b.querySelector(`[data-testid=${tid}-read]`), cut: cut(el) }; }, [cutIn.toString(), tid]);
          const a = k === 'eqmap' ? eqAns.map?.map : eqAns.grid?.map, bad = [];
          if (!a) bad.push('answer not caught');
          else {
            let hi = 0; for (const c of Object.values(a.cells)) if (c.v != null && c.v > hi) hi = c.v; hi = Math.max(0.1, hi);
            if (!close(g.hi, hi, 1e-12)) bad.push(`scale ${g.hi} ≠ ${hi}`);
            const ok = (x) => (k === 'eqmap' ? x && x.state === 'some' : x && !['none', 'pending', 'short'].includes(x.state) && x.v != null);
            if (g.lines.length !== 2) bad.push(`lines ${g.lines.length}`);
            for (const l of g.lines) { const want = a.cols.map((c) => ({ c: c.id, x: a.cells[`${l.id}|${c.id}`] })).filter((h) => ok(h.x)).sort((p1, p2) => (p2.x.v ?? 0) - (p1.x.v ?? 0)).slice(0, 4);
              if (l.items.length !== want.length) bad.push(`${l.id} items ${l.items.length} ≠ ${want.length}`);
              l.items.forEach((it, i) => { const w = want[i]; if (!w) return; const f = Math.max(0, Math.min(1, (w.x.v ?? 0) / hi));
                if (it.k !== w.c || !close(it.v, w.x.v ?? 0, 1e-12)) bad.push(`${l.id} #${i} ${it.k} ${it.v}`);
                if (!close(it.len, f > 0 ? Math.max(1, f * g.W0) : 0, 0.01)) bad.push(`${l.id} #${i} len ${it.len}`); }); }
          }
          if (!g.read) bad.push('no 읽는 법'); if (g.cut.length) bad.push(`cut ${g.cut.length}`);
          check(`N5 ${k} '선택 항목'${tag}: ${g.lines.map((l) => `${l.id}: ${l.items.map((x) => `${x.k} ${(x.v * 100).toFixed(1)}`).join(' · ') || '없음'}`).join(' | ')} = the answer's cells (top 4) · bar = v ÷ ${(g.hi * 100).toFixed(1)} % × ${g.W0} · cut 0`, bad.length === 0, bad);
          await floorAll(pk, `N5 ${k}`);
          if (OUT && vw === 1920) await shot(pk, { path: `${OUT}/R10_N5_${k}_picked_bars_d1920.png` });
          await W.closeAll(p);
        }
      }
      // ── #23 관리도(설비) '결과': one control strip — points = the answer's · red = outside (= '한계 밖 롤 n' — the body's limits) ·
      // change marks = the answer's change (not when split) · model words only in balloons · the outside rolls' table behind 자세히
      if (want(23)) {
        await fresh(); await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
        const eqRows = p.locator('[role=treeitem][aria-level="2"]'), cands = [];
        for (let i = 0; i < Math.min(40, await eqRows.count()) && cands.length < 4; i++) { const n = Number(((await eqRows.nth(i).innerText()) ?? '').match(/롤\s*(\d+)/)?.[1] ?? 0); if (n >= 8) cands.push(i); }
        let shotDone = false;
        for (const [ci, at] of cands.entries()) {
          if (ci > 0 && vw !== 1920) break;
          await W.closeAll(p); eqAns.control = null; await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await eqRows.nth(at).click(); await p.waitForTimeout(300);
          await p.locator('.core-ribbon [data-cmd="open.eqcontrol"]').first().click(); await p.getByTestId('eqcontrol-pt').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(1000);
          await detail(); const rs = p.getByTestId('eqcontrol-result').first(); await rs.getByTestId('eqcontrol-r-svg').waitFor({ timeout: 60000 });
          const a = eqAns.control;
          const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
            return { svgs: el.querySelectorAll('svg').length, split: el.dataset.split === '1', pts: [...el.querySelectorAll('[data-testid=eqcontrol-r-pt]')].map((c) => ({ r: c.dataset.roll, v: Number(c.dataset.v), out: c.dataset.out === '1' })),
              chg: [...el.querySelectorAll('[data-testid=eqcontrol-r-change]')].map((c) => c.dataset.roll), lims: el.querySelectorAll('[data-testid=eqcontrol-r-lim]').length,
              drawn: (() => { const band = el.querySelector('[data-testid=eqcontrol-r-lim]:not([data-model]) rect'), ms = Object.fromEntries([...el.querySelectorAll('[data-testid=eqcontrol-r-lim][data-model]')].map((g) => [g.dataset.model, [...g.querySelectorAll('line')].slice(0, 2).map((l) => Number(l.getAttribute('y1')))]));
                return [...el.querySelectorAll('[data-testid=eqcontrol-r-pt]')].map((c) => { const cy = Number(c.getAttribute('cy')); let lo = null, hi = null;
                  if (band) { lo = Number(band.getAttribute('y')); hi = lo + Number(band.getAttribute('height')); } else if (ms[c.dataset.model]) { const [a1, a2] = ms[c.dataset.model]; lo = Math.min(a1, a2); hi = Math.max(a1, a2); }
                  return { r: c.dataset.roll, outside: lo != null && (cy < lo - 0.01 || cy > hi + 0.01), mark: c.dataset.out === '1', gap: lo == null ? null : Math.min(cy - lo, hi - cy) }; }); })(),
              head: el.querySelector('.t-label')?.textContent ?? '', text: el.innerText, folded: !el.querySelector('details[data-testid=eqcontrol-r-more][open]'), cut: cut(el) }; }, cutIn.toString());
          if (!a) { check(`#23 관리도 '결과'${tag}: the control answer was not seen`, false, null); break; }
          const models = [...new Set(a.points.map((x) => x.product))], split = a.limits === 'model' && !!a.by_model && !(models.length > 0 && models.every((m) => a.by_model[m]?.few));
          const outRolls = split ? new Set(Object.values(a.by_model).flatMap((m) => (m.out ?? []).map((i) => m.points[i]?.roll))) : new Set((a.out ?? []).map((i) => a.points[i].roll));
          const wantOut = a.points.filter((x) => outRolls.has(x.roll)).length, gotOut = g.pts.filter((x) => x.out).length, headN = Number((g.head.match(/한계 밖 롤 (\d+)/) ?? [])[1]);
          const wantChg = !split && a.change ? [a.change.roll] : [];
          const ok = g.svgs === 1 && g.split === split && g.pts.length === a.points.length && g.pts.every((x, i) => x.r === a.points[i].roll && close(x.v, a.points[i].v, 1e-9) && x.out === outRolls.has(x.r))
            && gotOut === wantOut && headN === wantOut && g.chg.join('|') === wantChg.join('|') && g.lims >= (split ? 1 : a.ucl != null ? 1 : 0)
            && (models.length < 2 || models.every((m) => !g.text.includes(m))) && g.folded && g.cut.length === 0;
          const mism = g.drawn.filter((x) => x.outside !== x.mark), nearest = g.drawn.reduce((m, x) => (x.gap != null && x.gap < m ? x.gap : m), Infinity);
          check(`#23 관리도 '결과'${tag} (${a.eq}): every point drawn outside the band / model lines has the out mark and every marked point is drawn outside — mismatches ${mism.length} (nearest point to a limit ${nearest.toFixed(2)} px inside)`, mism.length === 0, { mism });
          check(`#23 관리도 '결과'${tag} (${a.eq} · ${split ? '모델마다' : '설비 한계'}): points ${g.pts.length} = the answer's · red ${gotOut} = '한계 밖 롤 ${headN}' = the limits' outside ${wantOut} · change marks ${g.chg.length} = ${wantChg.length} · limit marks ${g.lims} · model words visible 0 (${models.length} models in balloons) · table behind 자세히 · cut ${g.cut.length}`, ok, { g: { ...g, pts: g.pts.slice(0, 3), text: g.text.slice(0, 200) }, wantOut, wantChg });
          await floorAll(rs, '#23');
          if (OUT && vw === 1920 && !shotDone && (gotOut > 0 || g.chg.length > 0 || ci === cands.length - 1)) { await shot(rs, { path: `${OUT}/R10_23_eqcontrol_result_strip_d1920.png` }); shotDone = true; }
          if (shotDone) break;
        }
        await W.closeAll(p);
      }
      // ── #13 실험 후보 '결과': the rows by class as one stacked bar (설비 순위's #9 · part = rows[].rank.cls count ÷ the rows) · one condition line
      if (want(13)) {
        eqAns.candidates = null; await eqWin('open.eqcand', '[data-testid=eqcand-body]'); await p.waitForTimeout(1500); await detail();
        const rs = p.getByTestId('eqcand-result').first(); await rs.getByTestId('eqcand-cls-svg').waitFor({ timeout: 60000 });
        const a = eqAns.candidates;
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), sv = el.querySelector('[data-testid=eqcand-cls-svg]');
          return { n: Number(el.dataset.n), W: Number(sv.dataset.w), svgs: el.querySelectorAll('svg').length, dd: el.querySelectorAll('dd').length,
            segs: [...sv.querySelectorAll('[data-testid=eqcand-cls-seg]')].map((r) => ({ c: r.dataset.cls, v: Number(r.dataset.v), w: Number(r.getAttribute('width')), tip: r.querySelector('title')?.textContent ?? '' })),
            keys: [...el.querySelectorAll('[data-testid=eqcand-cls-key]')].map((k) => k.textContent.trim()), cut: cut(el) }; }, cutIn.toString());
        if (!a) check(`#13 실험 후보 '결과'${tag}: the candidates answer was not seen`, false, null);
        else {
          const by = {}; for (const r of a.rows) { const c = r.rank?.cls ?? '판정 없음'; by[c] = (by[c] ?? 0) + 1; }
          const order = ['문제', '보통', '우수', '표본 적음', '자료 부족', '판정 없음'].filter((k) => by[k]);
          const ok = g.svgs === 1 && g.n === a.rows.length && g.segs.length === order.length && g.segs.every((x, i) => x.c === order[i] && x.v === by[x.c] && close(x.w / g.W, by[x.c] / g.n, 0.005) && x.tip === `${x.c} ${x.v} / ${g.n}`)
            && g.keys.join('|') === order.join('|') && g.dd <= 1 && g.cut.length === 0;
          check(`#13 실험 후보 '결과'${tag}: one stacked bar · ${g.segs.map((x) => `${x.c} ${x.v}`).join(' · ')} = rows[].rank.cls ÷ ${g.n} rows · counts in balloons · key words only · condition lines ${g.dd} · cut ${g.cut.length}`, ok, { g, by });
        }
        await floorAll(rs, '#13');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_13_eqcand_result_cls_d1920.png` });
        await W.closeAll(p);
      }
      // ── #14 · 차례 36 실험 후보 · 설비 순위 '선택 항목': the pressed row's effect as #8's interval bar (● = effect · ends = ci · 0 tick) and
      // the bars under the cut ÷ expected as one gauge (= bad_ratio · scale 0 ~ max(2, it) · tick = 1) — one number line; also at a narrow detail pane (270 px · nothing cut)
      if (want(14)) {
        const readPick = async (pk, id) => pk.evaluate((el, [id, cutSrc]) => { const cut = new Function(`return ${cutSrc}`)();
          const s = el.querySelector(`[data-testid=${id}-eff-bar]`), ci = s?.querySelector(`[data-testid=${id}-eff-ci]`), dot = s?.querySelector(`[data-testid=${id}-eff-dot]`), z = s?.querySelector(`[data-testid=${id}-eff-zero]`);
          const gg = el.querySelector(`[data-testid=${id}-bad]`), gf = el.querySelector(`[data-testid=${id}-bad-fill]`), gs = el.querySelector(`[data-testid=${id}-bad-svg]`);
          return { eq: el.dataset.eq, bars: el.querySelectorAll(`[data-testid=${id}-eff-bar]`).length, gauges: el.querySelectorAll(`[data-testid=${id}-bad]`).length,
            effect: s?.dataset.effect, lo: s?.dataset.lo, hi: s?.dataset.hi, cls: s?.dataset.cls, m: Number(s?.dataset.m), x0: Number(s?.dataset.x0), w: Number(s?.dataset.w),
            cx: dot ? Number(dot.getAttribute('cx')) : null, x1: ci ? Number(ci.getAttribute('x1')) : null, x2: ci ? Number(ci.getAttribute('x2')) : null, zx: z ? Number(z.getAttribute('x1')) : null,
            ga: gg ? Number(gg.dataset.a) : null, gw: gs ? Number(gs.dataset.w) : null, fw: gf ? Number(gf.getAttribute('width')) : null, mx: Number(el.querySelector(`[data-testid=${id}-bad-mark]`)?.getAttribute('x1') ?? NaN),
            numLines: el.querySelectorAll(`[data-testid=${id}-eff] .t-body`).length, effWords: [...el.querySelectorAll('dd')].some((d) => /%p \(/.test(d.textContent || '')), cut: cut(el) }; }, [id, cutIn.toString()]);
        const judge = (g, k) => { const X = (v) => g.x0 + Math.max(0, Math.min(1, (v + g.m) / (2 * g.m))) * g.w;
          return g.bars === 1 && close(g.effect, k.effect, 1e-9) && close(g.lo, k.ci_lo, 1e-9) && close(g.hi, k.ci_hi, 1e-9) && g.cls === k.cls && close(g.cx, X(k.effect)) && close(g.x1, X(k.ci_lo)) && close(g.x2, X(k.ci_hi)) && close(g.zx, X(0))
            && (k.bad_ratio == null ? g.gauges === 0 : g.gauges === 1 && close(g.ga, k.bad_ratio, 1e-12) && close(g.fw, (k.bad_ratio / Math.max(2, k.bad_ratio)) * g.gw, 0.01) && close(g.mx, g.gw / Math.max(2, k.bad_ratio), 0.01)) && g.numLines === 1 && !g.effWords && g.cut.length === 0; };
        const narrow = async (pk, id, name) => { const was = await p.evaluate(() => { const d = document.querySelector('[data-testid=detail]'); const w = d.style.width; d.style.width = '270px'; return w; }); await p.waitForTimeout(700);
          const g = await readPick(pk, id); await p.evaluate((w) => { document.querySelector('[data-testid=detail]').style.width = w; }, was); await p.waitForTimeout(400); return g; };
        for (const [cmd, ready, rowSel, id] of [['open.eqrank', '[data-testid=eqrank-body] [data-testid=box-row]', '[data-testid=eqrank-body] [data-testid=box-row]', 'eqrank-pick'], // (the boxes first — rows = box-row · data-key · data-mark)
          ['open.eqcand', '[data-testid=eqcand-row]', '[data-testid=eqcand-row]', 'eqcand-pick']]) {
          eqAns.candidates = null; await eqWin(cmd, ready);
          const ds = await p.evaluate(() => (document.querySelector('[role=treeitem][aria-level="1"]')?.id ?? '').replace(/^tree-/, '').split(/[|/]/)[0]);
          const api = await p.evaluate(async ([u, d]) => (await (await fetch(`${u}&dataset=${encodeURIComponent(d)}`)).json()), [cmd === 'open.eqrank' ? '/api/compare?cut=C' : '/api/eqview/candidates?cut=C&ph=settle', ds]); // (the window's own question — the whole data set · C · settle)
          const prefer = (cmd === 'open.eqrank' ? (api?.effects ?? []).map((e) => [e.equip, e.bad_ratio]) : (api?.rows ?? []).map((r) => [r.equip, r.rank?.bad_ratio])).filter(([, v]) => v != null).sort((a, b) => (b[1] > 0) - (a[1] > 0)).map(([e]) => e); // (a row with the gauge first)
          const eq = await p.evaluate(([sel, pref]) => { const all = [...document.querySelectorAll(sel)].filter((x) => ['문제', '보통', '우수'].includes(x.dataset.cls ?? x.dataset.mark)), id = (x) => x.dataset.equip ?? x.dataset.key;
            const r = pref.map((e) => all.find((x) => id(x) === e)).find(Boolean) ?? all[0]; r?.dispatchEvent(new MouseEvent('click', { bubbles: true })); return r ? id(r) : null; }, [rowSel, prefer]);
          await p.waitForTimeout(600); await detail(); await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(800);
          const pk = p.getByTestId(`${id}ed`).first(); await pk.getByTestId(`${id}-eff-bar`).waitFor({ timeout: 30000 }).catch(() => {});
          const k = cmd === 'open.eqrank' ? api?.effects?.find((e) => e.equip === eq) : api?.rows?.find((r) => r.equip === eq)?.rank;
          const g = await readPick(pk, id), gn = vw === 1920 ? await narrow(pk, id) : g;
          const name = cmd === 'open.eqrank' ? '설비 순위' : '실험 후보';
          if (!k) check(`#14 ${name} '선택 항목'${tag}: the answer for ${eq} was not seen`, false, null);
          else check(`#14 ${name} '선택 항목'${tag} ${eq}: one ci bar · ● ${Number(g.effect).toFixed(2)} = effect · ends ${Number(g.lo).toFixed(2)} ~ ${Number(g.hi).toFixed(2)} = ci · ${g.cls} · gauge ${g.ga == null ? '—' : g.ga.toFixed(2) + '배'} = bad_ratio (tick = 1) · number lines ${g.numLines} · effect words in rows ${g.effWords} · cut ${g.cut.length}${vw === 1920 ? ` · at 270 px cut ${gn.cut.length}` : ''}`,
            judge(g, k) && judge(gn, k), { g, k });
          await floorAll(pk, `#14${id}`);
          if (OUT && vw === 1920) { await shot(pk, { path: `${OUT}/R10_14_${id}_d1920.png` });
            const was = await p.evaluate(() => { const d = document.querySelector('[data-testid=detail]'); const w = d.style.width; d.style.width = '270px'; return w; }); await p.waitForTimeout(700);
            await shot(pk, { path: `${OUT}/R10_14_${id}_narrow270.png` }); await p.evaluate((w) => { document.querySelector('[data-testid=detail]').style.width = w; }, was); }
          await W.closeAll(p);
        }
      }
      // ── #15 손실 Pareto '결과': one small Pareto — columns = factors (data-v = share · height = share ÷ the largest) · the running line ends
      // at 100 (cum) · the first k coloured = '80 % 까지 k' (vitalFew) · no name words
      if (want(15)) {
        eqAns.pareto = null; await eqWin('open.eqpareto', '[data-testid=eqpareto-body][data-n]:not([data-n="0"])'); await detail();
        const rs = p.getByTestId('eqpareto-result').first(); await rs.getByTestId('eqpareto-r-svg').waitFor({ timeout: 60000 });
        const a = eqAns.pareto;
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), sv = el.querySelector('[data-testid=eqpareto-r-svg]');
          return { svgs: el.querySelectorAll('svg').length, few: Number(el.dataset.few), h: Number(sv.dataset.h), head: el.querySelector('[data-testid=eqpareto-r-head]').textContent,
            bars: [...sv.querySelectorAll('[data-testid=eqpareto-r-bar]')].map((r) => ({ k: r.dataset.factor, v: Number(r.dataset.v), cum: Number(r.dataset.cum), few: r.dataset.few === '1', hh: Number(r.getAttribute('height')), fill: r.getAttribute('fill') })),
            end: Number(sv.querySelector('[data-testid=eqpareto-r-cum]').dataset.end), pts: sv.querySelector('[data-testid=eqpareto-r-cum]').getAttribute('points').split(' ').length, text: el.innerText, cut: cut(el) }; }, cutIn.toString());
        if (!a) check(`#15 손실 Pareto '결과'${tag}: the pareto answer was not seen`, false, null);
        else {
          const i80 = a.factors.findIndex((x) => x.cum >= 80), k = i80 < 0 ? a.factors.length : i80 + 1, mx = a.factors.reduce((m, x) => Math.max(m, x.share), 0);
          const ok = g.svgs === 1 && g.bars.length === a.factors.length && g.bars.every((b, i) => b.k === a.factors[i].factor && close(b.v, a.factors[i].share, 1e-9) && close(b.cum, a.factors[i].cum, 1e-9) && b.few === i < k && close(b.hh, (a.factors[i].share / mx) * g.h))
            && new Set(g.bars.filter((b) => b.few).map((b) => b.fill)).size <= 1 && g.bars.filter((b) => b.few).every((b) => !g.bars.some((o) => !o.few && o.fill === b.fill))
            && g.few === k && g.head.includes(`${k} 개`) && close(g.end, 100, 0.6) && g.pts === a.factors.length && a.factors.every((x) => !g.text.includes(x.name)) && g.cut.length === 0;
          check(`#15 손실 Pareto '결과'${tag}: columns ${g.bars.length} = factors · heights = share ÷ the largest · running line ends ${g.end.toFixed(1)} · coloured ${g.bars.filter((b) => b.few).length} = '80 % 까지 ${k}' · name words 0 · cut ${g.cut.length}`, ok, { g: { ...g, bars: g.bars.slice(0, 3), text: g.text.slice(0, 160) }, k });
        }
        await floorAll(rs, '#15');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_15_eqpareto_result_pareto_d1920.png` });
        await W.closeAll(p);
      }
      // ── #16 설비 × 요인 '결과': per factor one split bar — left = the equipment apart below (interval off 0 · diff < 0) · right = above ·
      // one scale (the longest half = the largest count) · no '다름' words
      // ── #17 · 차례 37 설비 × 요인 '선택 항목': the factors told apart (up to six, largest first) as cmp-factor rows — ● = diff_pp · ends =
      // ci (one axis on 0) · bar n in the balloon · no factor word rows (the '± x %p (lo ~ hi) · bar n' lines gone) · also at 270 px
      if (want(17)) {
        eqAns.profiles = null; await eqWin('open.eqfactors', '[data-testid=eqfactors-row]');
        const a = eqAns.profiles, eq = await p.evaluate(() => { const rows = [...document.querySelectorAll('[data-testid=eqfactors-row]')];
          const r = rows.find((x) => [...x.querySelectorAll('[data-testid=eqfactors-cell]')].filter((c) => c.dataset.faded === '0').length >= 2) ?? rows[0];
          r.dispatchEvent(new MouseEvent('click', { bubbles: true })); return r.dataset.equip; });
        await p.waitForTimeout(600); await detail(); await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(800);
        const pk = p.getByTestId('eqfactors-picked').first(); await pk.getByTestId('cmp-factor').first().waitFor({ timeout: 30000 }).catch(() => {});
        const read = (el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), box = el.querySelector('[data-testid=eqfactors-p-rows]');
          const m = Number(box?.dataset.m), x0 = Number(box?.dataset.x0), w = Number(box?.dataset.w);
          return { m, x0, w, rows: [...el.querySelectorAll('[data-testid=cmp-factor]')].map((s) => ({ k: s.dataset.factor, v: Number(s.dataset.v), lo: Number(s.dataset.lo), hi: Number(s.dataset.hi), n: Number(s.dataset.n),
            cx: Number(s.querySelector('[data-testid=cmp-factor-dot]').getAttribute('cx')), x1: Number(s.querySelector('[data-testid=cmp-factor-ci]').getAttribute('x1')), x2: Number(s.querySelector('[data-testid=cmp-factor-ci]').getAttribute('x2')),
            zx: Number(s.querySelector('[data-testid=cmp-factor-zero]').getAttribute('x1')), tip: s.querySelector('title')?.textContent ?? '' })),
            wordRows: [...el.querySelectorAll('dd')].filter((d) => /%p \(/.test(d.textContent || '')).length, cut: cut(el) }; };
        const g = await pk.evaluate(read, cutIn.toString());
        let gn = g; if (vw === 1920) { const was = await p.evaluate(() => { const d = document.querySelector('[data-testid=detail]'); const w = d.style.width; d.style.width = '270px'; return w; }); await p.waitForTimeout(700);
          gn = await pk.evaluate(read, cutIn.toString()); if (OUT) await shot(pk, { path: `${OUT}/R10_17_eqfactors_picked_narrow270.png` });
          await p.evaluate((w) => { document.querySelector('[data-testid=detail]').style.width = w; }, was); await p.waitForTimeout(400); }
        if (!a) check(`#17 설비 × 요인 '선택 항목'${tag}: the profiles answer was not seen`, false, null);
        else {
          const want17 = a.factors.map((f) => ({ f, c: a.cells[`${eq}|${f.factor}`] })).filter((x) => x.c && !(x.c.ci_lo < 0 && x.c.ci_hi > 0)).sort((x, y) => Math.abs(y.c.diff_pp) - Math.abs(x.c.diff_pp)).slice(0, 6);
          const X = (v) => g.x0 + Math.max(0, Math.min(1, (v + g.m) / (2 * g.m))) * g.w;
          const ok = g.rows.length === want17.length && g.rows.every((r, i) => { const c = want17[i].c; return r.k === want17[i].f.factor && close(r.v, c.diff_pp, 1e-9) && close(r.lo, c.ci_lo, 1e-9) && close(r.hi, c.ci_hi, 1e-9) && r.n === c.n
            && close(r.cx, X(c.diff_pp)) && close(r.x1, X(Math.min(c.ci_lo, c.ci_hi))) && close(r.x2, X(Math.max(c.ci_lo, c.ci_hi))) && close(r.zx, X(0)) && r.tip.includes(`bar ${c.n}`); });
          check(`#17 설비 × 요인 '선택 항목'${tag} ${eq}: cmp-factor rows ${g.rows.length} = the factors told apart (≤ 6, largest first) · ● = diff_pp · ends = ci · bar n in the balloon · word rows ${g.wordRows} · cut ${g.cut.length}${vw === 1920 ? ` · at 270 px cut ${gn.cut.length}` : ''}`,
            ok && g.rows.length > 0 && g.wordRows === 0 && g.cut.length === 0 && gn.cut.length === 0, { g: { ...g, rows: g.rows.slice(0, 2) }, want: want17.slice(0, 2).map((x) => x.c) });
        }
        await floorAll(pk, '#17');
        if (OUT && vw === 1920) await shot(pk, { path: `${OUT}/R10_17_eqfactors_picked_rows_d1920.png` });
        await W.closeAll(p);
      }
      if (want(16)) {
        eqAns.profiles = null; await eqWin('open.eqfactors', '[data-testid=eqfactors-row]'); await detail();
        const rs = p.getByTestId('eqfactors-result').first(); await rs.getByTestId('eqfactors-r-split').first().waitFor({ timeout: 60000 });
        const a = eqAns.profiles;
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
          return { svgs: el.querySelectorAll('svg').length, sp: [...el.querySelectorAll('[data-testid=eqfactors-r-split]')].map((s) => ({ k: s.dataset.factor, lo: Number(s.dataset.lo), hi: Number(s.dataset.hi), W: Number(s.getAttribute('width')),
            lw: Number(s.querySelector('[data-testid=eqfactors-r-lo]')?.getAttribute('width') ?? 0), hw: Number(s.querySelector('[data-testid=eqfactors-r-hi]')?.getAttribute('width') ?? 0) })), text: el.innerText, cut: cut(el) }; }, cutIn.toString());
        if (!a) check(`#16 설비 × 요인 '결과'${tag}: the profiles answer was not seen`, false, null);
        else {
          const want16 = a.factors.map((f) => { let lo = 0, hi = 0; for (const e of a.rows) { const c = a.cells[`${e}|${f.factor}`]; if (c && !(c.ci_lo < 0 && c.ci_hi > 0)) { if (c.diff_pp < 0) lo += 1; else hi += 1; } } return { k: f.factor, lo, hi }; });
          const m = want16.reduce((x, w) => Math.max(x, w.lo, w.hi), 0), half = g.sp.length ? g.sp[0].W / 2 - 2 : 0;
          const ok = g.svgs === g.sp.length && g.sp.length === a.factors.length && g.sp.every((x, i) => x.k === want16[i].k && x.lo === want16[i].lo && x.hi === want16[i].hi && close(x.lw, m ? (x.lo / m) * half : 0) && close(x.hw, m ? (x.hi / m) * half : 0))
            && !/다름/.test(g.text) && g.cut.length === 0;
          check(`#16 설비 × 요인 '결과'${tag}: split bars ${g.sp.length} = factors · ends ${g.sp.slice(0, 4).map((x) => `${x.lo}|${x.hi}`).join(' · ')} … = the equipment apart below · above · one scale (largest ${m}) · '다름' words 0 · cut ${g.cut.length}`, ok, { sp: g.sp.slice(0, 4), want: want16.slice(0, 4), text: g.text.slice(0, 160) });
        }
        await floorAll(rs, '#16');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_16_eqfactors_result_split_d1920.png` });
        await W.closeAll(p);
      }
      // ── #18 레벨 기여 '결과' · '선택 항목': per index one 100 % bar — four parts = row[PARTS] (sum 100 ± 1) · the largest part deep
      // (= the words' 'biggest' — the first on a tie) · width = share ÷ 100 × the bar · '가장 큼' words 0 · one data line
      if (want(18)) {
        eqAns.levels = null; await eqWin('open.eqlevels', '[data-testid=eqlevels-row]'); await detail();
        const rs = p.getByTestId('eqlevels-result').first(); await rs.getByTestId('eqlevels-r-bar').first().waitFor({ timeout: 60000 });
        const a = eqAns.levels;
        const read = (el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
          return { svgs: el.querySelectorAll('svg').length, dd: el.querySelectorAll('dd').length, text: el.innerText, bars: [...el.querySelectorAll('[data-testid=eqlevels-r-bar]')].map((s) => ({ k: s.dataset.index, W: Number(s.dataset.w), big: s.dataset.big,
            segs: [...s.querySelectorAll('[data-testid=eqlevels-r-seg]')].map((r) => ({ part: r.dataset.part, v: Number(r.dataset.v), big: r.dataset.big === '1', w: Number(r.getAttribute('width')), op: Number(r.getAttribute('fill-opacity')) })) })), cut: cut(el) }; };
        const P4 = ['eq', 'model', 'roll', 'bar'], bigOf = (r) => P4.reduce((x, y) => (r[y] > r[x] ? y : x), P4[0]);
        const same = (b, r) => b.k === r.index && b.segs.length === 4 && b.segs.every((x, i) => x.part === P4[i] && close(x.v, r[P4[i]], 1e-9) && close(x.w, (r[P4[i]] / 100) * b.W) && x.big === (x.part === bigOf(r)) && (x.big ? x.op === 1 : x.op < 1))
          && b.big === bigOf(r) && close(b.segs.reduce((m, x) => m + x.v, 0), 100, 1);
        const g = await rs.evaluate(read, cutIn.toString());
        if (!a) check(`#18 레벨 기여 '결과'${tag}: the levels answer was not seen`, false, null);
        else {
          const ok = g.bars.length === a.rows.length && g.svgs === g.bars.length && g.bars.every((b, i) => same(b, a.rows[i])) && !/가장 큼/.test(g.text) && g.dd <= 1 && g.cut.length === 0;
          check(`#18 레벨 기여 '결과'${tag}: bars ${g.bars.length} = indices · parts = row[eq · model · roll · bar] (sum 100 ± 1) · deep = the largest (${g.bars.slice(0, 4).map((b) => `${b.k.split('_')[0]} ${b.big}`).join(' · ')} …) · '가장 큼' words 0 · lines ${g.dd} · cut ${g.cut.length}`, ok, { bars: g.bars.slice(0, 2), rows: a.rows.slice(0, 2), text: g.text.slice(0, 160) });
        }
        await floorAll(rs, '#18');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_18_eqlevels_result_bars_d1920.png` });
        // '선택 항목': a row pressed → its bar (the same parts) · no % lines
        const row = p.getByTestId('eqlevels-row').nth(1), k = await row.getAttribute('data-index'); await row.click(); await p.waitForTimeout(600);
        await p.locator('[role=tab][id=dtab-picked]').first().click(); await p.waitForTimeout(700);
        const pk = p.getByTestId('eqlevels-picked').first(); await pk.getByTestId('eqlevels-r-bar').waitFor({ timeout: 30000 });
        const g2 = await pk.evaluate(read, cutIn.toString()), r2 = a?.rows.find((r) => r.index === k);
        check(`#18 레벨 기여 '선택 항목'${tag} (${k}): one bar = the row's four parts · deep ${g2.bars[0]?.big} = the largest · % words 0 · cut ${g2.cut.length}`,
          !!r2 && g2.bars.length === 1 && same(g2.bars[0], r2) && !/\d+ %/.test(g2.text) && g2.cut.length === 0, { g2, r2 });
        await floorAll(pk, '#18p');
        if (OUT && vw === 1920) await shot(pk, { path: `${OUT}/R10_18_eqlevels_picked_bar_d1920.png` });
        await W.closeAll(p);
      }
      // ── #20 현상 지도 B · 설비 × 모델 비교 '결과': the cells with a value on one dot strip — dots = the told cells (data-v) · ▼ · ▲ = the
      // lowest · highest (the words' picks) at the strip's ends · every dot drawn between the two marks · the hi / lo lines gone
      if (want(20)) {
        for (const k of ['eqmapb', 'eqcompare']) {
          eqAns.grid = null; await eqWin(`open.${k}`, 'main [data-testid=eqgrid][data-ready="1"]'); await detail();
          const rs = p.getByTestId('eqgrid-result').first(); await rs.waitFor({ timeout: 60000 }); await p.waitForTimeout(800);
          const a = eqAns.grid?.map;
          const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), sv = el.querySelector('[data-testid=eqgrid-r-strip]');
            const mx = (q) => { const m = sv?.querySelector(q); if (!m) return null; const xs = m.getAttribute('d').match(/^M([\d.-]+)/); return { k: m.dataset.k, v: Number(m.dataset.v), x: Number(xs[1]) + 5 }; };
            return { svgs: el.querySelectorAll('svg').length, told: Number(el.dataset.told), x0: sv ? Number(sv.dataset.x0) : null, w: sv ? Number(sv.dataset.w) : null,
              dots: sv ? [...sv.querySelectorAll('[data-testid=eqgrid-r-dot]')].map((c) => ({ k: c.dataset.k, v: Number(c.dataset.v), x: Number(c.getAttribute('cx')) })) : [],
              lo: mx('[data-testid=eqgrid-r-lo]'), hi: mx('[data-testid=eqgrid-r-hi]'), dts: [...el.querySelectorAll('dt')].map((x) => x.textContent), cut: cut(el) }; }, cutIn.toString());
          if (!a) { check(`#20 ${k} '결과'${tag}: the grid answer was not seen`, false, null); await W.closeAll(p); continue; }
          const told = Object.entries(a.cells).filter(([, x]) => x && !['none', 'pending', 'short'].includes(x.state) && x.v != null).map(([kk, x]) => ({ k: kk, v: x.v }));
          const srt = [...told].sort((x, y) => y.v - x.v), wHi = srt[0], wLo = srt[srt.length - 1];
          const okDots = g.dots.length === told.length && g.dots.every((d, i) => d.k === told[i].k && close(d.v, told[i].v, 1e-9));
          const okEnds = !told.length ? g.svgs === 0 : g.lo && g.hi && g.lo.k === wLo.k && close(g.lo.v, wLo.v, 1e-9) && g.hi.k === wHi.k && close(g.hi.v, wHi.v, 1e-9)
            && (wHi.v > wLo.v ? close(g.lo.x, g.x0) && close(g.hi.x, g.x0 + g.w) : close(g.lo.x, g.hi.x));
          const between = g.lo && g.hi ? g.dots.filter((d) => d.x < g.lo.x - 0.01 || d.x > g.hi.x + 0.01).length : 0;
          const okWords = !g.dts.includes('가장 높은 칸') && !g.dts.includes('가장 낮은 칸') && g.dts.filter((x) => x === '칸').length <= 1;
          check(`#20 ${k} '결과'${tag}: dots ${g.dots.length} = the told cells · ▼ ${g.lo?.k} ${g.lo?.v.toFixed(3)} · ▲ ${g.hi?.k} ${g.hi?.v.toFixed(3)} = the lowest · highest at the strip's ends · dots outside the marks ${between} · hi / lo lines 0 · cells line ≤ 1 · cut ${g.cut.length}`,
            okDots && okEnds && between === 0 && okWords && g.cut.length === 0, { g: { ...g, dots: g.dots.slice(0, 3) }, wHi, wLo, told: told.length });
          await floorAll(rs, `#20${k}`);
          if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_20_${k}_result_strip_d1920.png` });
          await W.closeAll(p);
        }
      }
      // ── #22 원인 흐름 '결과': the rolls read as one gauge (n_read ÷ n_rolls) · the four largest flows as bars (links[].value · one
      // scale) · one words line (the third column)
      if (want(22)) {
        await fresh(); eqAns.flowmany = null; await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        await p.evaluate(() => { for (const el of document.querySelectorAll('*')) if (el.scrollTop > 0 && el.querySelector('[role=treeitem]')) el.scrollTop = 0; });
        await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(300);
        await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.causeflow"]').first().click();
        await p.waitForSelector('[data-testid=causeflow-body][data-total]', { timeout: 180000 }); await p.waitForTimeout(1500); await detail();
        const rs = p.getByTestId('causeflow-result').first(); await rs.getByTestId('causeflow-r-gauge').waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
        const a = eqAns.flowmany;
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), gg = el.querySelector('[data-testid=causeflow-r-gauge]');
          return { ga: Number(gg.dataset.a), gb: Number(gg.dataset.b), gw: Number(gg.querySelector('svg').dataset.w), fw: Number(gg.querySelector('[data-testid=causeflow-r-gauge-fill]').getAttribute('width')),
            bars: [...el.querySelectorAll('[data-testid=causeflow-r-bar]')].map((s) => ({ f: s.dataset.from, t: s.dataset.to, v: Number(s.dataset.v), W: Number(s.getAttribute('width')), len: Number(s.querySelector('rect').getAttribute('width')) })),
            dd: el.querySelectorAll('dd').length, short: !!el.querySelector('[data-testid=causeflow-r-short]'), cut: cut(el) }; }, cutIn.toString());
        if (!a) check(`#22 원인 흐름 '결과'${tag}: the flowmany answer was not seen`, false, null);
        else {
          const top = [...a.links].sort((x, y) => y.value - x.value).slice(0, 4), m = top.length ? top[0].value : 0;
          const okBars = !a.enough ? g.bars.length === 0 && g.short : g.bars.length === top.length && g.bars.every((b, i) => b.f === top[i].from && b.t === top[i].to && b.v === top[i].value && close(b.len, m > 0 ? (b.v / m) * b.W : 0));
          const ok = g.ga === a.n_read && g.gb === a.n_rolls && close(g.fw, a.n_rolls > 0 ? Math.min(1, a.n_read / a.n_rolls) * g.gw : 0) && okBars && g.dd <= 1 && g.cut.length === 0;
          check(`#22 원인 흐름 '결과'${tag}: gauge ${g.ga} / ${g.gb} = n_read / n_rolls (fill ${g.fw.toFixed(1)} of ${g.gw}) · bars ${g.bars.length} = links' largest ${top.length} (${g.bars.map((b) => b.v).join(' · ')}) on one scale · words lines ${g.dd} · cut ${g.cut.length}`, ok, { g, top, n: [a.n_read, a.n_rolls, a.enough] });
        }
        await floorAll(rs, '#22');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_22_causeflow_result_gauge_bars_d1920.png` });
        await W.closeAll(p);
      }
      // ── #24 설비 기록 '결과': the records as one bar a kind (data-v = the count of that kind · one scale) · the marks as one gauge
      // (hit ÷ seen — '나온 롤 a / 볼 수 있던 롤 b') · one words line (the changes) — two equipment · the mark set to 초반 자리 잡기
      if (want(24)) {
        await fresh(); eqAns.records = null; eqAns.rollmarks = null; await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
        await p.evaluate(() => { for (const el of document.querySelectorAll('*')) if (el.scrollTop > 0 && el.querySelector('[role=treeitem]')) el.scrollTop = 0; });
        const rows2 = p.locator('[role=treeitem][aria-level="2"]'); await rows2.nth(0).click(); await rows2.nth(1).click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] }); await p.waitForTimeout(300);
        await p.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click(); await p.getByTestId('tl-roll').first().waitFor({ timeout: 90000 }); await p.waitForTimeout(1000);
        await p.locator('[data-testid=eqtimeline-body] [data-testid=tl-mark-pick]').first().selectOption('settle'); await p.waitForTimeout(2500);
        await detail(); const rs = p.getByTestId('eqtimeline-result').first(); await rs.getByTestId('eqtimeline-r-marks').waitFor({ timeout: 60000 }); await p.waitForTimeout(800);
        const ar = eqAns.records, am = eqAns.rollmarks;
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), gg = el.querySelector('[data-testid=eqtimeline-r-marks]');
          return { kinds: [...el.querySelectorAll('[data-testid=eqtimeline-r-kind]')].map((s) => ({ k: s.dataset.kind, v: Number(s.dataset.v), W: Number(s.getAttribute('width')), len: Number(s.querySelector('rect').getAttribute('width')) })),
            ga: Number(gg.dataset.a), gb: Number(gg.dataset.b), gw: Number(gg.querySelector('svg').dataset.w), fw: Number(gg.querySelector('[data-testid=eqtimeline-r-marks-fill]').getAttribute('width')),
            dd: el.querySelectorAll('dd').length, text: el.innerText, cut: cut(el) }; }, cutIn.toString());
        if (!ar || !am) check(`#24 설비 기록 '결과'${tag}: the records / marks answer was not seen`, false, { ar: !!ar, am: !!am });
        else {
          const kinds = {}; for (const list of Object.values(ar.records ?? {})) for (const r of list) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
          const want24 = Object.entries(kinds).sort((x, y) => y[1] - x[1]), m = want24.length ? want24[0][1] : 0;
          const hit = am.rolls.filter((r) => r.state === 'hit').length, seen = am.rolls.filter((r) => r.state === 'hit' || r.state === 'none').length;
          const ok = g.kinds.length === want24.length && g.kinds.every((x, i) => x.k === want24[i][0] && x.v === want24[i][1] && close(x.len, m ? (x.v / m) * x.W : 0))
            && g.ga === hit && g.gb === seen && close(g.fw, seen ? (hit / seen) * g.gw : 0) && g.dd <= 1 && !/나온 롤 \d/.test(g.text) && g.cut.length === 0;
          check(`#24 설비 기록 '결과'${tag}: kind bars ${g.kinds.length} = the records' kinds (${g.kinds.map((x) => `${x.k} ${x.v}`).join(' · ')}) on one scale · gauge ${g.ga} / ${g.gb} = hit / seen (fill ${g.fw.toFixed(1)} of ${g.gw}) · words lines ${g.dd} · cut ${g.cut.length}`, ok, { g: { ...g, text: g.text.slice(0, 200) }, want24, hit, seen });
        }
        await floorAll(rs, '#24');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_24_eqtimeline_result_kinds_gauge_d1920.png` });
        await W.closeAll(p);
      }
      // ── #27 성분 비교 '결과': a block a group — 반복의 크기 bar (repeat.R span · one scale over the groups) · 일치도 · 반복의 몫 gauges
      // (median v2 · median v1.R on 0 ~ 100 · ticks 60 · 10) · V4 one line · V3 three bars (µm · one scale · pairs) · the table below
      if (want(27)) {
        await fresh(); eqAns.parts = null; await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
        await p.evaluate(() => { for (const el of document.querySelectorAll('*')) if (el.scrollTop > 0 && el.querySelector('[role=treeitem]')) el.scrollTop = 0; });
        const MOD = process.platform === 'darwin' ? 'Meta' : 'Control', rows3 = p.locator('[role=treeitem][aria-level="2"]');
        await rows3.nth(0).click(); await rows3.nth(1).click({ modifiers: [MOD] }); await rows3.nth(2).click({ modifiers: [MOD] }); await p.waitForTimeout(300);
        await p.locator('.core-ribbon [data-cmd="open.partcmp"]').first().click(); await p.waitForSelector('[data-testid=partcmp-panel]', { timeout: 120000 });
        await p.waitForSelector('[data-testid=partcmp-body][data-running="0"]', { timeout: 300000 }); await p.waitForTimeout(1500); await detail();
        const rs = p.getByTestId('partcmp-result').first(); await rs.getByTestId('partcmp-groupline').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(800);
        const a = eqAns.parts;
        const g = await rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)(), N = (x) => (x === '' || x == null ? NaN : Number(x));
          const w = (s, q) => Number(s?.querySelector(q)?.getAttribute('width') ?? NaN);
          return { groups: [...el.querySelectorAll('[data-testid=partcmp-groupline]')].map((b) => { const sz = b.querySelector('[data-testid=partcmp-r-size]'), ag = b.querySelector('[data-testid=partcmp-r-agree]'), v1 = b.querySelector('[data-testid=partcmp-r-v1]');
              return { id: b.dataset.g, rep: N(sz.dataset.v), repLen: w(sz, '[data-testid=partcmp-r-sizebar]'), W: Number(sz.dataset.w), agree: N(ag.dataset.v), agLen: w(ag, '[data-testid=partcmp-r-fill]'), agTick: Number(ag.querySelector('[data-testid=partcmp-r-tick]').dataset.v),
                v1: N(v1.dataset.v), v1Len: w(v1, '[data-testid=partcmp-r-fill]'), v1Tick: Number(v1.querySelector('[data-testid=partcmp-r-tick]').dataset.v), v4: b.querySelectorAll('[data-testid=partcmp-r-v4]').length }; }),
            v3: [...el.querySelectorAll('[data-testid=partcmp-r-v3]')].map((s) => ({ k: s.dataset.k, v: N(s.dataset.v), pairs: Number(s.dataset.pairs), len: w(s, 'rect'), W: Number(s.dataset.w) })),
            tables: el.querySelectorAll('[data-testid=partcmp-v1v2]').length, text: el.innerText, cut: cut(el) }; }, cutIn.toString());
        if (!a) check(`#27 성분 비교 '결과'${tag}: the parts answer was not seen`, false, null);
        else {
          const med = (xs) => { const v = xs.filter((x) => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : NaN; };
          const span = (R) => { let lo = Infinity, hi = -Infinity; for (const r of R) for (const x of r) if (x != null && Number.isFinite(x)) { lo = Math.min(lo, x); hi = Math.max(hi, x); } return hi >= lo ? hi - lo : NaN; };
          const want27 = a.groups.map((x) => ({ id: x.id, rep: span(x.repeat.R), agree: med(x.v2), v1: med(x.v1.map((y) => y.R)) }));
          const mRep = want27.reduce((m, x) => (Number.isFinite(x.rep) && x.rep > m ? x.rep : m), 0);
          const eqn = (x, y) => (Number.isNaN(x) && Number.isNaN(y)) || close(x, y, 1e-9), gl = (v, W) => (Number.isFinite(v) ? (Math.max(0, Math.min(100, v)) / 100) * W : 0);
          const okG = g.groups.length === want27.length && g.groups.every((x, i) => { const w = want27[i]; return x.id === w.id && eqn(x.rep, w.rep) && close(x.repLen, mRep > 0 && Number.isFinite(w.rep) ? (w.rep / mRep) * x.W : 0)
            && eqn(x.agree, w.agree) && close(x.agLen, gl(w.agree, x.W)) && x.agTick === 60 && eqn(x.v1, w.v1) && close(x.v1Len, gl(w.v1, x.W)) && x.v1Tick === 10 && x.v4 === 1; });
          const v3w = [['v3r', a.v3.rolls, a.v3.pairs?.rolls ?? 0], ['v3e', a.v3.eqs_same_model, a.v3.pairs?.eqs_same_model ?? 0], ['v3m', a.v3.models_same_eq, a.v3.pairs?.models_same_eq ?? 0]];
          const m3 = v3w.reduce((m, x) => (x[1] != null && x[1] > m ? x[1] : m), 0);
          const okV3 = g.v3.length === 3 && g.v3.every((x, i) => x.k === v3w[i][0] && eqn(x.v, v3w[i][1] == null ? NaN : v3w[i][1]) && x.pairs === v3w[i][2] && close(x.len, m3 > 0 && v3w[i][1] != null && v3w[i][1] > 0 ? (v3w[i][1] / m3) * x.W : 0));
          const ok = okG && okV3 && g.tables === a.groups.length && !/반복의 크기 [\d–]/.test(g.text) && !/같은 묶음의 롤 사이 [\d–].*\(쌍/.test(g.text) && g.cut.length === 0;
          check(`#27 성분 비교 '결과'${tag}: groups ${g.groups.length} (${g.groups.map((x) => `${x.id} ${x.rep.toFixed(1)} µm · ${x.agree} % · ${x.v1} %`).join(' / ')}) = repeat.R span · median v2 · median v1.R · size bars on one scale (${mRep.toFixed(1)}) · gauges 0 ~ 100 with ticks 60 · 10 · V4 one line each · V3 ${g.v3.map((x) => `${x.k} ${Number.isFinite(x.v) ? x.v.toFixed(2) : '–'}(${x.pairs})`).join(' · ')} = v3 · tables ${g.tables} · groupLine words 0 · cut ${g.cut.length}`, ok, { g: { ...g, text: g.text.slice(0, 200) }, want27, v3: a.v3 });
        }
        await floorAll(rs, '#27');
        if (OUT && vw === 1920) { await rs.getByTestId('partcmp-groupline').first().evaluate((x) => x.scrollIntoView({ block: 'start' })); await p.waitForTimeout(300);
          await shot(rs, { path: `${OUT}/R10_27_partcmp_result_bars_gauges_d1920.png` });
          const v3 = rs.getByTestId('partcmp-v3'); await v3.evaluate((x) => x.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await shot(v3, { path: `${OUT}/R10_27_partcmp_result_v3_d1920.png` }); }
        await W.closeAll(p);
      }
      // ── #38 영향 보기 '결과': each line led by the plate's Mark — marks = cells · data-state = cells[].state · what is drawn agrees
      // (● filled = big · half = small / seen · ring = none · dash = cannot) · the words kept · the frame's band still hides lines
      if (want(38)) {
        await fresh(); eqAns.impact = null; await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
        await p.evaluate(() => { for (const el of document.querySelectorAll('*')) if (el.scrollTop > 0 && el.querySelector('[role=treeitem]')) el.scrollTop = 0; });
        const e2 = p.locator('[role=treeitem][aria-level="2"]').first(); if ((await e2.getAttribute('aria-expanded')) !== 'true') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
        await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
        await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.locator('.core-ribbon [data-cmd="open.impact"]').first().click();
        await p.getByTestId('impact-cell').first().waitFor({ timeout: 180000 }); await p.waitForTimeout(1500); await detail();
        const rs = p.getByTestId('impact-result').first(); await rs.waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
        const a = eqAns.impact;
        const read38 = () => rs.evaluate((el, cutSrc) => { const cut = new Function(`return ${cutSrc}`)();
          return { lines: [...el.querySelectorAll('li')].map((li) => { const m = li.querySelector('[data-testid=impact-r-mark]'), c = m?.querySelector('circle'), half = !!m?.querySelector('path');
            const drawn = !m ? null : !c ? 'cannot' : c.getAttribute('fill') !== 'none' ? 'big' : half ? 'small' : 'none';
            return { ph: li.dataset.ph, y: li.dataset.y, st: m?.dataset.state, drawn, hidden: li.hidden || getComputedStyle(li).display === 'none', text: li.textContent }; }), cut: cut(el) }; }, cutIn.toString());
        const g = await read38();
        if (!a || a.state !== 'ready') check(`#38 영향 보기 '결과'${tag}: the impact answer was not seen ready (${a?.state})`, false, null);
        else {
          const norm = (s) => (s === 'yes' ? 'small' : s);
          const ok = g.lines.length === a.cells.length && g.lines.every((x, i) => x.ph === a.cells[i].ph && x.y === a.cells[i].y && x.st === a.cells[i].state && x.drawn === norm(a.cells[i].state) && / — /.test(x.text)) && g.cut.length === 0;
          check(`#38 영향 보기 '결과'${tag}: marks ${g.lines.filter((x) => x.st).length} = cells ${a.cells.length} · data-state = cells[].state (${[...new Set(g.lines.map((x) => x.st))].join(' · ')}) · drawn = the state (● ◐ ○ —) · words kept · cut ${g.cut.length}`, ok, { lines: g.lines.slice(0, 4), cells: a.cells.slice(0, 4).map((c) => [c.ph, c.y, c.state]) });
          const bands = p.locator('[data-testid=detail-band] button');
          if (await bands.count()) { const b0 = bands.first(), id = await b0.getAttribute('data-state'), n = Number(await b0.getAttribute('data-n')); await b0.click(); await p.waitForTimeout(400);
            const g2 = await read38(); const vis = g2.lines.filter((x) => !x.hidden).length; await b0.click(); await p.waitForTimeout(300);
            check(`#38 영향 보기 '결과'${tag}: the band '${id}' pressed → lines shown ${vis} = its count ${n} (the marks keep the li's hidden working)`, vis === n, { vis, n, id }); }
        }
        await floorAll(rs, '#38');
        if (OUT && vw === 1920) await shot(rs, { path: `${OUT}/R10_38_impact_result_marks_d1920.png` });
        await W.closeAll(p);
      }
      // ── 판 3 견줌 줄 (rc10_todo §4 '39 줄 밖' · 검토 S8-27e ②): cause analysis › 롤 위치 › the radius card's compare row (switch cardcmp).
      // Each cell's '가로 · 세로 µm · 롤 k / n' · arrow (↖ usual · ↘ reverse · — none) · orange frame = the answer the row itself fetched
      // (GET /eqview/cardcmp?ph=radius, caught on the wire) · words ≥ 12 px · nothing cut. Needs a scene whose group has others: CMP_EQ (e.g. SCX33A).
      if (want('G3') && CMP_EQ) {
        let ans = null; p.on('response', async (r) => { if (/\/eqview\/cardcmp\?/.test(r.url()) && /ph=radius/.test(r.url()) && r.status() === 200) ans = await r.json().catch(() => ans); });
        await fresh(); await p.getByPlaceholder('이름으로 거르기').fill(CMP_EQ); await p.waitForTimeout(500);
        const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n), MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
        await unfold(row(2, 0)); await unfold(row(3, 0));
        const nr = Math.min(CMP_ROLLS, await p.locator('[role=treeitem][aria-level="4"]').count());
        await row(4, 0).click(); for (let i = 1; i < nr; i++) await row(4, i).click({ modifiers: [MOD] }); await p.waitForTimeout(400);
        await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
        await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
        const body = p.getByTestId('cause-body').first();
        await body.locator('[data-testid=c1-old], [data-testid=cause-found]').first().waitFor({ timeout: 400000 });
        if (await body.getByTestId('c1-old').count()) { await body.getByTestId('c1-old').click(); await p.waitForTimeout(600); }
        await body.locator('[data-testid=cause-found]').waitFor({ timeout: 60000 });
        await body.getByTestId('cause-tab-position').click(); await p.waitForTimeout(1200);
        const pan = body.getByTestId('radius-plate-cmp').first(); await pan.waitFor({ timeout: 30000 }); await pan.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
        const g = await pan.evaluate((el) => { const pane = (el.closest('[role=tabpanel]') ?? el.closest('.core-win') ?? document.body).getBoundingClientRect();
          return { none: el.querySelector('[data-testid=cmp-radius]')?.getAttribute('data-none') ?? null, off: el.querySelector('[data-testid=radius-plate-cmp-none]') ? 1 : 0,
            cells: [...el.querySelectorAll('[data-testid=cmp-radius-g]')].map((c) => { const sp = c.querySelectorAll(':scope > span'), r = c.getBoundingClientRect();
              return { me: c.getAttribute('data-me'), other: c.getAttribute('data-other'), eq: sp[0]?.querySelector('b')?.textContent ?? '', head: (sp[0]?.textContent ?? '').replace(/\s+/g, ' ').trim(),
                num: (sp[1]?.textContent ?? '').replace(/\s+/g, ' ').trim(), arrow: c.querySelector('svg text')?.textContent ?? null, cut: r.right > pane.right + 1 || r.left < pane.left - 1 }; }) }; });
        if (g.off || g.none === '1' || !ans || ans.none || !ans.me) check(`판 3 견줌 줄${tag} ${CMP_EQ}: no row to compare (plate ${g.off ? 'off' : 'on'} · none ${g.none} · answer ${ans ? (ans.none ? 'none' : 'ok') : 'not caught'})`, false, g);
        else {
          const f1 = (v) => (v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1)), sg = (v) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${f1(Math.abs(v))}`); // (cmpRow's own rounding)
          const arrow = (x) => (x === 'usual' ? '↖' : x === 'reverse' ? '↘' : '—'), all = [ans.me, ...(ans.others ?? [])], bad = [];
          if (g.cells.length !== all.length) bad.push(`cells ${g.cells.length} ≠ groups ${all.length}`);
          g.cells.forEach((c, i) => { const a = all[i]; if (!a) return; const want = `가로 ${sg(a.dx)} · 세로 ${sg(a.dy)} µm · 롤 ${a.n_hit} / ${a.n_seen}`;
            if (c.eq !== a.eq || c.head !== `${a.eq} · ${a.product}`) bad.push(`#${i} '${c.head}' ≠ ${a.eq} · ${a.product}`);
            if (c.num !== want) bad.push(`#${i} '${c.num}' ≠ '${want}'`);
            if (c.arrow !== arrow(a.way)) bad.push(`#${i} arrow ${c.arrow} ≠ ${arrow(a.way)}`);
            if (c.me !== (i === 0 ? '1' : '0') || c.other !== (a.other ? '1' : '0')) bad.push(`#${i} me ${c.me} · other ${c.other}`); });
          if (g.cells.some((c) => c.cut)) bad.push(`cut ${g.cells.filter((c) => c.cut).map((c) => c.eq).join(' ')}`);
          check(`판 3 견줌 줄${tag} ${CMP_EQ}: ${g.cells.length} cells = me + others ${all.length} · ${g.cells.map((c) => `${c.eq} ${c.arrow} '${c.num}'`).join(' | ')} = the answer's (가로 · 세로 µm · 롤 k / n · arrow · orange frame) · cut 0`, bad.length === 0, bad);
          await floorAll(pan, '판 3 견줌 줄');
          if (OUT) await shot(pan, { path: `${OUT}/R10_G3_cmp_radius_d${vw}.png` });
        }
        await W.closeAll(p);
      }
      await ctx.close();
    }
  } catch (e) { if (OUT) await b.contexts().at(-1)?.pages()[0]?.screenshot({ path: `${OUT}/r10_heads_fail.png` }).catch(() => {}); errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check(`font floor 12 px: svg text in ${floored.length} pictures (${[...new Set(floored)].join(' · ')}) · under 12 px ${small.length}`, small.length === 0 && floored.length > 0, small.slice(0, 8));
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
