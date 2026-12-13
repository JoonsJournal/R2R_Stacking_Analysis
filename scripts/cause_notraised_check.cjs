// U-180 (검토 S7-93a §2-1): the cause window says what the map shows on some of its rolls but it did not raise — under '찾은 것'
// '올리지 않은 것: {현상} — 롤 k / n · [그 롤만으로 보기]' (its tooltip: the map reads a roll alone · this window raises what half
// the rolls show) · pressed → the window's rolls = those (the explorer's pick as it is · '창에서 고름 [대상대로]') · there the
// family is found · [대상대로] → back · page errors 0. EQ=EQ033 PH=settle (a roll of ten). Usage: [EQ=… PH=…] node … <base> [outDir]
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3], EQ = process.env.EQ || 'EQ033', PH = process.env.PH || 'settle';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    const sel0 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-found').first().waitFor({ timeout: 180000 }); await p.waitForTimeout(2500);
    const line = p.getByTestId(`cause-not-raised-${PH}`).first();
    const text = (await line.innerText().catch(() => '')).replace(/\s+/g, ' '), rolls = ((await line.getAttribute('data-rolls').catch(() => '')) ?? '').split(',').filter(Boolean);
    const tip = (await p.getByTestId('cause-not-raised').first().getAttribute('title').catch(() => '')) ?? '';
    const one = (await line.locator('[data-testid=cause-one-roll]').innerText().catch(() => '')).trim();
    check(`①' one roll — said: "${one}" (검토 S7-95 §2)`, rolls.length !== 1 || /롤 1개 — 그 롤의 모양만 봄/.test(one), { one });
    const of0 = (await p.getByTestId('cause-rolls-of').first().innerText().catch(() => '')).trim();
    check(`① ${EQ} (${of0}): "${text}" · tooltip "${tip.slice(0, 40)}…" · not in 찾은 것 (${await p.getByTestId(`cause-fam-${PH}`).count()})`,
      /올리지 않은 것: .+ — 롤 \d+ \/ \d+/.test(text) && rolls.length >= 1 && /절반 이상/.test(tip) && (await p.getByTestId(`cause-fam-${PH}`).count()) === 0, { text, rolls, tip });
    if (OUT) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
      await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
      await shot(p, { path: `${OUT}/U180_cause_notraised_d1920.png` });
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150); await p.locator('.core-ribbon [data-cmd="cmd.explorer"]').first().click(); await p.waitForTimeout(600);
    }
    await p.getByTestId(`cause-not-raised-go-${PH}`).first().click(); await p.waitForTimeout(6000);
    const of1 = (await p.getByTestId('cause-rolls-of').first().innerText().catch(() => '')).trim(), w1 = await p.getByTestId('cause-win-picked').count();
    const sel1 = (await p.locator('[role=treeitem][aria-selected=true]').allInnerTexts()).join('|');
    const famThere = await p.getByTestId(`cause-fam-${PH}`).count(), lineThere = await p.getByTestId(`cause-not-raised-${PH}`).count();
    check(`② [그 롤만으로 보기] → ${of1} · '창에서 고름' (${w1}) · ${PH} in 찾은 것 (${famThere}) · its line gone (${lineThere}) · the explorer's pick the same (${sel0 === sel1})`,
      new RegExp(`롤 ${rolls.length} /`).test(of1) && w1 === 1 && famThere === 1 && lineThere === 0 && sel0 === sel1, { of1, w1, famThere, lineThere });
    await p.getByTestId('cause-back').first().click(); await p.waitForTimeout(6000);
    const of2 = (await p.getByTestId('cause-rolls-of').first().innerText().catch(() => '')).trim();
    check(`③ [대상대로] → back (${of2} = ${of0})`, of2 === of0 && (await p.getByTestId(`cause-not-raised-${PH}`).count()) === 1, { of2, of0 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
