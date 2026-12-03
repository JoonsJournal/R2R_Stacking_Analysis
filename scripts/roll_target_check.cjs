// rc5 #5 (검토 S7-83 §2 · U-165 L1): 롤 요약 = the roll windows' '대상' — ① a model picked · FP 연속 차트 → '대상' is the summary
// card of that model ② two rolls → the card takes them (the conclusion line) ③ a linked fragment pressed → the window that
// explains it opens (the first equipment with one, of a few) ④ 롤 요약 itself — no second card in its '대상' ⑤ 프로파일 비교
// of two groups → the first group's card, said · page errors 0.  Usage: node scripts/roll_target_check.cjs <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const eqs = p.locator('[role=treeitem][aria-level="2"]');
  const open = async (row) => { if ((await row.getAttribute('aria-expanded')) !== 'true') { await row.locator('.core-fold').click(); await p.waitForTimeout(400); } };
  const modelOf = async (i) => { const e = eqs.nth(i); await open(e); return e.locator('xpath=following::*[@role="treeitem"][@aria-level="3"][1]'); };
  const target = async () => { if (!(await p.locator('[role=tab][id=dtab-target]').count())) { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500); }
    await p.locator('[role=tab][id=dtab-target]').first().click(); await p.waitForTimeout(800); };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p); await W.arrange(p, 'none').catch(() => {});
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    const m0 = await modelOf(0), mName = ((await m0.innerText()) ?? '').split('\n')[0].trim();
    await m0.click(); await p.waitForTimeout(300);
    await p.locator('.core-ribbon [data-cmd="open.fprun"]').first().click(); await p.waitForTimeout(2500);
    await target();
    const part = p.getByTestId('roll-target-part'); await part.waitFor({ timeout: 60000 });
    await p.waitForSelector('[data-testid=roll-target-part] [data-testid=roll-summary]', { timeout: 60000 }).catch(() => {});
    const model = await part.getAttribute('data-model'), card = await part.locator('[data-testid=roll-summary]').count();
    check(`① a model (${mName}) · FP 연속 차트 → '대상' is its summary card (${model} · card ${card})`, !!model && model.endsWith(mName) && card === 1, { model, mName, card });
    await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(300); // (a roll inside a picked model is only its current one — let go first)
    await open(m0); const r1 = m0.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'), r2 = m0.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][2]');
    await r1.click(); await r2.click({ modifiers: [MOD] }); await p.waitForTimeout(2500);
    const rolls = (await part.getAttribute('data-rolls')) ?? '', concl = await part.locator('[data-testid=roll-conclusion]').count();
    check(`② two rolls → the card takes them (${rolls.split(',').length}) · the conclusion line (${concl})`, rolls.split(',').filter(Boolean).length === 2 && concl === 1, { rolls, concl });
    // ③ a linked fragment — the first equipment of a few that has one
    let pressed = null;
    for (let i = 0; i < 6 && !pressed; i++) {
      await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(200);
      const m = await modelOf(i); await open(m);
      const a = m.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'), c = m.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][2]');
      await a.click(); await c.click({ modifiers: [MOD] }); await p.waitForTimeout(3000);
      const fr = p.locator('[data-testid=roll-target-part] [data-testid=roll-conclusion-frag]:not([disabled])').first();
      if (await fr.count()) { const before = await p.locator('section.core-win').evaluateAll((l) => l.map((e) => e.getAttribute('data-kind')));
        await fr.click(); await p.waitForTimeout(2500); const after = await p.locator('section.core-win').evaluateAll((l) => l.map((e) => e.getAttribute('data-kind')));
        pressed = { before, after, added: after.filter((k) => !before.includes(k)) }; }
    }
    check(`③ a linked fragment pressed → the window that explains it (${pressed ? pressed.added.join(' · ') || pressed.after.join(' · ') : 'no linked fragment in six equipment'})`,
      !!pressed && pressed.added.some((k) => ['rollmargin', 'rollheat', 'rolldatum', 'rollchain', 'fprun'].includes(k)), pressed); // (the new one is the tab shown — drawn windows, not a count)
    // ④ 롤 요약 itself
    await W.closeAll(p); await (await modelOf(0)).click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollsum"]').first().click(); await p.waitForTimeout(2500);
    await target();
    const twice = await p.locator('[data-testid=detail] [data-testid=roll-target-part], [data-testid^=detail-part] [data-testid=roll-target-part]').count();
    check(`④ 롤 요약 itself — no second card in its '대상' (${twice})`, twice === 0, { twice });
    // ⑤ two groups
    await W.closeAll(p); await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {});
    const g1 = (await modelOf(0)).locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]'); await open(await modelOf(0)); await g1.click();
    const mb = await modelOf(1); await open(mb); await mb.locator('xpath=following::*[@role="treeitem"][@aria-level="4"][1]').click({ modifiers: [MOD] }); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollcmp"]').first().click(); await p.waitForTimeout(2500);
    await target();
    const firstSay = ((await p.getByTestId('roll-target-first').innerText().catch(() => '')) ?? '').trim();
    check(`⑤ 프로파일 비교 of two groups → the first group's card, said ("${firstSay}")`, /묶음 2/.test(firstSay), { firstSay });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 5 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
