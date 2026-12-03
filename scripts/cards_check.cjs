// 5단계 차례 2 (S5_차례2_걸음0_Cards.md): ③'s cards as 2판 windows — 롤 요약 · 프로파일 비교 · 롤 비교 — step by step.
// (Step 15: done — opened here in a build given out: no `?unfinished`.) Steps 1 ~ 3: the three on the 롤 분석 tab (the 개요 group, beside 롤 매트릭스). Step 4: each draws rc8's card from the
// model's matrix — 롤 요약 says the rolls picked (or the model's when the model is picked) · 프로파일 비교 a line per roll
// (five at most — more: the frame's refusal, unit-tested) · 롤 비교 the model's rolls whatever is picked (rc8's O ②) · the matrix asked once for the three.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/cards_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
const IDS = ['rollsum', 'rollcmp', 'rollstats'];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    const asked = { matrix: 0 }, bad = [];
    p.on('request', (r) => { if (/\/matrix\?/.test(r.url())) asked.matrix++; });
    p.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/api/')) bad.push(`${r.status()} ${r.url().split('?')[0]}`); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const got = [];
    for (const id of IDS) {
      const btn = p.locator(`.core-ribbon [data-cmd="open.${id}"]`).first();
      const n = await btn.count();
      if (!n) { got.push({ id, n }); continue; }
      const off = await btn.getAttribute('aria-disabled');
      await btn.hover(); await p.waitForTimeout(900);
      const tip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '').trim();
      got.push({ id, n, off, text: (await btn.textContent())?.trim(), tip: tip.slice(0, 60) });
      await p.mouse.move(960, 600); await p.waitForTimeout(200);
    }
    check(`steps 1 ~ 3: 롤 요약 · 프로파일 비교 · 롤 비교 on the 롤 분석 tab (${got.map((x) => `${x.text}${x.off === 'true' ? ' — off' : ''}`).join(' · ')})`,
      got.length === 3 && got.every((x) => x.n === 1 && x.off !== 'true'), got);
    // 걸음 4: the model picked → the three windows
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(3, 0).click(); await p.waitForTimeout(200);
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.tile"]'); await p.click('.core-ribbon-tabs [data-tab="tab.roll"]');
    const m0 = asked.matrix;
    for (const id of IDS) { await p.click(`.core-ribbon [data-cmd="open.${id}"]`); await p.waitForTimeout(400); }
    const sum = p.getByTestId('cards-body-sum'), cmp = p.getByTestId('rollcmp-body') /* (rc5 #4: 프로파일 비교's 2판 body) */, st = p.getByTestId('cards-body-stats');
    await sum.getByTestId('roll-summary').waitFor({ timeout: 30000 }); await st.getByTestId('roll-stats').waitFor({ timeout: 30000 }); await p.waitForTimeout(1000);
    const t0 = (await sum.getByTestId('roll-summary-title').textContent())?.trim();
    const share0 = await st.getByTestId('roll-stats').getAttribute('data-share-roll');
    check(`step 4: the model picked — 롤 요약 "${t0}" · 롤 비교 drawn (roll share ${share0}) · 프로파일 비교 asks to choose rolls`, /^표시 중 롤 \d+개 요약$/.test(t0 ?? '') && share0 != null && (await cmp.textContent()).includes('롤을 고르세요'), { t0, share0 });
    const stLine = ((await p.locator('.core-win', { has: st }).locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    check(`step 12 · S5-2 §6: 롤 비교's head says its rolls are not the rolls chosen ("${stLine}")`, /^롤 \d+개 — 고른 롤과 무관$/.test(stLine), stLine);
    { // step 12 (S4-24 §2): dark — the cards' panels are the theme's paper (not rc8's white) and no word under 12 px
      if ((await p.evaluate(() => document.documentElement.dataset.theme)) !== 'dark') { await p.click('.core-merged-right [data-cmd="theme"]'); await p.waitForTimeout(400); }
      const look = await p.evaluate(() => {
        const panels = [...document.querySelectorAll('.baro-cards-body .panel')].map((e) => getComputedStyle(e).backgroundColor);
        const cmp = document.querySelectorAll('[data-testid=rollcmp-body]').length; // (rc5 #4: 프로파일 비교 is a 2판 body — no rc8 paper)
        let small = 0;
        for (const el of document.querySelectorAll('.baro-cards-body *, [data-testid=rollcmp-body] *')) if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(el).fontSize) < 12) small++;
        return { panels, small, cmp };
      });
      check(`step 12: dark — the cards' paper (${[...new Set(look.panels)].join(' · ')}) not white · words under 12 px ${look.small}`, look.panels.length >= 2 && look.cmp === 1 && look.panels.every((c) => c !== 'rgb(255, 255, 255)') && look.small === 0, look);
    }
    check(`step 4: three windows of one model — the matrix asked ${asked.matrix - m0} time(s) (the frame's store)`, asked.matrix - m0 === 1, asked);
    // two rolls picked
    // (a roll inside the model picked is only its current one — ARCH_02: the set is let go first, then two rolls)
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.locator('[data-testid=explorer-foot] [data-cmd="explorer.unpick"]').click(); await p.waitForTimeout(300);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(2500);
    const t1 = (await sum.getByTestId('roll-summary-title').textContent())?.trim();
    const lines = await cmp.locator('[data-testid=rollcmp-line]').count();
    const share1 = await st.getByTestId('roll-stats').getAttribute('data-share-roll');
    check(`step 4: two rolls picked — 롤 요약 "${t1}" · 프로파일 비교 ${lines} lines · 롤 비교 the same (roll share ${share0} → ${share1} — not the rolls picked)`, /^선택 롤 .+·.+ 요약$/.test(t1 ?? '') && lines === 2 && share1 === share0, { t1, lines, share0, share1 });
    // all five rolls of the model (five at most — the model has five: more is the frame's refusal, in the unit tests)
    for (let i = 2; i < 5; i++) await row(4, i).click({ modifiers: ['Meta'] });
    await p.waitForTimeout(2000);
    const five = await cmp.locator('[data-testid=rollcmp-line]').count();
    check(`step 4: five rolls — 프로파일 비교 five lines (${five})`, five === 5, five);
    { // 걸음 8: the pointer over 프로파일 비교 — the frame's tooltip (the position · a line per roll) · Recharts' own box not drawn
      const g = await cmp.locator('[data-testid=rollcmp-svg]').first().boundingBox();
      await p.mouse.move(g.x + g.width * 0.4, g.y + g.height * 0.5); await p.mouse.move(g.x + g.width * 0.42, g.y + g.height * 0.5); await p.waitForTimeout(800);
      const tip = ((await p.locator('.core-tip').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ');
      const own = await cmp.locator('.recharts-default-tooltip').count();
      check(`step 8: the pointer over 프로파일 비교 — the frame's tooltip ("${tip.slice(0, 50)}") · Recharts' box ${own}`, /^위치 /.test(tip) && /R00101000: /.test(tip) && own === 0, { tip, own });
      await p.mouse.move(5, 300); await p.waitForTimeout(400);
      check(`step 8: away — the tooltip goes (${await p.locator('.core-tip').count()})`, (await p.locator('.core-tip').count()) === 0);
    }
    check(`step 4: no 4xx · 5xx asked (${bad.length})`, bad.length === 0, bad.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
