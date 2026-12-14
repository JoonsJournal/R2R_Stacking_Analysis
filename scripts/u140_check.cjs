// U-140 on screen (S7_U140_걸음0_형상_기준 · 검토 S7-41b §2-2): a roll's bars in the 형상 지수 window and the 결론 window (a work build):
//   ① the bar's line = the server's labels (or, a bar not clean, '평소와 견주지 않음' — S7-43 §2) (barnorm — the off indices with the largest |z|, one per family, the stagger as '엇갈림
//      변동') or '평소 범위' · the off cells (|z| ≥ 3) marked = the server's `out` · the percentile's title holds p50 · p90 · p95
//   ② the 결론 window's top line = the same words · ③ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/u140_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2], OUT = process.argv[3];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-4: this check reads the old conclusion list — the one pages off)
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barindex"]');
    const body = p.getByTestId('barindex-body').first(); await body.getByTestId('barindex-labels').waitFor({ timeout: 60000 }); await p.waitForTimeout(400);
    const uid = await body.getAttribute('data-uid'), ds = await body.getAttribute('data-ds');
    const api = await p.evaluate(async ([u, d]) => (await fetch(`/api/bars/u/${encodeURIComponent(u)}/norm?dataset=${d}`)).json(), [uid, ds]);
    const line = (await body.getByTestId('barindex-labels').innerText()).trim();
    const words = api.labels.map((l) => `${l.words} ${l.z_mad > 0 ? '큼' : '작음'}`).join(' · ');
    const lineOk = !api.clean ? /깨끗하지 않은 bar\(더미 층이 섞인 데이터 세트\).*평소와 견주지 않음/.test(line) : api.labels.length ? line.startsWith(`이 bar: ${words} — `) && line.includes(`${api.k_mad.toFixed(2)} MAD`) : /평소 범위/.test(line);  // (검토 S7-43 §2: k in σ units · a bar not clean is not judged)
    const outs = await body.locator('[data-testid=barindex-table] tbody tr[data-out="1"]').evaluateAll((l) => l.map((r) => r.dataset.key));
    const wantOut = api.indices.filter((x) => x.out).map((x) => x.key);
    const pctTip = await body.locator('[data-testid=barindex-table] tbody tr').first().locator('td').nth(3).getAttribute('title');
    check(`① ${uid?.split('|')[3]}: "${line.slice(0, 70)}" = the server's labels (${api.labels.length}) · off cells ${outs.length} = ${wantOut.length} · the percentile's title "${(pctTip ?? '').slice(0, 50)}"`,
      lineOk && JSON.stringify(outs) === JSON.stringify(wantOut) && /p50 .* p90 .* p95/.test(pctTip ?? ''), { line, words, outs, wantOut, pctTip });
    if (OUT) await shot(p, { path: `${OUT}/S7_U140_barindex_d1600.png` });
    await p.click('.core-ribbon [data-cmd="open.barconcl"]');
    const cb = p.getByTestId('barconcl-body').first(); await cb.getByTestId('barconcl-u140').waitFor({ timeout: 60000 });
    const cline = (await cb.getByTestId('barconcl-u140').innerText()).trim();
    check(`② 결론's top line = the same: "${cline.slice(0, 70)}"`, cline === line, { cline, line });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 400)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
