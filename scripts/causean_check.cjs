// 7단계 차례 4 걸음 1 (S7_차례4_걸음0_원인분석): 원인 분석 in a 2판 window (a work build, ?unfinished):
//   ① a model's rolls picked (Ctrl: three rolls of EQ · model) → the window shows rc8 ⑤ for them: the families found =
//      the server's /cause answer (same keys · order) · the verdict's words · the evidence tabs
//   ② in a window it does not write the app's pick (the explorer's selection unchanged) · its own roll picker not drawn
//   ③ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/causean_check.cjs <base url> [img dir] [equipment]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.argv[4] || null; // (EQ: an equipment whose rolls find something — the seed finds nothing)
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    const nr = Math.min(Number(process.env.ROLLS || 3), await p.locator('[role=treeitem][aria-level="4"]').count());
    await row(4, 0).click(); for (let i = 1; i < nr; i++) await row(4, i).click({ modifiers: [MOD] }); await p.waitForTimeout(400);
    const sel0 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).map((s) => s.split('\n')[0]).join(',');
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    const body = p.getByTestId('cause-body').first();
    await body.locator('[data-testid=cause-found]').waitFor({ timeout: 90000 });
    const eq = await body.getAttribute('data-eq'), rolls = (await body.getAttribute('data-rolls')).split(',').filter(Boolean), ds = await body.getAttribute('data-ds');
    const api = await p.evaluate(async ([e, r, d]) => (await (await fetch(`/api/equipments/${encodeURIComponent(e)}/cause?rolls=${encodeURIComponent(r.join(','))}&dataset=${d}`)).json()), [eq, rolls, ds]);
    const fams = await body.locator('[data-testid^=cause-fam-]').evaluateAll((l) => l.map((x) => x.dataset.testid.replace('cause-fam-', '')));
    const tabs = await body.locator('[data-testid^=cause-tab-]').count();
    check(`① ${eq} · rolls ${rolls.length}: families ${JSON.stringify(fams)} = the server's ${JSON.stringify((api.families ?? []).map((f) => f.key))} · evidence tabs ${tabs}`,
      rolls.length === nr && JSON.stringify(fams) === JSON.stringify((api.families ?? []).map((f) => f.key)) && tabs >= 10, { fams, api: (api.families ?? []).map((f) => f.key), tabs });
    // ③ 걸음 2: the evidence table is the first tab — its rows = the evidence the server's candidates name (weighed first); a row with a tab opens it
    { const f0 = (api.families ?? [])[0];
      const want = f0 ? [...new Set(f0.candidates.flatMap((c) => [...c.support, ...c.oppose, ...c.unknown]))].sort() : [];
      const sel = await body.locator('[data-testid=cause-tab-evidence][aria-selected=true]').count();
      const names = await body.locator('[data-testid=evidence-row]').evaluateAll((l) => l.map((r) => r.dataset.name));
      let went = 'none';
      const link = body.locator('[data-testid=evidence-row]', { hasText: '▸' }).first();
      if (await link.count()) { await link.click(); await p.waitForTimeout(300); went = (await body.locator('[role=tab][aria-selected=true]').getAttribute('data-testid')) ?? ''; }
      check(`③ 증거의 표 first (${sel}) · rows ${JSON.stringify(names)} = the server's evidence ${JSON.stringify(want)} · a linked row → ${went}`,
        sel === 1 && JSON.stringify([...names].sort()) === JSON.stringify(want) && (went === 'none' || went !== 'cause-tab-evidence'), { names, want, went });
      await body.locator('[data-testid=cause-tab-evidence]').click(); await p.waitForTimeout(200); }
    // ④ 걸음 4: the fishbone — its candidates = the server's (the first family) with the same ✔ ✘ counts · four big bones · at
    //    1280 words ≥ 11 px and no two candidate rows overlap · a candidate pressed → the staircase · the evidence column marked
    { const f0 = (api.families ?? [])[0];
      await body.locator('[data-testid=cause-tab-fishbone]').click(); await p.waitForTimeout(300);
      if (!f0) { const none = await body.locator('[data-testid=fish-none]').count(); // (nothing found — the tab says so, no picture)
        check(`④ 어골도: nothing found — the tab says so (${none})`, none === 1, { none });
        await body.locator('[data-testid=cause-tab-evidence]').click(); await p.waitForTimeout(200); }
      else {
      // S7-47 §1: at 1920 × 1080 and 1280 × 800 the picture (4 big bones · spine · head) is in the window without scrolling
      //   and its pane starts in the window's upper half
      const fit = {};
      for (const [vw, vh] of [[1920, 1080], [1280, 800]]) {
        await p.setViewportSize({ width: vw, height: vh }); await p.waitForTimeout(500);
        fit[`${vw}`] = await body.evaluate((el) => { el.scrollTop = 0; const r = el.getBoundingClientRect(), f = el.querySelector('[data-testid=fish]').getBoundingClientRect(),
          pane = el.querySelector('[data-testid=cause-tabpane-fishbone]').getBoundingClientRect();
          const parts = ['fish-head', 'fish-spine'].map((k) => el.querySelector(`[data-testid=${k}]`)).concat([...el.querySelectorAll('[data-testid=fish-side]')]);
          const inside = parts.every((x) => { const b = x.getBoundingClientRect(); return b.top >= r.top - 1 && b.bottom <= r.bottom + 1; });
          return { inside, n: parts.length, upper: Math.round(pane.top - r.top) <= Math.round(r.height / 2), fishBottom: Math.round(f.bottom - r.top), winH: Math.round(r.height) }; });
      }
      await p.setViewportSize({ width: 1920, height: 1065 }); await p.waitForTimeout(300);
      for (const m of await body.locator('[data-testid=fish-more]').all()) { await m.click(); await p.waitForTimeout(100); }
      const fish = await body.locator('[data-testid=fish-cand]').evaluateAll((l) => l.map((b) => `${b.dataset.id}:${b.dataset.support}:${b.dataset.oppose}`));
      const want = f0 ? f0.candidates.map((c) => `${c.id}:${c.support.length}:${c.oppose.length}`) : [];
      const big = await body.locator('[data-testid=fish-side]').count();
      await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(400);
      const geo = await body.evaluate((el) => { const rs = [...el.querySelectorAll('[data-testid=fish-cand]')].map((x) => x.getBoundingClientRect());
        let over = 0; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b2 = rs[j]; if (a.left < b2.right && b2.left < a.right && a.top < b2.bottom && b2.top < a.bottom) over++; }
        const small = [...el.querySelectorAll('[data-testid=fish] *')].filter((x) => x.childElementCount === 0 && x.textContent.trim() && parseFloat(getComputedStyle(x).fontSize) < 11).length;
        return { over, small }; });
      let stair = 0, marked = 0;
      if (fish.length) { await body.locator('[data-testid=fish-cand]').first().click(); await p.waitForTimeout(400);
        stair = await body.locator('[data-testid=cause-stair]').count();
        await body.locator('[data-testid=cause-tab-evidence]').click(); await p.waitForTimeout(300);
        marked = await body.locator('[data-testid=evidence-table] th[data-picked="1"]').count(); }
      await p.setViewportSize({ width: 1920, height: 1065 }); await p.waitForTimeout(300);
      check(`④ 어골도: candidates ${JSON.stringify(fish)} = the server's ${JSON.stringify(want)} (✔ ✘ counts) · big bones ${big} · at 1280 overlaps ${geo.over} · words < 11 px ${geo.small} · pressed → staircase ${stair} · evidence column marked ${marked} · fits ${JSON.stringify(fit)}`,
        Object.values(fit).every((x) => x.inside && x.n === 6 && x.upper) && JSON.stringify([...fish].sort()) === JSON.stringify([...want].sort()) && big === 4 && geo.over === 0 && geo.small === 0 && (!fish.length || (stair === 1 && marked === 1)), { fish, want, geo, stair, marked });
      await body.locator('[data-testid=cause-tab-fishbone]').click(); await p.waitForTimeout(300);
      if (OUT) await shot(p, { path: `${OUT}/S7_4_4_fishbone${EQ ? `_${EQ}` : ''}_d1920.png` });
      await body.locator('[data-testid=cause-tab-evidence]').click(); await p.waitForTimeout(200); } }
    if (OUT) await shot(p, { path: `${OUT}/S7_4_1_causean${EQ ? `_${EQ}` : ''}_d1920.png` });
    const sel1 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).map((s) => s.split('\n')[0]).join(',');
    const picker = await body.locator('[data-testid=cause-open-roll]').count(); // (U-178 11ce6f37: the window's own '롤 고르기 ▾' is meant — rc8's '롤 보기에서 열기' stays out)
    check(`② the explorer's pick unchanged (${sel0} → ${sel1}) · rc8's '롤 보기에서 열기' drawn ${picker}`, sel0 === sel1 && picker === 0, { sel0, sel1, picker });
    // ⑤ 1b: the tabs' ✔ and the staircase are the server's (tabs · candidates[].stair) · the family · tab · candidate chosen
    //    stay with the window (the page opened again)
    { const f0 = (api.families ?? [])[0], c0 = f0?.candidates?.[0];
      const marks = await body.locator('[role=tab][data-testid^=cause-tab-]').evaluateAll((l) => l.map((x) => [x.dataset.testid.slice(10), x.textContent.trim().endsWith('✔') ? 1 : x.textContent.trim().endsWith('–') ? 0 : null]));
      const wantMarks = marks.filter(([k]) => k in (api.tabs ?? {})).every(([k, v]) => v === (api.tabs[k] ? 1 : 0)) && Object.keys(api.tabs ?? {}).length === 7;
      let start = '', nSteps = -1, kept = null;
      if (c0) {
        await body.locator('[data-testid=cause-tab-fishbone]').click(); await p.waitForTimeout(200);
        await body.locator(`[data-testid=fish-cand][data-id="${c0.id}"]`).first().click(); await p.waitForTimeout(400);
        start = (await body.locator('[data-testid=cause-stair] ol li').first().textContent()) ?? '';
        nSteps = await body.locator('[data-testid=cause-stair-step]').count();
        await p.waitForTimeout(1200); // (the layout is saved)
        await p.reload({ waitUntil: 'networkidle' });
        const b2 = p.getByTestId('cause-body').first(); await b2.locator('[data-testid=cause-found]').waitFor({ timeout: 90000 }); await p.waitForTimeout(600);
        kept = { tab: await b2.locator('[data-testid=cause-tab-fishbone]').getAttribute('aria-selected'), stair: await b2.locator('[data-testid=cause-stair]').count(),
          head: ((await b2.locator('[data-testid=cause-stair] b').first().textContent().catch(() => '')) ?? '').split(' ')[0] };
      }
      const st = c0?.stair;
      const startOk = !c0 || (!!st && start.includes(`사전 몫 ${Math.round(st.prior * 100)} %`) && start.includes(`후보 ${st.n} `) && nSteps === st.steps.length);
      check(`⑤ 1b: tab marks = the server's ${JSON.stringify(api.tabs)} (${JSON.stringify(marks)}) · the staircase from the answer (${start.trim()} · steps ${nSteps}) · after the page opened again: ${JSON.stringify(kept)}`,
        wantMarks && startOk && (!c0 || (kept.tab === 'true' && kept.stair === 1 && kept.head === c0.id)), { marks, start, nSteps, kept, st }); }
    // ⑥ 차례 5 걸음 2: the Sankey's B layer = the answer (first family): nodes = sides with p > 0 · 그 밖 · 아직 가르지 못한 몫 (iff
    //    p_undecided > 0) · candidates · the family's bands add to 1 · a candidate pressed → 어골도 with its 근거 풀이
    { const b3 = p.getByTestId('cause-body').first(), f0 = (api.families ?? [])[0];
      if (f0) {
        await b3.locator('[data-testid=cause-tab-sankey]').click(); await p.waitForTimeout(400);
        const nodes = await b3.locator('[data-testid=sankey-node]').evaluateAll((l) => l.map((e) => e.dataset.id));
        const famOut = await b3.locator('[data-testid=sankey-band][data-from=fam]').evaluateAll((l) => l.reduce((s, e) => s + Number(e.dataset.v), 0));
        const want = ['fam', ...['equip', 'roll', 'camera'].filter((k) => f0.sides[k] && f0.sides[k].p > 0).map((k) => `s:${k}`), 'other', ...(f0.p_undecided > 0 ? ['undecided'] : []),
          ...['equip', 'roll', 'camera'].flatMap((k) => f0.candidates.filter((c) => c.side === k).sort((a, b) => b.p - a.p).map((c) => `c:${c.id}`))];
        const c0 = f0.candidates[0];
        if (OUT) await shot(p, { path: `${OUT}/S7_5_2_sankey${EQ ? `_${EQ}` : ''}_d1920.png` });
        // (S7-49 §1: the whisker on the bands' scale (≥ 2 px drawn) · at 1280 the note's lines are inside the window)
        await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(500);
        const fit1280 = await b3.evaluate((el) => { const r = el.getBoundingClientRect(), n = el.querySelector('[data-testid=sankey-note]').getBoundingClientRect(); return n.right <= r.right + 1 && n.left >= r.left - 1; });
        await p.setViewportSize({ width: 1920, height: 1065 }); await p.waitForTimeout(300);
        const whisk = await b3.locator('[data-testid=sankey-whisker]').evaluateAll((l) => l.map((e) => Math.abs(Number(e.getAttribute('y2')) - Number(e.getAttribute('y1')))));
        await b3.locator(`[data-testid=sankey-node][data-id="c:${c0.id}"]`).click(); await p.waitForTimeout(400);
        const onFish = await b3.locator('[data-testid=cause-tab-fishbone]').getAttribute('aria-selected'), head = ((await b3.locator('[data-testid=cause-stair] b').first().textContent().catch(() => '')) ?? '').split(' ')[0];
        check(`⑥ Sankey B: nodes ${JSON.stringify(nodes)} = the answer's · the family's bands Σ ${famOut.toFixed(6)} = 1 · ${c0.id} pressed → 어골도 ${onFish} · 근거 풀이 ${head} · whiskers ${JSON.stringify(whisk.map(Math.round))} px · note inside at 1280 ${fit1280}`,
          JSON.stringify(nodes) === JSON.stringify(want) && Math.abs(famOut - 1) < 1e-6 && onFish === 'true' && head === c0.id && fit1280 && whisk.length === f0.candidates.length && whisk.every((x) => x >= 2), { nodes, want, famOut, onFish, head, fit1280, whisk });
      } else check('⑥ Sankey B: no family — nothing to draw', true, null); }
    // ⑦ 차례 5 걸음 1: [집단] = /eqview/flow of the window's EP and rolls — fewer than 5 read: '판단 불가' with the count, no
    //    band · else the nodes are the answer's, the EP gives out at least its rolls, a middle node takes in what it gives out
    { const b4 = p.getByTestId('cause-body').first(), eq = await b4.getAttribute('data-eq'), rolls = (await b4.getAttribute('data-rolls')).split(',').filter(Boolean), ds = await b4.getAttribute('data-ds');
      await b4.locator('[data-testid=cause-tab-sankey]').click(); await p.waitForTimeout(300);
      await b4.locator('[data-testid=sankey-view-group]').click(); await b4.locator('[data-testid=sankey][data-kind=group][data-enough]').waitFor({ timeout: 60000 }); await p.waitForTimeout(300);
      const model = (api.rolls ?? [])[0]?.model ?? '';
      const fl = await p.evaluate(async ([e, m, r, d]) => (await (await fetch(`/api/eqview/flow?eq=${encodeURIComponent(e)}&model=${encodeURIComponent(m)}&rolls=${encodeURIComponent(r.join(','))}&dataset=${d}`)).json()), [eq, model, rolls, ds]);
      const short = await b4.locator('[data-testid=sankey-group-short]').count(), bands = await b4.locator('[data-testid=sankey-band]').count();
      const nodes = await b4.locator('[data-testid=sankey-node]').evaluateAll((l) => l.map((e) => e.dataset.id));
      const into = {}, out = {}; for (const l of fl.links ?? []) { out[l.from] = (out[l.from] ?? 0) + l.value; into[l.to] = (into[l.to] ?? 0) + l.value; }
      const mid = (fl.nodes ?? []).filter((n) => n.col === 1 && !['k:none', 'k:unread'].includes(n.id) && out[n.id] != null).every((n) => into[n.id] === out[n.id]);
      const shortTxt = short ? ((await b4.locator('[data-testid=sankey-group-short]').textContent()) ?? '') : '';
      check(`⑦ Sankey 집단: read ${fl.n_read} of ${fl.n_rolls} · enough ${fl.enough} → ${fl.enough ? `nodes ${nodes.length} = the answer's ${fl.nodes.length} · bands ${bands} · middle in = out ${mid}` : `'판단 불가' (${short}) "${shortTxt.slice(0, 40)}" · bands ${bands}`}`,
        fl.enough ? JSON.stringify([...nodes].sort()) === JSON.stringify(fl.nodes.map((n) => n.id).sort()) && bands === fl.links.length && mid : short === 1 && bands === 0 && shortTxt.includes(`읽은 롤 ${fl.n_read}개`), { fl, nodes, short });
      if (OUT) await shot(p, { path: `${OUT}/S7_5_1_sankey_group${EQ ? `_${EQ}` : ''}_d1920.png` }); }
    // ⑧ 차례 7 걸음 3 (증거 → 그 자리): the evidence table's button — its rolls = the family's measured rolls of the answer (a
    //    camera family: its camera) · pressed → those rolls are the explorer's pick · the FP run chart opens · the line says it
    { const b5 = p.getByTestId('cause-body').first(), f0 = (api.families ?? [])[0];
      if (f0 && !String(f0.key).startsWith('cam_')) {
        await b5.locator('[data-testid=cause-tab-evidence]').click(); await p.waitForTimeout(300);
        const want = api.rolls.map((r) => r.roll).filter((_, i) => f0.per_roll?.[i] != null);
        const btn = b5.locator('[data-testid=evidence-go]');
        const got = ((await btn.getAttribute('data-rolls')) ?? '').split(',').filter(Boolean);
        await btn.click(); await p.waitForTimeout(1500);
        const picked = await p.locator('[role=treeitem][aria-level="4"][aria-selected=true]').count();
        const run = await p.getByTestId('fprun-body').count();
        const said = ((await p.locator('body').textContent()) ?? '').includes(`근거 롤 ${want.length}개를 고르고 FP 연속 차트를 엶`);
        if (OUT) await shot(p, { path: `${OUT}/S7_7_3_evidence_place${EQ ? `_${EQ}` : ''}_d1920.png` });
        // (a narrow window — two side by side: the tab words stay on one line each — the row wraps)
        const squeezed = await b5.locator('[role=tab][data-testid^=cause-tab-]').evaluateAll((l) => l.filter((e) => e.getBoundingClientRect().height > 40).length);
        check(`⑨ the cause window beside another: tabs squeezed into a column ${squeezed} (0 — they wrap)`, squeezed === 0, squeezed);
        check(`⑧ 증거 → 그 자리: the button's rolls ${JSON.stringify(got)} = the family's measured ${JSON.stringify(want)} · pressed → picked ${picked} · FP 연속 차트 ${run} · said ${said}`,
          JSON.stringify(got) === JSON.stringify(want) && picked === want.length && run >= 1 && said, { got, want, picked, run, said });
      } else check('⑧ 증거 → 그 자리: no family (or a camera one — its data is made by gen_synthetic later)', true, null); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length >= 8 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
