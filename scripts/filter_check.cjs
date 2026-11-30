// 7단계 차례 0 걸음 3-2 (U-152 · S7_차례0_걸음3_걸음0 §3 · §9): the filter slice in the explorer — 설비 · 모델 chips ('… 전부'
// when empty), a chip's list (checks · find · [보이는 것 모두] [비움] · closes on a press outside · Enter · Esc), the rows and
// the count inside (롤 · bar — the script's own sum over the server's list), one line said with [되돌리기], a chip's ✕,
// [모두 풀기], [걸러진 것 모두 고름] (the data set's row picked), and another data set lets the filter go.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/filter_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const api = await p.evaluate(async () => { const all = await (await fetch('/api/datasets')).json(); const ds = all.find((d) => d.default).id; return { ds, others: all.filter((d) => d.id !== ds).map((d) => d.id), tree: await (await fetch(`/api/explorer?dataset=${ds}`)).json() }; });
    // (the script's own answer: rolls · bars inside a fence of equipment and model names)
    const own = (eqs, models) => { let r = 0, n = 0; for (const e of api.tree.equipments) { if (eqs.length && !eqs.includes(e.equip)) continue;
      for (const pr of e.products) { if (models.length && !models.includes(pr.product)) continue; for (const x of pr.rolls) { r += 1; n += x.n_bars; } } } return { r, n }; };
    const slice = p.getByTestId('slice-explorer');
    await slice.waitFor({ timeout: 30000 });
    const chip = (k) => slice.locator(`[data-slice=${k}]`);
    const count = async () => { const c = slice.getByTestId('slice-count'); return { r: Number(await c.getAttribute('data-rolls')), n: Number(await c.getAttribute('data-bars')) }; };
    const eqRows = async () => (await p.locator('[role=treeitem][aria-level="2"]').allInnerTexts()).map((x) => x.trim().split(/\s+/)[0]);
    const all0 = own([], []), c0 = await count();
    check(`empty: '${(await chip('eq').innerText()).trim()}' · '${(await chip('model').innerText()).trim()}' · inside 롤 ${c0.r} · bar ${c0.n} (the server: ${all0.r} · ${all0.n})`,
      /설비 전부/.test(await chip('eq').innerText()) && /모델 전부/.test(await chip('model').innerText()) && c0.r === all0.r && c0.n === all0.n, { c0, all0 });
    // ── 설비: two of the list, closed by a press outside ──
    const eqs = api.tree.equipments.map((e) => e.equip);
    const two = eqs.slice(0, 2);
    await chip('eq').locator('.baro-slice-open').click(); await p.waitForTimeout(300);
    const items = await p.getByTestId('slice-list-eq').locator('[data-item]').evaluateAll((l) => l.map((e) => e.getAttribute('data-item')));
    for (const id of two) await p.locator(`[data-testid=slice-list-eq] [data-item="${id}"] input`).check();
    if (OUT) await shot(p, { path: `${OUT}/S7_3_slice_list_d1920.png` });
    await p.mouse.click(1500, 900); await p.waitForTimeout(600);
    const c1 = await count(), a1 = own(two, []), rows1 = await eqRows(), say1 = ((await p.getByTestId('say-line').textContent().catch(() => '')) ?? '').trim();
    check(`설비 list = the server's (${items.length}) · two checked, a press outside → '${(await chip('eq').innerText()).trim()}' · rows ${rows1.join(' ')} · 롤 ${c1.r} · bar ${c1.n} (own ${a1.r} · ${a1.n}) · said "${say1}"`,
      items.join() === eqs.join() && /설비 2/.test(await chip('eq').innerText()) && rows1.join() === two.join() && c1.r === a1.r && c1.n === a1.n && /거르개를 바꿨습니다/.test(say1), { items, rows1, c1, a1, say1 });
    // ── [되돌리기] on the line: back to all ──
    await p.getByTestId('say-line').locator('button').click(); await p.waitForTimeout(500);
    const c2 = await count();
    check(`[되돌리기]: '${(await chip('eq').innerText()).trim()}' · 롤 ${c2.r} (all ${all0.r}) · rows from ${(await eqRows()).slice(0, 3).join(' ')} … (${(await eqRows()).length} in view)`, /설비 전부/.test(await chip('eq').innerText()) && c2.r === all0.r && (await eqRows()).join() === eqs.slice(0, (await eqRows()).length).join() && (await eqRows()).length > 2, c2); // (the tree draws the rows in view)
    // ── 설비 again (Enter closes) · 모델: the models of those two, one by find (Esc closes) ──
    await chip('eq').locator('.baro-slice-open').click(); await p.waitForTimeout(300);
    for (const id of two) await p.locator(`[data-testid=slice-list-eq] [data-item="${id}"] input`).check();
    await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    const modelsOf2 = [...new Set(api.tree.equipments.filter((e) => two.includes(e.equip)).flatMap((e) => e.products.map((x) => x.product)))].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
    await chip('model').locator('.baro-slice-open').click(); await p.waitForTimeout(300);
    const mItems = await p.getByTestId('slice-list-model').locator('[data-item]').evaluateAll((l) => l.map((e) => e.getAttribute('data-item')));
    const m1 = modelsOf2[0];
    await p.getByTestId('slice-find').fill(m1); await p.waitForTimeout(200);
    const found = await p.getByTestId('slice-list-model').locator('[data-item]').count();
    await p.locator('[data-testid=slice-list-model] [data-cmd="slice.shown"]').click();
    await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    const c3 = await count(), a3 = own(two, [m1]);
    check(`Enter closes · 모델 list = the models of the two (${mItems.join(' ')}) · find '${m1}' → ${found} · [보이는 것 모두] · Esc closes → '${(await chip('model').innerText()).trim()}' · 롤 ${c3.r} · bar ${c3.n} (own ${a3.r} · ${a3.n})`,
      /설비 2/.test(await chip('eq').innerText()) && mItems.join() === modelsOf2.join() && found >= 1 && /모델 1/.test(await chip('model').innerText()) && c3.r === a3.r && c3.n === a3.n, { mItems, modelsOf2, found, c3, a3 });
    const dsCount = ((await p.locator('[role=treeitem][aria-level="1"]').first().innerText()).match(/롤\s*([\d,]+)/) ?? [])[1];
    check(`the data set's row counts what is inside (롤 ${dsCount} — ${a3.r})`, Number(String(dsCount).replace(/,/g, '')) === a3.r, dsCount);
    if (OUT) await shot(p, { path: `${OUT}/S7_3_slice_explorer_d1920.png` });
    // ── a chip's ✕ (that key only) · [모두 풀기] ──
    await slice.locator('[data-cmd="slice.clear.model"]').click(); await p.waitForTimeout(400);
    const c4 = await count(), a4 = own(two, []);
    check(`모델 ✕: '${(await chip('model').innerText()).trim()}' · 설비 stays '${(await chip('eq').innerText()).trim()}' · 롤 ${c4.r} (own ${a4.r})`, /모델 전부/.test(await chip('model').innerText()) && /설비 2/.test(await chip('eq').innerText()) && c4.r === a4.r, c4);
    // ── [걸러진 것 모두 고름]: the data set's row picked ──
    await slice.locator('[data-cmd="slice.pickAll"]').click(); await p.waitForTimeout(400);
    const foot = (await p.getByTestId('explorer-foot').innerText()).replace(/\s+/g, ' ');
    check(`[걸러진 것 모두 고름]: the data set picked — one, the data set in use ("${foot.slice(0, 60)}" — the data set's row is not a picked row; its words come with 3-6)`, /1개 선택/.test(foot) && foot.includes(api.ds), foot);
    await slice.locator('[data-cmd="slice.clearAll"]').click(); await p.waitForTimeout(400);
    const c5 = await count();
    check(`[모두 풀기]: both '… 전부' · 롤 ${c5.r} (all ${all0.r}) · no [모두 풀기] left (${await slice.locator('[data-cmd="slice.clearAll"]').count()})`,
      /설비 전부/.test(await chip('eq').innerText()) && /모델 전부/.test(await chip('model').innerText()) && c5.r === all0.r && (await slice.locator('[data-cmd="slice.clearAll"]').count()) === 0, c5);
    // ── 걸음 3-5 the period chip: 2주 — the data's last 14 days (its last roll's day in) · the count inside ──
    const days = api.tree.equipments.flatMap((e) => e.products.flatMap((x) => x.rolls.map((r) => (r.start ?? '').slice(0, 10)))).filter(Boolean).sort();
    const last = days[days.length - 1], d14 = new Date(`${last}T00:00:00Z`); d14.setUTCDate(d14.getUTCDate() - 13);
    const from = d14.toISOString().slice(0, 10) < days[0] ? days[0] : d14.toISOString().slice(0, 10);
    await chip('period').locator('.baro-slice-open').click(); await p.waitForTimeout(300);
    await p.locator('[data-testid=slice-list-period] [data-period="14"]').click(); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
    const per = await chip('period').getAttribute('data-period'), cP = await count();
    const ownP = days.filter((d) => d >= from && d <= last).length;
    check(`기간 2주 → ${per} (own ${from}|${last}) · '${(await chip('period').innerText()).trim()}' · 롤 ${cP.r} (own ${ownP})`, per === `${from}|${last}` && cP.r === ownP, { per, cP, ownP });
    await slice.locator('[data-cmd="slice.clear.period"]').click(); await p.waitForTimeout(400);
    check(`기간 ✕ → '${(await chip('period').innerText()).trim()}' · 롤 ${(await count()).r}`, /기간 전부/.test(await chip('period').innerText()) && (await count()).r === all0.r, {});
    // ── 걸음 3-6: the data set picked — unfiltered a roll window is off · filtered to one equipment of one model (EP): on ──
    const oneEq = api.tree.equipments.find((e) => e.products.length === 1).equip;
    const fprunOff = async () => { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200); return p.locator('.core-ribbon [data-cmd="open.fprun"]').first().getAttribute('aria-disabled'); };
    await p.locator('[role=treeitem][aria-level="1"]').first().click(); await p.waitForTimeout(400);
    const off0 = await fprunOff();
    await chip('eq').locator('.baro-slice-open').click(); await p.waitForTimeout(300);
    await p.locator(`[data-testid=slice-list-eq] [data-item="${oneEq}"] input`).check(); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
    const off1 = await fprunOff();
    check(`the data set picked: FP 연속 차트 off unfiltered (${off0}) · filtered to ${oneEq} (one model — EP) on (${off1})`, off0 === 'true' && off1 == null, { off0, off1 });
    // ── S7-15 §2: opened again with the filter on — the slice says so once · 그대로 둠 hides it ──
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2000);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const s2 = p.getByTestId('slice-explorer'); await s2.waitFor({ timeout: 30000 }); await p.waitForTimeout(800);
    const st0 = await s2.getByTestId('slice-stale').count();
    await s2.locator('[data-cmd="slice.staleKeep"]').click().catch(() => {}); await p.waitForTimeout(300);
    const st1 = await s2.getByTestId('slice-stale').count();
    check(`opened again with the filter on: '지난 거르개가 켜져 있습니다' (${st0}) · 그대로 둠 → gone (${st1}) · the filter kept ('${(await s2.locator('[data-slice=eq]').innerText()).trim()}')`, st0 === 1 && st1 === 0 && /설비 1/.test(await s2.locator('[data-slice=eq]').innerText()), { st0, st1 });
    await s2.locator('[data-cmd="slice.clearAll"]').click(); await p.waitForTimeout(400);
    // ── another data set: the filter goes (its ids are that data set's) · back again ──
    if (api.others.length) {
      await chip('eq').locator('.baro-slice-open').click(); await p.waitForTimeout(300);
      await p.locator(`[data-testid=slice-list-eq] [data-item="${two[0]}"] input`).check(); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      const other = p.locator('[role=treeitem][aria-level="1"]').nth(1);
      await other.click(); await p.waitForTimeout(2500);
      const s2 = p.getByTestId('slice-explorer'); await s2.waitFor({ timeout: 60000 });
      const eqText = (await s2.locator('[data-slice=eq]').innerText()).trim();
      await p.locator('[role=treeitem][aria-level="1"]').nth(1).click(); await p.waitForTimeout(2500); // (back to the first)
      check(`another data set: the filter let go ('${eqText}')`, /설비 전부/.test(eqText), eqText);
    } else console.log('(said: one data set only — the switch not seen)');
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
