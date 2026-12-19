// rc7 만약 보기 M1 걸음 2 (걸음 0 M1 §2-3): the 만약 보기 window's M1 row (camera · 90 · 180 · 270) → [계산] → the head; 180° alone:
// 'the grade of no bar changed — …' and ② ③ folded; the animation's '돌려 보기' head → [만약 보기에서 등급 ▸] → 만약 보기 with that M1
// ('넘어옴' line) · the FP chart's head the same (two cameras: off — M1 turns one). Both opened from the explorer's pick (a model) — a window cannot change the explorer's pick (the cause card's
// [만약 보기 ▸] waits for rc7's '롤로 여는 길'). The big copy: bars with our margin (file bars have none — all left out) · its first
// equipment's first model · M1 on FP3 as an assumption (90° moves grades: L ≠ W · 180° moves none).
// Usage: node scripts/whatif_m1_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  let p;
  const model = async (eq) => { // (a fresh page · that equipment's model picked in the explorer)
    p = await (await b.newContext({ viewport: { width: Number(process.env.W || 1920), height: 1080 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    if (eq) { await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800); }
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(400);
    await p.locator('[role=treeitem][aria-level="3"]').first().click(); await p.waitForTimeout(500);
  };
  const whatif = async (cam, turn) => { // (the window from the ribbon · M1 set · [계산] → the head)
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.whatif"]').first().click();
    const body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 });
    await body.getByTestId('wi-m1').check(); await body.getByTestId('wi-m1-cam').selectOption(String(cam)); await body.getByTestId('wi-m1-turn').selectOption(String(turn));
    await body.getByTestId('whatif-go').click();
    await body.getByTestId('whatif-head').waitFor({ timeout: 300000 }); await p.waitForTimeout(1000);
    return body;
  };
  const sayCheck = async (body, tag, pickMoved) => { // (rc10 판 8 §2-2: '현장이 읽는 한 줄' — the answers' numbers · grade first when it moves · '판정이 아니라 가정' last)
    const bar = body.getByTestId('whatif-m1bar'); await bar.getByTestId('whatif-m1bar-say').waitFor({ timeout: 120000 }).catch(() => {});
    const key = await body.getAttribute('data-key');
    const ans = await p.evaluate(async (k) => { const ds = await (await fetch('/api/datasets')).json(), id = (ds.find((d) => d.default) ?? ds[0]).id;
      return await (await fetch(`/api/assume/bars?dataset=${encodeURIComponent(id)}&key=${encodeURIComponent(k)}`)).json(); }, key);
    const uids = await bar.getByTestId('whatif-m1bar-pick').locator('option').evaluateAll((l) => l.map((o) => o.value));
    if (pickMoved) { const u = uids.find((x) => ans.bars[x] && ans.bars[x][0] && ans.bars[x][1] && ans.bars[x][0] !== ans.bars[x][1]);
      if (u) { await bar.getByTestId('whatif-m1bar-pick').selectOption(u); await p.waitForTimeout(500); await bar.getByTestId('whatif-m1bar-say').waitFor({ timeout: 120000 }).catch(() => {}); await p.waitForTimeout(800); } }
    const ln = bar.getByTestId('whatif-m1bar-say-line'); await ln.waitFor({ timeout: 30000 }).catch(() => {});
    if (!(await ln.count())) { check(`${tag} 판 8 §2-2 한 줄: 없음`, false, {}); return; }
    const txt = (await ln.innerText()).replace(/\s+/g, ' ').trim(), at = async (k) => await ln.getAttribute(k);
    const ks = await ln.locator('span[data-k]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-k'), !!e.querySelector('b')]));
    const g0 = (await bar.getByTestId('whatif-m1bar-now-grade').innerText()).trim(), g1 = (await bar.getByTestId('whatif-m1bar-after-grade').innerText()).trim();
    const gm = (s) => (s.match(/등급 (\S+) · 마진 (\S+) %/) || []).slice(1);
    const [G0, M0] = gm(g0), [G1, M1] = gm(g1), moved = G0 !== G1;
    const uid = await bar.getAttribute('data-uid'), tw = ans.twist?.[uid] ?? [];
    const f2 = (v) => (v == null ? '' : String(v));
    let n = 0, m = 0; for (const u of uids) { const q = ans.twist_pct?.[u]; if (!q) continue; if (q[0] != null && Math.ceil(q[0] / 20) >= 4) n++; if (q[1] != null && Math.ceil(q[1] / 20) >= 4) m++; }
    const ok = txt.endsWith('판정이 아니라 가정') && (await at('data-g0')) === G0 && (await at('data-g1')) === G1 && Number(await at('data-m0')).toFixed(1) === M0 && Number(await at('data-m1')).toFixed(1) === M1
      && ks[1]?.[0] === 'grade' && ks[1]?.[1] === moved && (await at('data-grade-moved')) === (moved ? '1' : '0') && (moved ? txt.includes(`등급 ${G0} → ${G1}`) : txt.includes(`등급 ${G0} 그대로`))
      && Math.abs(Number(await at('data-v0')) - Number(f2(tw[0]))) < 1e-3 && Math.abs(Number(await at('data-v1')) - Number(f2(tw[1]))) < 1e-3 && Number(await at('data-band-n')) === n && Number(await at('data-band-m')) === m && txt.includes(`마진 ${M0} → ${M1} %`);
    check(`${tag} 판 8 §2-2 한 줄: "${txt}" · 등급 ${G0} → ${G1}(바뀜 ${moved}) · 마진 ${M0} → ${M1} · 비틀림 ${tw[0]} → ${tw[1]} · 주황 칸 ${n} → ${m}`, ok, { ks, n, m, attrs: [await at('data-v0'), await at('data-band-n'), await at('data-band-m')] });
    if (OUT) { await ln.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(bar, { path: `${OUT}/R10_p8_say_${tag}${process.env.SUF || ''}_d${process.env.W || 1920}.png` }); }
  };
  const flowCheck = async (body, tag) => { // (rc10 판 8 §2-1: '함께 달라지는 것' — two strips · the points = /assume/bars twist of the span's bars · the bigger change on top · the way said)
    const bar = body.getByTestId('whatif-m1bar'), fl = bar.getByTestId('whatif-m1bar-flow'); await fl.waitFor({ timeout: 30000 }).catch(() => {});
    if (!(await fl.count())) { check(`${tag} 판 8 §2-1 흐름: 없음`, false, {}); return; }
    const key = await body.getAttribute('data-key');
    const ans = await p.evaluate(async (k) => { const ds = await (await fetch('/api/datasets')).json(), id = (ds.find((d) => d.default) ?? ds[0]).id;
      return await (await fetch(`/api/assume/bars?dataset=${encodeURIComponent(id)}&key=${encodeURIComponent(k)}`)).json(); }, key);
    const uids = await bar.getByTestId('whatif-m1bar-pick').locator('option').evaluateAll((l) => l.map((o) => o.value));
    const mid = (xs) => { const s = xs.slice().sort((a, b) => a - b), h = s.length >> 1; return s.length ? (s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2) : null; };
    const want = [['twist', 0, 1], ['tilt', 2, 3]].map(([k, i0, i1]) => { const d = [], n0 = [], n1 = [];
      for (const u of uids) { const r = ans.twist?.[u] ?? []; if (r[i0] != null) n0.push(r[i0]); if (r[i1] != null) n1.push(r[i1]); if (r[i0] != null && r[i1] != null) d.push(Math.abs(r[i1]) - Math.abs(r[i0])); }
      const md = mid(d); return { k, n0: n0.length, n1: n1.length, size: mid(d.map(Math.abs)), dir: md == null || md === 0 ? 0 : Math.sign(md) }; }).sort((a, b) => (b.size ?? -1) - (a.size ?? -1));
    const got = await fl.getByTestId('whatif-m1bar-flow-strip').evaluateAll((l) => l.map((g) => ({ k: g.getAttribute('data-key'), size: Number(g.getAttribute('data-size')), dir: Number(g.getAttribute('data-dir')),
      n0: Number(g.querySelector('[data-testid=whatif-m1bar-flow-now]').getAttribute('data-n')), n1: Number(g.querySelector('[data-testid=whatif-m1bar-flow-after]').getAttribute('data-n')) })));
    const way = await fl.getAttribute('data-way'), wd = want.map((x) => x.dir), wway = !wd[0] && !wd[1] ? 'none' : !wd[0] || !wd[1] ? 'one' : wd[0] === wd[1] ? (wd[0] < 0 ? 'down' : 'up') : 'apart';
    const said = (await fl.getByTestId('whatif-m1bar-flow-way').innerText()).trim(), rolls = await fl.getByTestId('whatif-m1bar-flow-roll').count();
    const ok = uids.length <= 300 && Number(await fl.getAttribute('data-n')) === uids.length && got.length === 2 && got.every((g, i) => g.k === want[i].k && g.n0 === want[i].n0 && g.n1 === want[i].n1 && Math.abs(g.size - want[i].size) < 1e-9 && g.dir === want[i].dir) && way === wway && rolls >= 1;
    check(`${tag} 판 8 §2-1 흐름: bar ${uids.length} · 롤 ${rolls} · 위 = ${got.map((g) => `${g.k}(가운데 ${g.size.toFixed(2)} · ${g.dir})`).join(' · ')} · "${said}"(${way})`, ok, { got, want, way, wway });
    if (OUT) { await fl.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await shot(fl, { path: `${OUT}/R10_p8_flow_${tag}${process.env.SUF || ''}_d${process.env.W || 1920}.png` }); }
  };
  try {
    // ① 90°
    await model(process.env.EQ || '');
    let body = await whatif(3, 90); // (FP4 — the camera that decides this model's margins; FP3 at 90° moves no grade here: FP4 stays the worst)
    const hd = body.getByTestId('whatif-head'), head = (await hd.innerText()).replace(/\s+/g, ' ');
    const n = { up: Number(await hd.getAttribute('data-up')), down: Number(await hd.getAttribute('data-down')), same: Number(await hd.getAttribute('data-same')) };
    const chip = (await body.locator('.muted').filter({ hasText: '돌아감' }).first().innerText().catch(() => '')).trim();
    check(`① 90°: "${chip}" · "${head.slice(0, 80)}" · ② ${await body.getByTestId('whatif-flow').count()} · up ${n.up} · down ${n.down} · same ${n.same}`,
      /FP4 90° 돌아감 → 바로잡음/.test(chip) && (await body.getByTestId('whatif-flow').count()) === 1 && n.up + n.down > 0 && (await body.getByTestId('whatif-m1-180').count()) === 0, { chip, head, n });
    { // ⑧ the same at 90° — the turned camera's corner moves sideways
      const three = body.getByTestId('whatif-m1bar-3d'); await three.waitFor({ timeout: 60000 }).catch(() => {});
      if (OUT && await three.count()) { await three.scrollIntoViewIfNeeded(); await p.waitForTimeout(1500); await shot(body.getByTestId('whatif-m1bar'), { path: `${OUT}/M1_3d_90_d${process.env.W || 1920}.png` }); }
      check(`⑧ 3D 90°: 칸 ${await three.count()}`, (await three.count()) === 1, {});
    }
    if (OUT) { // (검토 S8-20: the plate 7 picture — ① ② at the top, ④ under them: the body scrolled to its top · the M1 bar view folded away)
      await body.evaluate((el) => { const sc = el.closest('[data-testid=whatif-body]') ?? el; sc.scrollTop = 0; for (const e of el.querySelectorAll('*')) if (e.scrollTop) e.scrollTop = 0; });
      await p.waitForTimeout(300);
      await shot(body, { path: `${OUT}/M1_whatif_90_d1920.png` });
    }
    { // (걸음 0 판 8 §3: an M1 result's ④ matrix offers [비틀림] — two grids (now above · assumed below) coloured by the twist gauge)
      const m4 = body.getByTestId('wi7-p4'), tb = body.getByTestId('wi7-m4-twist');
      await tb.waitFor({ timeout: 15000 }).catch(() => {});
      const has = await tb.count();
      const h0 = has ? await body.getByTestId('wi7-m4-canvas').evaluate((c) => c.clientHeight) : 0;
      if (has) { await tb.click(); await p.waitForTimeout(300); }
      const h1 = has ? await body.getByTestId('wi7-m4-canvas').evaluate((c) => c.clientHeight) : 0;
      if (OUT && has) { await m4.scrollIntoViewIfNeeded(); await shot(m4, { path: `${OUT}/M1_matrix_twist_d1920.png` }); }
      check(`⑨ 판 8 §3 [비틀림]: 단추 ${has} · ${await m4.getAttribute('data-metric')} · 높이 ${h0} → ${h1}`, has === 1 && (await m4.getAttribute('data-metric')) === 'twist' && h1 > 2 * h0, { h0, h1 });
    }
    await flowCheck(body, '90');
    await sayCheck(body, '90', true);
    await p.context().close();
    // ② 180° — no grade moves · said · ② ③ folded
    await model(process.env.EQ || '');
    body = await whatif(2, 180);
    const h180 = (await body.getByTestId('whatif-m1-180').innerText().catch(() => '')).trim();
    check(`② 180°: "${h180.slice(0, 70)}" · ② ${await body.getByTestId('whatif-flow').count()} · ③ ${await body.getByTestId('whatif-table').count()}`,
      /등급이 바뀐 bar 0/.test(h180) && !/bar 0 개/.test(h180) && (await body.getByTestId('whatif-flow').count()) === 0 && (await body.getByTestId('whatif-table').count()) === 0, { h180 });
    { // ⑦ one bar now / turned back: 180° — the grade · margin the same · the shape changed (dark rows)
      const bar = body.getByTestId('whatif-m1bar'); await bar.getByTestId('whatif-m1bar-say').waitFor({ timeout: 120000 }).catch(() => {});
      const say = (await bar.getByTestId('whatif-m1bar-say').innerText().catch(() => '')).trim(), nch = Number(await bar.getAttribute('data-changed').catch(() => -1));
      const g0 = (await bar.getByTestId('whatif-m1bar-now-grade').innerText().catch(() => '')).trim(), g1 = (await bar.getByTestId('whatif-m1bar-after-grade').innerText().catch(() => '')).trim();
      const dark = await bar.locator('[data-testid=whatif-m1bar-after] tr[data-changed="1"]').count();
      // (S8-27d ①: a mirrored scene ties two cameras at the same margin — the deciding camera's name may change; a tie (their rates
      //  at the deciding layer within 0.05 %p) passes and is said)
      const gEl0 = bar.getByTestId('whatif-m1bar-now-grade'), gEl1 = bar.getByTestId('whatif-m1bar-after-grade');
      const c0 = await gEl0.getAttribute('data-deciding').catch(() => ''), c1 = await gEl1.getAttribute('data-deciding').catch(() => '');
      const rates = JSON.parse((await gEl1.getAttribute('data-rates').catch(() => '')) || '{}');
      const strip = (g, c) => g.replace(/^.*?등급/, '').replace(c || '\u0000', 'CAM');
      const tie = c0 !== c1 && c0 && c1 && rates[c0] != null && rates[c1] != null && Math.abs(rates[c0] - rates[c1]) <= 0.05;
      if (tie) console.log(`(동점 — ${c0} · ${c1}: ${rates[c0]} · ${rates[c1]} %)`);
      check(`⑦ 180° bar: "${say}" · 바뀐 지수 ${nch} · 굵은 줄 ${dark} · 지금 "${g0.slice(0, 40)}" = 뒤 "${g1.slice(0, 40)}"${tie ? ` · 동점 — ${c0} · ${c1}` : ''}`,
        /그대로/.test(say) && nch > 0 && dark === nch && (g0.replace(/^.*?등급/, '') === g1.replace(/^.*?등급/, '') || (tie && strip(g0, c0) === strip(g1, c1))), { say, nch, dark, g0, g1, c0, c1, rates });
    }
    { // ⑦b rc10 #1 (U-187): the cause words fold under '자세히' (none shown at first) · the waterfall pieces' µm = the words' µm
      const bar = body.getByTestId('whatif-m1bar'), c0 = bar.getByTestId('whatif-m1bar-now-cause');
      const has = await c0.count(), open0 = has ? await c0.evaluate((e) => e.open) : null;
      const shown0 = has ? (await c0.innerText()).replace(/\s+/g, ' ').trim() : '';
      if (has) { await c0.locator('summary').click(); await p.waitForTimeout(300); }
      const words = has ? (await c0.innerText()).replace(/\s+/g, ' ') : '';
      const um = [...words.matchAll(/([^·]+?) ([+−-]?\d+\.\d) /g)].length;
      const pieces = await bar.locator('[data-testid=whatif-m1bar-fac-now] [data-um]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-key'), e.getAttribute('data-um')]).filter((x) => x[1] !== ''));
      const same = pieces.every(([, v]) => words.includes(`${Number(v) >= 0 ? '+' : ''}${v}`));
      check(`⑦b rc10 #1 words folded: open ${open0} · shown "${shown0.slice(0, 20)}" · opened → µm ${um} · waterfall pieces ${pieces.length} all in the words ${same}`,
        has === 0 || (open0 === false && pieces.length > 0 && same), { open0, shown0, pieces, words: words.slice(0, 200) });
      if (OUT && has) { await shot(bar, { path: `${OUT}/R10_1_m1_words_folded_d${process.env.W || 1920}.png` }); }
    }
    { // ⑦c rc10 #2 (U-187): the growth modes — one svg · eight bars · the changed ones strong · no '자람 모드' word lines left per column
      const bar = body.getByTestId('whatif-m1bar'), m = bar.getByTestId('whatif-m1bar-modes');
      const svgs = await m.locator('svg').count(), rows = await m.getByTestId('whatif-m1bar-mode').evaluateAll((l) => l.map((e) => ({ k: e.getAttribute('data-k'), v: e.getAttribute('data-v'), now: e.getAttribute('data-now'), ch: e.getAttribute('data-changed'), op: e.getAttribute('opacity'), num: e.querySelector('[data-testid=whatif-m1bar-mode-num]')?.textContent ?? '', bold: e.querySelector('[data-testid=whatif-m1bar-mode-num]')?.getAttribute('font-weight') ?? '' })));
      const key = await m.getByTestId('whatif-m1bar-modes-key').count(); // (검토 S8-27b ①: the legend · the number 'now → assumed' · bold = changed)
      const f2 = (x) => (x === '' || x == null ? '—' : Number(x).toFixed(2)), numOk = rows.every((r) => r.num === `${f2(r.now)} → ${f2(r.v)}` && (r.bold === '700') === (r.ch === '1'));
      const oldLines = await bar.locator('[data-testid$="-modes"]').evaluateAll((l) => l.filter((e) => /^whatif-m1bar-(now|after)-modes$/.test(e.getAttribute('data-testid'))).length);
      const strongOk = rows.every((r) => (r.ch === '1') === (r.op === '1'));
      check(`⑦c rc10 #2 modes as bars: svg ${svgs} · bars ${rows.length} · changed ${rows.filter((r) => r.ch === '1').length} · strong = changed ${strongOk} · old word lines ${oldLines} · legend ${key} · now → assumed ${numOk}`,
        svgs === 1 && rows.length === 8 && strongOk && oldLines === 0 && key === 1 && numOk, { rows, key, numOk });
      if (OUT && svgs) { await shot(m, { path: `${OUT}/R10_2_m1_modes_d${process.env.W || 1920}.png` }); }
    }
    { // ⑦d font floor (검토 S8-27b ②): every visible svg <text> in the M1 panel ≥ 12 px — the field reads from afar
      const bar = body.getByTestId('whatif-m1bar');
      const got = await bar.evaluate((el) => { const all = [...el.querySelectorAll('svg text')].filter((x) => x.getClientRects().length);
        return { n: all.length, small: all.filter((x) => parseFloat(getComputedStyle(x).fontSize) < 12).map((x) => `${getComputedStyle(x).fontSize} '${(x.textContent || '').slice(0, 16)}'`) }; }).catch(() => ({ n: 0, small: ['(no panel)'] }));
      check(`⑦d font floor 12 px: svg text in the M1 panel ${got.n} · under 12 px ${got.small.length}`, got.n > 0 && got.small.length === 0, got.small.slice(0, 8));
      if (OUT && await bar.getByTestId('whatif-m1bar-margin').count()) { await bar.getByTestId('whatif-m1bar-margin').scrollIntoViewIfNeeded(); await shot(bar.getByTestId('whatif-m1bar-margin'), { path: `${OUT}/R10_m1_margin_line_d${process.env.W || 1920}.png` }); }
    }
    { // ⑧ 3D [지금 | 가정] (S7-188 §4): the bar's 3D in the M1 panel — a canvas, its words · the faint rings of now under the assumed
      const three = body.getByTestId('whatif-m1bar-3d'); await three.waitFor({ timeout: 60000 }).catch(() => {});
      const has = await three.count(), canvas = has ? await three.locator('canvas').count() : 0, words = has ? (await three.innerText()).replace(/\s+/g, ' ').trim() : '';
      check(`⑧ 3D [지금 | 가정] 180°: 칸 ${has} · 그림 ${canvas} · "${words.slice(0, 70)}"`, has === 1 && canvas === 1 && /테 = 지금|옅은 테/.test(words) && /180°/.test(words), { has, canvas, words });
      if (OUT && has) { await three.scrollIntoViewIfNeeded(); await p.waitForTimeout(1500); await shot(body.getByTestId('whatif-m1bar'), { path: `${OUT}/M1_3d_180_d${process.env.W || 1920}.png` }); }
    }
    await flowCheck(body, '180');
    await sayCheck(body, '180', false);
    if (OUT) await shot(body, { path: `${OUT}/M1_whatif_180_d1920.png` });
    await p.context().close();
    // ③ from the animation's '돌려 보기' head
    await model(process.env.EQ || '');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollanim"]').first().click();
    const anim = p.getByTestId('anim-body').last(); await anim.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    // (U-202: the turn's buttons in the body — the group's one value; the head's [만약 보기에서 등급 ▸])
    await anim.getByTestId('turn-deg-FP3-90').first().click(); await p.waitForTimeout(1000); // (U-212: the camera's own buttons)
    await p.getByTestId('anim-turn-head').first().waitFor({ timeout: 30000 });
    await anim.getByTestId('turn-whatif').first().click();
    body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const s = { m1: await body.getByTestId('wi-m1').isChecked().catch(() => false), cam: await body.getByTestId('wi-m1-cam').inputValue().catch(() => ''), turn: await body.getByTestId('wi-m1-turn').inputValue().catch(() => ''),
      span: (await body.getByTestId('wi-m1-span').innerText().catch(() => '')).trim(), carried: (await body.getByTestId('whatif-carried').innerText().catch(() => '')).replace(/\s+/g, ' ') };
    check(`③ from 돌려 보기: FP${Number(s.cam) + 1} ${s.turn}° · "${s.span}" · "${s.carried.slice(0, 50)}"`, s.m1 && s.cam === '2' && s.turn === '90' && /롤 \d+ 개/.test(s.span) && /넘어옴 — 애니메이션/.test(s.carried), s);
    await p.context().close();
    // ④ from the FP chart's '돌려 보기' head — the same; two cameras → the button off with the reason (M1 turns one camera)
    await model(process.env.EQ || '');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click();
    const fp = p.getByTestId('fprun-body').last(); await fp.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 120000 }); await p.waitForTimeout(1500);
    await fp.getByTestId('turn-deg-FP3-270').first().click(); await p.waitForTimeout(1000);
    await fp.getByTestId('turn-deg-FP1-180').first().click(); await p.waitForTimeout(600); // (U-212: a second camera at its own angle)
    const two = { off: await fp.getByTestId('turn-whatif').first().isDisabled(), why: await fp.getByTestId('turn-whatif').first().getAttribute('title') };
    await fp.getByTestId('turn-deg-FP1-0').first().click(); await p.waitForTimeout(600);
    await fp.getByTestId('turn-whatif').first().click();
    body = p.getByTestId('whatif-body').last(); await body.waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const f = { m1: await body.getByTestId('wi-m1').isChecked().catch(() => false), cam: await body.getByTestId('wi-m1-cam').inputValue().catch(() => ''), turn: await body.getByTestId('wi-m1-turn').inputValue().catch(() => ''),
      carried: (await body.getByTestId('whatif-carried').innerText().catch(() => '')).replace(/\s+/g, ' ') };
    check(`④ from the FP chart: FP${Number(f.cam) + 1} ${f.turn}° · "${f.carried.slice(0, 50)}" · two cameras → off "${two.why}"`,
      f.m1 && f.cam === '2' && f.turn === '270' && /넘어옴 — FP 연속 차트/.test(f.carried) && two.off && /카메라 하나/.test(two.why ?? ''), { f, two });
  } catch (e) { if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }).catch(() => {}); errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  process.exit(res.length >= 6 && res.every((r) => r.ok) ? 0 : 1); // (⑦ ⑧ came later — at least the six)
})();
