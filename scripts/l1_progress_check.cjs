// 7단계 차례 1 걸음 3-4 (S7_차례1_걸음0 §1-5 · §6 ① · S7_차례1_걸음3_걸음0 §4): the L1 job as the map window sees it, on a
// data set whose labels are NOT done yet (a copy — the runner makes it: its own server, the copy the one in use):
//   ① nothing picked → 현상 지도 A opens on the data set whole · its question starts the job (ensure) · '계산 a / b' in the head
//   ② while it runs (30 s, every 250 ms): a grows · pending cells fewer · the stale band shows at most once per 20 rows
//      (moved() bumps every 20 — never the 2 s blink of /q/jobs)
//   ③ target A (two equipment) → 📌 → target B: the pinned window stays A · unpinned it reads B — its cells and its a / b
//      (the rolls of B, not the data set's)
//   ④ stop (the status line's [계산 중지] — /q/jobs/<id>/stop) → held, nothing counted while held · [이어 하기] (start) → never below where it stopped ·
//      at the end rows = total, nothing failed (no roll counted twice)
//   ⑤ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/l1_progress_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.default)?.id);
    const status = () => p.evaluate(async (d) => (await (await fetch(`/api/eqview/phenom/status?dataset=${d}`)).json()), ds);
    const s0 = await status();
    check(`the data set's labels are not done (state ${s0.state} · ${s0.done} / ${s0.total})`, s0.done < s0.total, s0);
    // ① nothing picked → the data set whole
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.eqmap"]').first().click();
    await p.waitForSelector('[data-testid=eqgrid][data-ready="1"]', { timeout: 30000 });
    const body = p.locator('[data-testid=eqmap-body]'), g = p.locator('[data-testid=eqgrid]');
    const l1 = async () => { const [a, n] = ((await body.getAttribute('data-l1')) ?? '0/0').split('/').map(Number); return { a, n }; };
    const head = async () => (await p.locator('.core-win').first().innerText()).split('\n').slice(0, 4).join(' · ');
    await p.waitForFunction(() => /계산 [\d,]+ \/ [\d,]+/.test(document.querySelector('.core-win')?.textContent ?? ''), null, { timeout: 30000 });
    const h1 = await head();
    check(`① nothing picked: the data set whole, its job started — the head "${h1.slice(0, 90)}"`, /데이터 세트 전부/.test(h1) && /계산 [\d,]+ \/ [\d,]+/.test(h1), h1);
    // ② while it runs
    const first = await l1(), pend0 = JSON.parse(await g.getAttribute('data-states')).pending;
    let shows = 0, was = false;
    for (let i = 0; i < 120; i++) {
      const on = (await p.locator('.core-win .core-stale').count()) > 0;
      if (on && !was) shows += 1;
      was = on; await p.waitForTimeout(250);
    }
    const last = await l1(), pend1 = JSON.parse(await g.getAttribute('data-states')).pending, grew = last.a - first.a;
    check(`② 30 s running: a ${first.a} → ${last.a} of ${last.n} · pending cells ${pend0} → ${pend1} · the stale band shown ${shows} time(s) (≤ ${Math.ceil(grew / 20) + 1} — once per 20 rows at most)`,
      grew > 0 && pend1 < pend0 && shows <= Math.ceil(grew / 20) + 1, { first, last, pend0, pend1, shows });
    // ③ A → 📌 → B
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    const idOf = async (n) => ((await tr(n).innerText()).split('\n')[0] ?? '').trim();
    const A = [await idOf(0), await idOf(1)], B = [await idOf(2), await idOf(3)];
    const rollsOf = async (n) => Number(((await tr(n).innerText()).match(/롤 ([\d,]+)/)?.[1] ?? '0').replace(/,/g, ''));
    const nA = (await rollsOf(0)) + (await rollsOf(1)), nB = (await rollsOf(2)) + (await rollsOf(3));
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    await p.waitForFunction(() => document.querySelector('[data-testid=eqgrid]')?.getAttribute('data-rows') === '2', null, { timeout: 20000 });
    const gb = await g.boundingBox();
    await p.mouse.click(gb.x + gb.width + 40, gb.y + gb.height + 40, { button: 'right' }); await p.waitForTimeout(300); // (the empty place)
    await p.locator('[data-testid=quick-menu] [data-cmd="win.pin"]').first().click(); await p.waitForTimeout(300);
    await tr(2).click(); await tr(3).click({ modifiers: [MOD] }); await p.waitForTimeout(1500);
    const pinnedFirst = await g.getAttribute('data-first-row'), pinnedL1 = await l1();
    check(`③ 📌 to A (${A.join(' · ')}) then B picked: the pinned window stays A (first row ${pinnedFirst} · a / b of ${pinnedL1.n} rolls = A's ${nA})`, pinnedFirst === A[0] && pinnedL1.n === nA, { pinnedFirst, pinnedL1, nA });
    await p.mouse.click(gb.x + gb.width + 40, gb.y + gb.height + 40, { button: 'right' }); await p.waitForTimeout(300);
    await p.locator('[data-testid=quick-menu] [data-cmd="win.pin"]').first().click();
    await p.waitForFunction((b0) => document.querySelector('[data-testid=eqgrid]')?.getAttribute('data-first-row') === b0, B[0], { timeout: 20000 });
    const bL1 = await l1();
    check(`③ unpinned: it reads B (${B.join(' · ')}) — its cells (first row ${await g.getAttribute('data-first-row')}) and its a / b (${bL1.a} / ${bL1.n} = B's ${nB} rolls)`, bL1.n === nB, { bL1, nB });
    // ④ stop → held → resume
    const s1 = await status();
    if (s1.state === 'running' && s1.job?.job_id) {
      await p.evaluate(async (id) => { await fetch(`/api/q/jobs/${id}/stop`, { method: 'POST' }); }, s1.job.job_id); // (the status line's [계산 중지] — stop for everyone)
      let s2 = await status();
      for (let i = 0; i < 40 && s2.state !== 'held'; i++) { await p.waitForTimeout(500); s2 = await status(); }
      await p.waitForTimeout(3000);
      const s3 = await status();
      check(`④ stopped → held (${s2.state}) · nothing counted while held (${s2.done} → ${s3.done} in 3 s)`, s2.state === 'held' && s3.done === s2.done, { s2, s3 });
      await p.evaluate(async (d) => { await fetch(`/api/eqview/phenom/start?dataset=${d}&waiter=l1check`, { method: 'POST' }); }, ds);
      let s4 = await status(), low = s4.done;
      for (let i = 0; i < 1200 && s4.state !== 'done'; i++) { await p.waitForTimeout(500); s4 = await status(); low = Math.min(low, s4.done); }
      check(`④ resumed → done (${s4.state}) · never below where it stopped (${s3.done} ≤ lowest ${low}) · rows ${s4.rows} = total ${s4.total} · failed ${s4.failed}`,
        s4.state === 'done' && low >= s3.done && s4.rows >= s4.total && s4.failed === 0, s4);
    } else check(`④ the job was still running to stop it (${s1.state})`, false, s1);
    if (OUT) { await shot(p, { path: `${OUT}/S7_3_l1_progress_d1920.png` }); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 7 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
