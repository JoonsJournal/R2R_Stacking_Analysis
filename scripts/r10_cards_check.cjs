// rc10 (U-187 · rc10_todo 차례 3 ~ 7): the field cards' words became pictures — cause analysis '먼저 확인할 것' (#5) · the verdict's
// share line (#11) · '설비 대 롤' 판정표 strips (#10) · 마진 등급 롤 만약 dumbbells (#33) · 하락 요인 순위 bars (#34). Each picture
// is compared with the same answer's numbers (data-*). Usage: node scripts/r10_cards_check.cjs <base> [outDir]   env: EQ · ROLLS
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean), want = (k) => !ONLY.length || ONLY.includes(k); // (ONLY=cause · mg — the two parts)
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const small = [], floored = []; // (검토 S8-27b ②: the rc10 pictures' svg text never under 12 px — the field reads from afar)
const floor = async (loc, name) => { const got = await loc.first().evaluate((el) => [...el.querySelectorAll('svg text')].filter((x) => x.getClientRects().length && parseFloat(getComputedStyle(x).fontSize) < 12)
  .map((x) => `${getComputedStyle(x).fontSize} '${(x.textContent || '').slice(0, 16)}'`)).catch(() => null); if (got) { floored.push(name); for (const g of got) small.push(`${name}: ${g}`); } };
