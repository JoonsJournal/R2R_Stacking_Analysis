// 5단계 차례 5 걸음 4 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10 Q2 · Q3): 진단 in a 2판 window. One 진단 on 롤 분석 ›
// 보기 (the old-frame row gone) · the model only → the period's first roll (Q4), its head says so, rc8's [닫기] not drawn · two
// rolls beside the FP run chart → the diagnosis asked once for both (the frame's store) · a candidate pressed → the head
// "강조: …" (the group's — Q3) · its × lets it go · an evidence line's bar → the group's current bar (the explorer's foot).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/diag_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = [];
    p.on('request', (r) => { const u = r.url(); if (/\/roll-diagnosis\?/.test(u)) { const s = new URL(u).searchParams; asked.push(`${s.get('rolls')}|${s.get('exclude') ?? ''}`); } });
    // (the synthetic data set's diagnoses have no candidate — none of 13 models tried: one is added to the server's answer
    //  so a candidate can be pressed; everything else is the server's)
    await p.route(/\/roll-diagnosis\?/, async (route) => {
      const r = await route.fetch(); const d = await r.json();
      if (!d.candidates?.length) {
        d.sides = { ...(d.sides ?? {}), roll: { p: 0.6, pct: '60 %', range: ['40 %', '80 %'] } };
        d.candidates = [{ id: 'R1', side: 'roll', cases: ['A7'], score: 1, p: 0.6, pct: '60 %', range: ['40 %', '80 %'], strength: '보통', support: [], oppose: [], check: '—', lean: null }];
      }
      await route.fulfill({ response: r, json: d });
    });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const named = (await p.locator('.core-ribbon-panel .core-group', { has: p.locator('.core-group-name', { hasText: '보기' }) }).locator('[data-cmd]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), (e.textContent ?? '').trim()]))).filter(([, w]) => w === '진단');
    check(`step 4: one 진단 in 롤 분석 › 보기 (${named.map(([c]) => c).join(' · ')}) — the old-frame row gone`, named.length === 1 && named[0][0] === 'open.rolldiag', named);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click();
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rolldiag"]');
    const body = p.getByTestId('diag-body'), win = p.locator('.core-win', { has: body });
    const head = async () => ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    await body.locator('[data-testid=diag-panel][data-level]').waitFor({ timeout: 120000 }); await p.waitForTimeout(1000);
    const g = await body.evaluate((e) => ({ rolls: e.dataset.rolls, close: e.querySelectorAll('[data-testid=diag-close]').length, sections: e.querySelectorAll('[data-testid^=diag-] h4').length }));
    check(`Q4: the model only — the period's first roll (${g.rolls}) · ${g.sections} sections · rc8's [닫기] not drawn (${g.close}) · its head "${await head()}"`,
      g.rolls && !g.rolls.includes(',') && g.sections >= 6 && g.close === 0 && /^첫 롤 — 롤을 고르면 그 롤들/.test(await head()), g);
    // two rolls · the FP run chart in the same group: the diagnosis asked once for both
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click(); await p.waitForTimeout(300);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(500);
    await p.click('.core-ribbon [data-cmd="open.fprun"]');
    await p.getByTestId('fprun-body').waitFor({ timeout: 120000 });
    await p.waitForFunction(() => (document.querySelector('[data-testid=diag-body]')?.getAttribute('data-rolls') ?? '').includes(','), null, { timeout: 60000 });
    await body.locator('[data-testid=diag-panel][data-level]').waitFor({ timeout: 180000 }); await p.waitForTimeout(8000);
    const two = (await body.getAttribute('data-rolls')) ?? '';
    const plain = asked.filter((x) => x === `${two}|`);
    check(`two rolls beside the FP run chart — the diagnosis asked once for both (${plain.length})`, two.split(',').length === 2 && plain.length === 1, asked);
    // a candidate pressed: the group's stress on the head · its × lets it go
    const cand = body.locator('[data-testid=diag-cand] summary').first();
    let h1 = '', h2 = '', f1 = '';
    if (await cand.count()) {
      await cand.click(); await p.waitForTimeout(800);
      h1 = await head(); f1 = (await body.getAttribute('data-focus')) ?? '';
      await win.locator('[data-cmd="win.lineClear"]').click(); await p.waitForTimeout(800);
      h2 = await head();
    }
    check(`Q3: a candidate pressed — the head "${h1}" (${f1}) · its × lets it go ("${h2}")`, /^강조: R1 시트 두께/.test(h1) && !/⟨/.test(h1) && f1 === 'hyp-R1' && !/강조/.test(h2) && !(await body.getAttribute('data-focus')), { h1, h2, f1 });
    // an evidence line's bar: the group's current bar
    const ev = body.locator('[data-testid=diag-ev][data-id=E4] button.link').first(); // (E4: a tab and a bar — here the bar, the page stays)
    let cur = '';
    if (await ev.count()) { await ev.click(); await p.waitForTimeout(1500); cur = (await body.getAttribute('data-cur')) ?? ''; }
    check(`an evidence line with a bar (E4) pressed — the group's current bar (${cur}) · the page stays (${new URL(p.url()).pathname})`, /\|Bar21\|/.test(cur) && new URL(p.url()).pathname === '/' && (await p.locator('[data-shell-frame]').count()) > 0, { cur, url: p.url() });
    { // review S5-11 (다): an evidence line naming a tab only (E2 — 롤 경향) opens that 2판 window (the frame's open.<kind>), the page stays
      const n0 = await p.getByTestId('trend-body').count();
      await body.locator('[data-testid=diag-ev][data-id=E2] button.link').first().click(); await p.waitForTimeout(2500);
      const n1 = await p.getByTestId('trend-body').count();
      check(`a tab-only evidence line (E2 · 롤 경향) — a 롤 경향 window opens here (${n0} → ${n1}) · the page stays (${new URL(p.url()).pathname})`, n1 === n0 + 1 && new URL(p.url()).pathname === '/', { n0, n1, url: p.url() });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
