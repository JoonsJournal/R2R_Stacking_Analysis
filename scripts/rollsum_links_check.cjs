// 검토 S7-57b #6 (FEEDBACK_1201_롤 L2): 롤 요약's conclusion fragments are buttons again — pressed, the window that explains
// it opens (마진·Grade · 층 히트맵 · Datum 추세), a layer fragment on that layer (the group's chosen layer).
// Usage: node scripts/rollsum_links_check.cjs http://127.0.0.1:8057 [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8057', OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const KIND = { L1: '마진·Grade', L2: '마진·Grade', L3: '층 히트맵', L4: 'Datum 추세' };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(700);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const tr = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    let frags = 0, seen = [], hasL3 = false;
    for (let e = 0; e < Number(process.env.TRIES || 14) && !hasL3; e++) { // (an equipment whose rolls give linked fragments)
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      const expand = async (it) => { if ((await it.getAttribute('aria-expanded')) !== 'true') { await it.locator('.core-fold').click({ timeout: 5000 }); await p.waitForTimeout(500); } };
      const eqId = `EQ${String(e + 1).padStart(3, '0')}`; await p.getByPlaceholder('이름으로 거르기').fill(eqId); await p.waitForTimeout(600);
      const eqRow = p.locator('[role=treeitem][aria-level="2"]').filter({ hasText: eqId }).first(); if (!(await eqRow.count())) { console.log(`  try ${e}: ${eqId} not in the tree`); continue; } await expand(eqRow);
      const eqName = ((await eqRow.textContent()) ?? '').match(/EQ\d+/)?.[0] ?? '';
      const allL3 = p.locator('[role=treeitem][aria-level="3"]'); let mi = -1;
      for (let k = 0; k < await allL3.count(); k++) { const prev = await allL3.nth(k).evaluate((el) => { let x = el.previousElementSibling; while (x && x.getAttribute('aria-level') !== '2') x = x.previousElementSibling; return x?.textContent ?? ''; }); if (prev.includes(eqName)) { mi = k; break; } }
      if (mi < 0) { console.log(`  try ${e}: no model row under ${eqName}`); continue; }
      await expand(allL3.nth(mi));
      const rollsOf = await allL3.nth(mi).evaluate((el) => { const out = []; let x = el.nextElementSibling; while (x && x.getAttribute('aria-level') === '4') { out.push(x); x = x.nextElementSibling; } return out.length; });
      const firstRoll = await allL3.nth(mi).evaluate((el) => [...el.parentElement.children].indexOf(el.nextElementSibling));
      const rowAt = (n) => p.locator('[role=treeitem]').nth(n);
      if (!rollsOf) { console.log(`  try ${e}: ${eqName} no rolls shown`); continue; }
      await rowAt(firstRoll).click(); if (rollsOf > 1) await rowAt(firstRoll + 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
      await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollsum"]').first().click();
      await p.locator('[data-testid=roll-conclusion]').first().waitFor({ timeout: 30000 }).catch(() => {});
      frags = await p.locator('[data-testid=roll-conclusion-frag]:not([disabled])').count();
      seen.push(frags); hasL3 = (await p.locator('[data-testid=roll-conclusion-frag][data-rule=L3]:not([disabled])').count()) > 0;
    }
    check(`fragments with a link are buttons (enabled ${frags} — tries ${seen.join(' · ')}) · ${hasL3 ? 'a layer fragment (L3) found' : 'NO layer fragment (L3) in these data — its layer path only by rollLinks.test'}`, frags >= 1, { seen });
    const rules = await p.locator('[data-testid=roll-conclusion-frag]:not([disabled])').evaluateAll((bs) => bs.map((x) => x.getAttribute('data-rule')));
    const done = new Set();
    for (let i = 0; i < rules.length; i++) {
      const r = rules[i]; if (done.has(KIND[r] ?? r)) continue; done.add(KIND[r] ?? r);
      const n0 = (await W.wins(p)).length; // (rc5 #1: a new window is the tab shown — every window, not the drawn ones)
      await p.locator('[data-testid=roll-conclusion-frag]:not([disabled])').nth(i).click(); await p.waitForTimeout(3500);
      const n1 = (await W.wins(p)).length;
      const title = ((await p.locator('.core-win.active').first().textContent().catch(() => '')) ?? '').slice(0, 40);
      const want = KIND[r];
      let extra = '', ok = n1 === n0 + 1 && !!want && title.includes(want);
      if (r === 'L3') {
        const txt = await p.locator('[data-testid=roll-conclusion-frag]:not([disabled])').nth(i).textContent();
        const sel = await p.locator('.core-win.active [data-testid=heat-body]').first().getAttribute('data-sel-layer').catch(() => null);
        extra = ` · "${(txt ?? '').slice(0, 24)}" → the group's layer ${sel}`; ok = ok && sel != null && (txt ?? '').includes(String(Number(sel)));
        if (OUT) { await p.waitForTimeout(4000); await shot(p, { path: `${OUT}/S7_57b_rollsum_link_heat_d1920.png` }); }
      }
      check(`${r} pressed → a new window "${want}" (windows ${n0} → ${n1} · active "${title.slice(0, 20)}")${extra}`, ok, { r, n0, n1, title });
      await W.winOf(p, 'rollsum'); await p.waitForTimeout(1500); // (rc5 #1: the new window is the tab shown — 롤 요약's tab brought back)
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length >= 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