const check = (name, ok, detail) => { res.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const close = (a, b, e = 0.011) => Math.abs(Number(a) - Number(b)) <= e;

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    const nr = Math.min(Number(process.env.ROLLS || 3), await p.locator('[role=treeitem][aria-level="4"]').count());
    await row(4, 0).click(); for (let i = 1; i < nr; i++) await row(4, i).click({ modifiers: [MOD] }); await p.waitForTimeout(400);
    if (want('cause')) {
    // ── cause analysis
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    const body = p.getByTestId('cause-body').first();
    await body.locator('[data-testid=c1-old], [data-testid=cause-found]').first().waitFor({ timeout: 400000 }); // (the one-page card C1 is the default — its [자세히 ▸] opens the tabs)
    if (await body.getByTestId('c1-old').count()) { await body.getByTestId('c1-old').click(); await p.waitForTimeout(600); }
    await body.locator('[data-testid=cause-found]').waitFor({ timeout: 60000 });
    const eq = await body.getAttribute('data-eq'), rolls = (await body.getAttribute('data-rolls')).split(',').filter(Boolean), ds = await body.getAttribute('data-ds');
    const api = await p.evaluate(async ([e, r, d]) => (await (await fetch(`/api/equipments/${encodeURIComponent(e)}/cause?rolls=${encodeURIComponent(r.join(','))}&dataset=${d}`)).json()), [eq, rolls, ds]);
    { // #11 the verdict's share bar
      const s = body.getByTestId('cause-share').first(), has = await s.count();
      const share = has ? Number(await s.getAttribute('data-share')) : null, w = has ? Number(await s.getByTestId('cause-share-common').getAttribute('width')) : null;
      check(`#11 share bar: ${has ? `share ${share} · bar ${w?.toFixed(1)} / 240` : 'no share line (no finding with a split) — skipped'}`, !has || close(w / 240, Math.max(0, Math.min(1, share)), 0.01), { share, w });
      if (has) { await floor(s, '#11'); if (OUT) await shot(s, { path: `${OUT}/R10_11_cause_share_d1920.png` }); } // (rc10_todo 차례 5: its picture)
    }
    { // (검토 S8-27b ②) the verdict's camera arrows ('MD →' raised to 12 px): on screen when no camera flipped (folded to words otherwise)
      const ca = body.locator('[data-testid=cause-cam-arrows]:not([data-folded]) svg');
      if (await ca.count()) { await floor(ca, 'cam arrows'); if (OUT) await shot(ca.first().locator('xpath=..'), { path: `${OUT}/R10_cause_cam_arrows_d1920.png` }); }
    }
    { // #5 먼저 확인할 것
      await body.getByTestId('cause-tab-impact').click(); await p.waitForTimeout(800);
      const rs = await body.getByTestId('cause-check').evaluateAll((l) => l.map((e) => ({ id: e.getAttribute('data-id'), p: Number(e.getAttribute('data-p')), sup: Number(e.getAttribute('data-sup')), opp: Number(e.getAttribute('data-opp')), bars: e.querySelectorAll('[data-testid=cause-check-bar]').length, dots: (e.querySelector('[data-testid=cause-check-dots]')?.textContent ?? '') })));
      const cands = (api.families ?? []).flatMap((g) => g.candidates).filter((c) => c.p >= 0.05);
      const ok = rs.length > 0 && rs.every((r) => { const c = cands.find((x) => x.id === r.id); return c && r.bars === 1 && close(r.p, c.p, 1e-9) && r.sup === c.support.length && r.opp === c.oppose.length && r.dots.length === r.sup + r.opp; });
      const lv = await body.getByTestId('cause-check-level').getAttribute('data-level').catch(() => null);
      check(`#5 먼저 확인할 것: ${rs.length} candidates · one bar each · p · ✔ ✘ = the answer's · level ${lv} = ${api.level}`, ok && Number(lv) === api.level, { rs: rs.slice(0, 3) });
      await floor(body.getByTestId('cause-impact'), '#5');
      if (OUT) await shot(body.getByTestId('cause-impact'), { path: `${OUT}/R10_5_cause_check_d1920.png` });
    }
    { // #10 판정표 strips
      await body.getByTestId('cause-tab-eq_roll').click(); await p.waitForTimeout(800);
      const fams = (api.families ?? []).filter((g) => (g.per_roll ?? []).length);
      const ss = await body.getByTestId('cause-judge-strip').evaluateAll((l) => l.map((e) => ({ key: e.getAttribute('data-key'), n: Number(e.getAttribute('data-n')), c: e.getAttribute('data-common'), num: e.querySelector('[data-testid=cause-judge-common-num]')?.textContent ?? null })));
      const ok = ss.length === fams.length && ss.every((s) => { const g = fams.find((x) => x.key === s.key); return g && s.n === g.per_roll.filter((v) => v != null).length && (g.share.common == null ? s.c === '' && s.num == null : close(s.c, g.share.common, 1e-9) && s.num === `${Math.abs(g.share.common).toFixed(1)} µm`); }); // (검토 S8-27b ③: the common's µm above its line)
      check(`#10 판정표 strips: ${ss.length} = phenomena with rolls ${fams.length} · dots = rolls with a size · common = the answer's · its µm above it ${ss.map((x) => x.num ?? '—').join(' · ')}`, fams.length === 0 || ok, { ss, fams: fams.map((g) => g.key) });
      if (ss.length) await floor(body.getByTestId('cause-judge-strips'), '#10');
      if (OUT && ss.length) await shot(body.getByTestId('cause-judge-strips'), { path: `${OUT}/R10_10_cause_judge_d1920.png` });
    }
    { // #12 근거 풀이 staircase: steps = bundles + 2 (앞 · 지금) · each weight = the answer's step · the end = p · the band = range_p
      const c0 = (api.families ?? []).flatMap((g) => g.candidates ?? []).filter((c) => c.stair).reduce((a, c) => (!a || c.stair.steps.length > a.stair.steps.length ? c : a), null); // (the one with the most steps)
      if (!c0) check('#12 근거 풀이: no candidate with steps — skipped', true, null);
      else {
        await body.getByTestId('cause-tab-fishbone').click(); await p.waitForTimeout(300);
        await body.locator(`[data-testid=fish-cand][data-id="${c0.id}"]`).first().click(); await p.waitForTimeout(500);
        const sv = body.getByTestId('cause-stair-svg').first();
        const g = await sv.evaluate((e) => ({ n: Number(e.getAttribute('data-n')), p: Number(e.getAttribute('data-p')), lo: e.getAttribute('data-lo'), hi: e.getAttribute('data-hi'), py: Number(e.getAttribute('data-p-y')),
          ny: Number(e.querySelector('[data-testid=cause-stair-now]')?.getAttribute('y1')), ws: [...e.querySelectorAll('[data-testid=cause-stair-pt]')].map((x) => Number(x.getAttribute('data-w'))),
          band: e.querySelector('[data-testid=cause-stair-range]') ? 1 : 0, svgs: e.closest('[data-testid=cause-stair]').querySelectorAll('svg').length,
          lines: [...e.closest('[data-testid=cause-stair]').children].filter((c) => c.matches('div.small, ol') && c.offsetParent !== null && !c.matches('[data-testid=cause-case]')).length }));
        const st = c0.stair, want = [st.w0, ...st.steps.map((s) => s[2])];
        const ok = g.n === st.steps.length + 2 && close(g.p, c0.p, 1e-9) && close(g.py, g.ny, 0.01) && g.ws.length === want.length && g.ws.every((w, i) => close(w, want[i], 1e-9))
          && (c0.range_p ? close(g.lo, c0.range_p[0], 1e-9) && close(g.hi, c0.range_p[1], 1e-9) && g.band === 1 : g.lo === '') && g.svgs === 1 && g.lines <= 2;
        check(`#12 근거 풀이 ${c0.id}: one staircase · steps ${g.n} = bundles ${st.steps.length} + 2 · weights = the answer's · end ${g.p.toFixed(3)} = p · band = range_p · step words ≤ 1 (visible lines ${g.lines})`, ok, { g, st, p: c0.p, r: c0.range_p });
        await floor(body.getByTestId('cause-stair'), '#12');
        if (OUT) await shot(body.getByTestId('cause-stair').first(), { path: `${OUT}/R10_12_cause_stair_d1920.png` });
      }
    }
    { // #36 camera tab: a column per camera — relation dots X · Y · the shake bar · the start offsets' small lines = the answer's camera
      const cam = api.camera;
      if (!cam) check('#36 카메라: no camera answer — skipped', true, null);
      else {
        await body.getByTestId('cause-tab-camera').click(); await p.waitForTimeout(800);
        const nzF = (api.families ?? []).find((g) => g.key === 'cam_noise'), loud = nzF ? Number(nzF.tests.T15) : null;
        const g = await body.getByTestId('cause-cam-dots').first().evaluate((e) => ({ cols: [...e.querySelectorAll('[data-testid=cause-cam-col]')].map((c) => ({ ch: c.getAttribute('data-ch'),
          rel: [...c.querySelectorAll('[data-testid=cause-cam-rel]')].map((r) => ({ v: r.getAttribute('data-v'), dot: !!r.querySelector('circle'), flip: r.getAttribute('data-flip') === '1' })),
          nz: c.querySelector('[data-testid=cause-cam-noise]').getAttribute('data-v'), loud: c.querySelector('[data-testid=cause-cam-noise]').getAttribute('data-loud') === '1',
          st: [...c.querySelectorAll('[data-testid=cause-cam-start]')].map((s) => ({ v: s.getAttribute('data-v'), n: s.querySelectorAll('circle').length })) })),
          table: !!e.parentElement.querySelector('details[data-testid=cause-cam-more]:not([open]) table[data-testid=cause-cam-table]'),
          t15: [...e.parentElement.children].filter((x) => x.offsetParent !== null && /\(T15\)/.test(x.textContent ?? '') /* (not a roll id's time 'T15…') */ && !x.matches('[data-testid=cause-cam-dots]')).map((x) => `${x.tagName}.${x.className}[${x.getAttribute('data-testid')}] ${(x.textContent ?? '').slice(0, 60)}`) }));
        const flipped = new Set((api.families ?? []).find((x) => x.key === 'cam_flip')?.tests.relation ?? []);
        const n = Math.min(4, cam.channels.length), many = (cam.start_offset ?? []).length > 1;
        const ok = g.cols.length === n && g.cols.every((c, i) => c.ch === cam.channels[i] && c.rel.length === 2 && c.rel.every((r, ax) => { const v = cam.relation?.[i]?.[ax] ?? null;
            return (v == null ? r.v === '' && !r.dot : close(r.v, v, 1e-9) && r.dot) && r.flip === flipped.has(`${c.ch} ${'XY'[ax]}`); })
          && (cam.noise?.[i] == null ? c.nz === '' : close(c.nz, cam.noise[i], 1e-9)) && c.loud === (loud === i)
          && (many ? c.st.length === 2 && c.st.every((s, ax) => { const want = cam.start_offset.map((row) => row[i + 4 * ax]).filter((v) => v != null); return s.n === want.length && s.v === want.join(','); }) : c.st.length === 0));
        check(`#36 카메라 ${eq}: ${g.cols.length} columns · relation dots ${g.cols.reduce((a, c) => a + c.rel.filter((r) => r.dot).length, 0)} / 8 · shake bars ${g.cols.length} (T15 ${loud == null ? 'none' : cam.channels[loud]}) · start lines ${g.cols.reduce((a, c) => a + c.st.length, 0)} = the answer's · tables behind 자세히 ${g.table} · T15 lines ${g.t15.length}`,
          ok && g.table && g.t15.length <= 1, { t15: g.t15, cols: g.cols.slice(0, 2) });
        await floor(body.getByTestId('cause-cam-dots'), '#36');
        if (OUT) await shot(body.getByTestId('cause-cam-dots').first(), { path: `${OUT}/R10_36_cause_cam_dots_d1920.png` });
      }
    }
    { // N6 camera tab '롤마다': the per-roll turned axes as a roll × camera grid — a cell per roll · camera with X · Y marks (filled = turned) = the answer's camera.per_roll_flip
      const pr = api.camera?.per_roll_flip ?? [];
      if (!api.camera || pr.length < 2) check(`N6 롤마다 돌아간 축: ${pr.length} roll(s) — no grid`, (await body.getByTestId('cause-cam-per-roll').count()) === 0, null);
      else {
        await body.getByTestId('cause-tab-camera').click(); await p.waitForTimeout(800);
        const el = body.getByTestId('cause-cam-per-roll').first();
        const g = await el.evaluate((e) => ({ rolls: Number(e.dataset.rolls), cells: [...e.querySelectorAll('[data-testid=cause-cam-flip]')].map((c) => ({ roll: c.dataset.roll, ch: c.dataset.ch, x: c.dataset.x, y: c.dataset.y,
          fill: [...c.querySelectorAll('circle')].map((k) => k.getAttribute('fill') !== 'none') })), read: !!e.querySelector('[data-testid=cause-cam-per-roll-read]'),
          below: !!(e.ownerDocument.querySelector('[data-testid=cause-cam-dots]')?.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING),
          oldLine: /롤마다\(RC7[^)]*\):/.test(e.closest('[data-testid=cause-body]')?.textContent ?? '') }));
        const chs = api.camera.channels, bad = [];
        if (g.rolls !== pr.length || g.cells.length !== pr.length * chs.length) bad.push(`rolls ${g.rolls} · cells ${g.cells.length}`);
        pr.forEach((r, i) => chs.forEach((ch, c) => { const x = g.cells[i * chs.length + c]; if (!x) return; const wx = r.flipped.includes(`${ch} X`), wy = r.flipped.includes(`${ch} Y`);
          if (x.roll !== r.roll || x.ch !== ch || x.x !== (wx ? '1' : '0') || x.y !== (wy ? '1' : '0') || x.fill[0] !== wx || x.fill[1] !== wy) bad.push(`${r.roll} ${ch} ${x.x}${x.y}`); }));
        const n = pr.reduce((a, r) => a + r.flipped.filter((f) => chs.some((ch) => f === `${ch} X` || f === `${ch} Y`)).length, 0), drawn = g.cells.reduce((a, c) => a + c.fill.filter(Boolean).length, 0);
        if (n !== drawn) bad.push(`filled ${drawn} ≠ ${n}`); if (!g.read) bad.push('no 읽는 법'); if (!g.below) bad.push('not under the camera columns'); if (g.oldLine) bad.push('old words line');
        check(`N6 롤마다 돌아간 축 ${eq}: ${pr.length} rolls × ${chs.length} cameras · filled ${drawn} = per_roll_flip (${pr.map((r) => `${r.roll.slice(0, 9)} ${r.flipped.join('·') || '—'}`).join(' / ')}) · under #36 · old line gone`, bad.length === 0, bad);
        await floor(el, 'N6');
        if (OUT) await shot(el, { path: `${OUT}/R10_N6_cause_flip_grid_d1920.png` });
      }
    }
    { // N10 요인 나무 (behind its button): a CandBar per candidate (● = p · whisker = range_p — the side-by-side view's bar) = the same family's candidates
      const tg = body.getByTestId('cause-tree-toggle').first();
      if (!(await tg.count())) check('N10 요인 나무: no candidates panel — skipped', true, null);
      else {
        const ids0 = await body.locator('[data-testid=cause-cand]').evaluateAll((l) => l.map((x) => x.getAttribute('data-id')));
        await tg.click(); await p.waitForTimeout(500);
        const tr = body.getByTestId('cause-tree').first();
        const g = await tr.evaluate((e) => [...e.querySelectorAll('[data-testid=cause-tree-cand]')].map((li) => { const b = li.querySelector(':scope > span [data-testid=cand-bar]');
          return { id: li.dataset.id, p: b?.dataset.p ?? null, lo: b?.dataset.lo ?? null, hi: b?.dataset.hi ?? null, dot: b ? Number(b.querySelector('[data-testid=cand-bar-dot]').getAttribute('cx')) : null, W0: b ? Number(b.dataset.w) : null }; }));
        const fam = (api.families ?? []).find((x) => (x.candidates ?? []).length && x.candidates.every((c) => ids0.includes(c.id)) && x.candidates.length === ids0.length), bad = [];
        const level = await body.getAttribute('data-level').catch(() => null);
        if (!fam) bad.push(`no family with candidates ${ids0.join(',')}`);
        else { const order = (['equip', 'camera', 'roll']).flatMap((s) => fam.candidates.filter((c) => c.side === s));
          if (g.length !== order.length) bad.push(`tree cands ${g.length} ≠ ${order.length}`);
          g.forEach((x, i) => { const c = order[i]; if (!c) return; if (x.id !== c.id) bad.push(`#${i} ${x.id} ≠ ${c.id}`);
            if (x.p == null) { if (!/strength/.test(String(level)) && fam.candidates.some((k) => k.pct)) bad.push(`#${i} no bar`); return; }
            if (!close(x.p, c.p, 1e-12) || (c.range_p ? !(close(x.lo, c.range_p[0], 1e-12) && close(x.hi, c.range_p[1], 1e-12)) : x.lo !== '')) bad.push(`#${i} ${x.p} ${x.lo} ${x.hi}`);
            if (!close(x.dot, 3 + Math.max(0, Math.min(1, c.p)) * x.W0, 0.6)) bad.push(`#${i} dot ${x.dot}`); }); }
        check(`N10 요인 나무 ${eq}: ${g.length} candidates · bars ${g.filter((x) => x.p != null).length} · ${g.map((x) => `${x.id} ${x.p == null ? '—' : (Number(x.p) * 100).toFixed(0)}`).join(' · ')} = family ${fam?.key ?? '?'} candidates (p · range_p) · behind its button`, bad.length === 0, bad);
        await floor(tr, 'N10');
        if (OUT) await shot(tr, { path: `${OUT}/R10_N10_cause_tree_bars_d1920.png` });
        await tg.click(); await p.waitForTimeout(300);
      }
    }
    { // #37 사행 · 시각 · 다시 시작 · 롤 위치: a ridge per roll · the rolls on their dates (records as ticks) · T4 · T14 · T17 as circles
      const fam = (k) => (api.families ?? []).find((g) => g.key === k), out = [];
      const tab = async (k) => { await body.getByTestId(`cause-tab-${k}`).click(); await p.waitForTimeout(700); return body.getByTestId(`cause-${k}`).first(); };
      const lines = (el) => el.evaluate((e) => [...e.querySelectorAll('div')].filter((x) => x.offsetParent !== null && /\(T(4|5|12|14|17)\)/.test([...x.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('') + (x.querySelector(':scope > span[data-testid=cause-test-mark]') ? '(T4)' : ''))).length);
      const marks = (el) => el.locator('[data-testid=cause-test-mark]').evaluateAll((l) => l.map((x) => ({ k: x.getAttribute('data-key'), v: x.getAttribute('data-v'), st: x.getAttribute('data-state') })));
      const okMarks = (ms, g, keys) => ms.length === keys.length && ms.every((m) => keys.includes(m.k) && m.v === (g.tests?.[m.k] == null ? '' : String(g.tests[m.k])))
        && ms.filter((m) => m.st !== 'cannot').length === keys.filter((k) => g.tests?.[k] != null).length; // (a mark per test · a circle = a test with an answer · '—' = 판정 불가)
      { const g = fam('settle') ?? fam('radius'), el = await tab('position'), has = (await el.count()) > 0, ms = has ? await marks(el) : [], ln = has ? await lines(el) : 0;
        const ok = !g?.curves?.length ? !has : okMarks(ms, g, ['T17']) && ln <= 1;
        if (has && await el.getByTestId('cause-overlay').count()) { await floor(el.getByTestId('cause-overlay-box'), '롤 위치 overlay'); if (OUT) await shot(el.getByTestId('cause-overlay-box'), { path: `${OUT}/R10_cause_overlay_axis_d1920.png` }); } // (검토 S8-27b ②: raised to 12 px — now on screen)
        out.push(`롤 위치 T17 ${ms.map((m) => `${m.st}`).join(' ') || '–'} (lines ${ln})`); check(`#37 롤 위치: circles = the answer's T17 (${ms.length}) · test lines ≤ 1 (${ln})`, ok, { ms, t: g?.tests }); }
      { const g = fam('sway'), el = await tab('sway'), rows = g ? await el.locator('[data-testid=cause-sway-ridge] [data-testid=ridge-row]').count() : 0;
        const want = g ? Math.min(40, (g.ridges ?? []).filter((rd) => rd.filter((v) => v).length >= 2).length) : 0, ln = await lines(el), tbl = g ? await el.locator('details[data-testid=cause-sway-more]:not([open]) table').count() : 0;
        check(`#37 사행: ridge rows ${rows} = rolls with a period line ${want} · table behind 자세히 ${tbl} · test lines ${ln}`, rows === want && ln <= 1 && (!g || !(g.ridges ?? []).length || tbl === 1), { rows, want, ln });
        if (rows) await floor(el.getByTestId('cause-sway-ridges'), '#37 ridge');
        if (OUT && rows) await shot(el.getByTestId('cause-sway-ridges'), { path: `${OUT}/R10_37_cause_sway_ridge_d1920.png` }); }
      { const el = await tab('timeline'), dots = await el.locator('[data-testid=cause-timeline-dot]').count(), ticks = await el.locator('[data-testid=cause-timeline-tick]').count();
        const wantD = (api.rolls ?? []).filter((r) => r.t0 && Number.isFinite(Date.parse(r.t0))).length, wantT = (api.records ?? []).length, tbl = await el.locator('details[data-testid=cause-timeline-more]:not([open]) table').count();
        check(`#37 시각: roll dots ${dots} = rolls with a start ${wantD} · record ticks ${ticks} = records ${wantT} · table behind 자세히 ${tbl}`, dots === wantD && ticks === wantT && tbl === 1, { dots, ticks, wantD, wantT });
        if (dots) await floor(el, '#37 timeline');
        if (OUT && dots) await shot(el, { path: `${OUT}/R10_37_cause_timeline_d1920.png` }); }
      { const g = fam('settle'), el = await tab('restart'), ms = await marks(el), ln = await lines(el);
        check(`#37 다시 시작: circles = the answer's T4 · T14 (${ms.map((m) => `${m.k} ${m.st}`).join(' · ') || 'no settle — none'}) · test lines ≤ 1 (${ln})`, g ? okMarks(ms, g, ['T4', 'T14']) && ln <= 1 : ms.length === 0, { ms, t: g?.tests });
        if (ms.length) await floor(el.getByTestId('cause-restart-line'), '#37 marks');
        if (OUT && ms.length) await shot(el.getByTestId('cause-restart-line'), { path: `${OUT}/R10_37_cause_restart_marks_d1920.png` }); }
    }
    }
    // ── margin grade (two rolls picked → its what-if)
    if (want('mg')) {
    let mgAns = null; p.on('response', async (r) => { if (/\/margin-grade\?/.test(r.url()) && r.status() === 200) mgAns = await r.json().catch(() => mgAns); });
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmargin"]');
    const mg = p.getByTestId('margin-body'), win = p.locator('.core-win', { has: mg });
    await mg.locator('.mg-grid').waitFor({ timeout: 90000 }); await p.waitForTimeout(1500);
    // (a data set whose bars have no margin — file bars, e.g. the X33 scene — draws no scatter: nothing to compare · said, not failed)
    if (!(await mg.getByTestId('mg-scatter').count())) console.log('skip N7 · #33 · #34: no margin scatter in this data set (file bars) — run ONLY=mg on a DB-like copy (big copy EQ=EQ006)');
    else { // N7 마진 등급 산점도 '관리 한계': a dashed vertical line per cut with a value at that index (grade colour · weak faint) = the same margin-grade answer
      const sc = mg.getByTestId('mg-scatter').first(), ans = mgAns;
      const g = await sc.evaluate((el) => ({ lines: [...el.querySelectorAll('[data-testid=mg-cut-line]')].map((l) => ({ g: l.dataset.grade, v: Number(l.dataset.v), weak: l.dataset.weak, op: l.getAttribute('opacity'),
        x: Number(l.querySelector('line').getAttribute('x1')), c: l.querySelector('line').getAttribute('stroke') })), words: el.querySelectorAll('[data-testid=mg-cut]').length, read: !!el.querySelector('[data-testid=mg-cut-read]'),
        clip: el.querySelector('[data-testid=mg-cut-line]')?.closest('g[clip-path]') ? 1 : 0,
        pts: [...el.querySelectorAll('[data-testid=mg-point]')].map((c) => ({ uid: c.dataset.uid, cx: Number(c.getAttribute('cx')) })) }));
      const cuts = Object.entries(ans?.line?.cuts ?? {}).filter(([, c]) => c && c.value != null), bad = [];
      if (!ans) bad.push('margin-grade answer not caught');
      if (g.lines.length !== cuts.length) bad.push(`lines ${g.lines.length} ≠ cuts with a value ${cuts.length}`);
      g.lines.forEach((l, i) => { const [k, c] = cuts[i] ?? []; if (!c) return; if (l.g !== k || !close(l.v, c.value, 1e-9) || l.weak !== (c.weak ? '1' : '0') || (c.weak ? l.op !== '0.45' : l.op !== '1')) bad.push(`#${i} ${l.g} ${l.v} weak ${l.weak} op ${l.op}`); });
      { const vs = new Map((ans?.points ?? []).map((q) => [q.uid, q.value])), two = g.pts.filter((q) => vs.has(q.uid)); // (the points' own scale: two points of different value → x of any value)
        const pa = two[0], pb = two.find((q) => vs.get(q.uid) !== vs.get(pa?.uid));
        if (g.lines.length && pa && pb) { const k = (pb.cx - pa.cx) / (vs.get(pb.uid) - vs.get(pa.uid));
          g.lines.forEach((l) => { const want = pa.cx + (l.v - vs.get(pa.uid)) * k; if (Math.abs(l.x - want) > 0.5) bad.push(`${l.g} x ${l.x.toFixed(1)} ≠ ${want.toFixed(1)} (the points' scale)`); }); } }
      if (g.words !== Object.values(ans?.line?.cuts ?? {}).filter(Boolean).length) bad.push(`words ${g.words}`); if (g.lines.length && !g.read) bad.push('no 읽는 법');
      check(`N7 마진 등급 관리 한계: ${g.lines.map((l) => `${l.g} ${l.v.toFixed(2)}${l.weak === '1' ? ' (약)' : ''}`).join(' · ') || '값 있는 한계 없음'} = margin-grade line.cuts · lines inside the plot clip ${g.clip} · words below ${g.words}`, bad.length === 0, bad);
      if (g.lines.length) await floor(sc, 'N7');
      if (OUT) await shot(sc, { path: `${OUT}/R10_N7_mg_cut_lines_d1920.png` });
    }
    { // #34 ranking bars
      const gs = await mg.locator('[data-testid=mg-rank-group]').evaluateAll((l) => l.map((e) => { const t = e.querySelectorAll('td'); return { v: Number((t[2]?.textContent ?? '').replace(/[^\d.-]/g, '')), bar: e.querySelector('[data-testid=mg-rank-bar]')?.getAttribute('data-v') }; }));
      const ok = gs.every((g) => g.bar !== undefined && close(g.v, Number(g.bar), 0.051));
      check(`#34 하락 요인 순위: ${gs.length} groups · a bar each = its mean %p`, gs.length === 0 || ok, gs.slice(0, 4));
      if (gs.length) await floor(mg.getByTestId('mg-ranking'), '#34');
      if (OUT && gs.length) await shot(mg.getByTestId('mg-ranking'), { path: `${OUT}/R10_34_mg_rank_d1920.png` });
    }
    { // #33 what-if dumbbells
      const wiCmd = win.locator('.core-win-tools [data-cmd="margin.whatif"]');
      if ((await wiCmd.getAttribute('aria-disabled')) !== 'true') { await wiCmd.click(); await p.waitForTimeout(8000); }
      const rs = await mg.getByTestId('mg-whatif-row').evaluateAll((l) => l.map((e) => ({ now: e.querySelector('[data-testid=mg-whatif-bell-now]')?.getAttribute('data-v'), gs: [...e.querySelectorAll('[data-testid=mg-whatif-bell-g]')].length, cells: e.querySelectorAll('td').length })));
      check(`#33 롤 만약: ${rs.length} rows · a dumbbell each (now + ${rs.map((r) => r.gs).join(',')} groups)`, rs.length === 0 || rs.every((r) => r.cells === 3 /* (a roll with no margin values — one cell says so) */ || (r.now != null && r.gs >= 1)), rs.slice(0, 3));
      if (rs.length) await floor(mg.getByTestId('mg-whatif-row').first().locator('xpath=ancestor::table'), '#33');
      if (OUT && rs.length) await shot(mg.getByTestId('mg-whatif-row').first().locator('xpath=ancestor::table'), { path: `${OUT}/R10_33_mg_whatif_d1920.png` });
    }
    }
  } catch (e) { if (OUT) await b.contexts()[0]?.pages()[0]?.screenshot({ path: `${OUT}/r10_fail.png` }).catch(() => {}); errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check(`font floor 12 px: svg text in ${floored.length} pictures (${[...new Set(floored)].join(' · ')}) · under 12 px ${small.length}`, small.length === 0 && floored.length > 0, small.slice(0, 8));
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
