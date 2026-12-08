// rc5 #2 따르는 창 (S7_설비원인_걸음0 §6 · 검토 S7-57e §3 · S7-67): equipment picked (three), arranged — 설비 순위 · 설비 요약 ·
// 관리도 ① a row of 설비 순위 pressed → 설비 요약 and 관리도 follow that equipment (their heads '따름: …') · the
// status line '지금: …' · 설비 순위 itself keeps its target (marked only) ② nothing is asked for rolls or bars (never down —
// a roll window over three equipment would open split in three: not here) ③ another row → they follow it · [되돌리기] → the first again · ✕ → back to the pick
// ④ a new pick in the explorer → the lead let go (stale) · page errors 0.
// Usage: node scripts/eq_sync_check.cjs http://127.0.0.1:8071   (scratch — never the user's data set)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const asked = []; p.on('request', (r) => { const u = r.url(); if (/\/api\/(roll|rolls|bar|bars|fprun|layers)\b/.test(u.replace(BASE, ''))) asked.push(u.replace(BASE, '').slice(0, 80)); });
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]');
    const rows = p.locator('[role=treeitem][aria-level="2"]');
    await rows.nth(0).click(); await rows.nth(1).click({ modifiers: [MOD] }); await rows.nth(2).click({ modifiers: [MOD] }); await p.waitForTimeout(300);
    await W.arrange(p, 'tile');
    for (const k of ['eqrank', 'eqsummary', 'eqcontrol']) { await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); await p.waitForTimeout(800); }
    await W.eqrankValues(p).catch(() => {}); // (상자 처음 → [값])
    await p.getByTestId('cmp-row').first().waitFor({ timeout: 60000 }).catch(async () => { console.log('  (windows:', JSON.stringify(await W.wins(p)), JSON.stringify(await W.drawn(p)), '· rank body:', ((await p.locator('section.core-win[data-kind=eqrank]').innerText().catch(() => '')) ?? '').replace(/\n/g, ' / ').slice(0, 300), ')'); }); await p.waitForTimeout(1500);
    const head = (k) => p.locator(`section.core-win[data-kind=${k}] .core-win-target`).first().innerText().catch(() => '');
    const status = () => p.locator('[data-area=status]').innerText().catch(() => '');
    const h0 = { sum: await head('eqsummary'), ctl: await head('eqcontrol'), rank: await head('eqrank') };
    const rowsR = p.getByTestId('cmp-row'), eqA = await rowsR.nth(1).getAttribute('data-equip'), eqB = await rowsR.nth(2).getAttribute('data-equip'); // (not the first — 설비 요약's current one already: nothing to follow)
    const n0 = asked.length;
    await rowsR.nth(1).dispatchEvent('click'); await p.waitForTimeout(1500);
    const h1 = { sum: await head('eqsummary'), ctl: await head('eqcontrol'), rank: await head('eqrank') }, st1 = await status();
    const led = await p.locator('[role=tree] [data-lead]').evaluateAll((l) => l.map((e) => (e.textContent ?? '').trim().slice(0, 8)));
    check(`①b the explorer marks it (${led.join(' · ')}) — the pick unchanged`, led.length >= 1 && led.some((x) => x.startsWith(eqA)), { led });
    check(`① 설비 순위 '${eqA}' pressed → 설비 요약 "${h1.sum}" · 관리도 "${h1.ctl}" follow · status "${(st1.match(/지금: [^\n]*/) ?? [''])[0]}" · 설비 순위 keeps "${h1.rank}"`,
      h1.sum.includes('따름') && h1.sum.includes(eqA) && h1.ctl.includes('따름') && h1.ctl.includes(eqA) && st1.includes(`지금: ${eqA}`) && h1.rank === h0.rank, { h0, h1, st1 });
    check(`② never down: asked for rolls or bars after the press: ${asked.length - n0}`, asked.length === n0, { asked: asked.slice(n0) });
    await rowsR.nth(2).dispatchEvent('click'); await p.waitForTimeout(1200);
    const h2 = await head('eqsummary');
    await p.locator('[data-area=status] [data-cmd="lead.back"]').click(); await p.waitForTimeout(800);
    const h3 = await head('eqsummary');
    await p.locator('[data-area=status] [data-cmd="lead.clear"]').click(); await p.waitForTimeout(800);
    const h4 = await head('eqsummary'), st4 = await status();
    check(`③ '${eqB}' → "${h2}" · [되돌리기] → "${h3}" · ✕ → "${h4}" (the pick again — status without '지금')`, h2.includes(eqB) && h3.includes(eqA) && h4 === h0.sum && !st4.includes('지금:'), { h2, h3, h4, st4 });
    await rowsR.nth(1).dispatchEvent('click'); await p.waitForTimeout(800);
    await rows.nth(3).click(); await p.waitForTimeout(1500); // (a new pick in the explorer)
    const h5 = await head('eqsummary'), st5 = await status();
    check(`④ a new pick in the explorer → the lead let go (설비 요약 "${h5}" · status without '지금': ${!st5.includes('지금:')})`, !h5.includes('따름') && !st5.includes('지금:'), { h5, st5 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 5 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
