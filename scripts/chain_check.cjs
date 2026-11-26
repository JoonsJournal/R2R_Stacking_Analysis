// 5단계 차례 5 걸음 4 (S5_차례5_걸음0_사슬_진단_경향.md · review S5-10): 품질 사슬 in a 2판 window. One 품질 사슬 on the 롤 분석
// tab (the old-frame row gone) · the model only → the period's first roll (Q4), its head says so, no select of its own · the
// index from the window's tool row → asked with it · two rolls → both drawn, the conclusion the first picked ("고른 롤의
// 첫"), the other asked with the conclusion's index · a bar of the second roll clicked → the conclusion its roll ("지금 bar
// 의 롤" — Q1) · a double click → the detail pane on that bar, the page stays.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/chain_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = [];
    p.on('request', (r) => { const u = r.url(); if (/\/quality-chain\?/.test(u)) { const s = new URL(u).searchParams; asked.push(`${s.get('roll')}:${s.get('metric') ?? ''}`); } });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(200);
    const named = (await p.locator('.core-ribbon [data-cmd]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), (e.textContent ?? '').trim()]))).filter(([, w]) => w === '품질 사슬');
    check(`step 4: one 품질 사슬 on 롤 분석 (${named.map(([c]) => c).join(' · ')}) — the old-frame row gone`, named.length === 1 && named[0][0] === 'open.rollchain', named);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click();
    await p.click('.core-ribbon [data-cmd="open.rollchain"]');
    const body = p.getByTestId('chain-body'), win = p.locator('.core-win', { has: body });
    const head = async () => ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    await body.getByTestId('chain-svg').waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const g = await body.evaluate((e) => ({ selects: e.querySelectorAll('select').length, rolls: e.dataset.rolls, bars: e.querySelectorAll('[data-testid=chain-bar]').length }));
    check(`Q4: the model only — the period's first roll (${g.rolls}) · ${g.bars} bars · no select of its own (${g.selects}) · its head "${await head()}"`,
      g.rolls && !g.rolls.includes(',') && g.bars > 10 && g.selects === 0 && /^첫 롤 — 롤을 고르면 그 롤들/.test(await head()), g);
    { // 걸음 7: rc8's tool row not drawn — the window's tool row has the tool · 전체 범위 · 값 맞춤 (the part answers them)
      const tools = await win.locator('.core-win-tools [data-cmd]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), e.getAttribute('aria-disabled')]));
      const has = (id) => tools.find(([c]) => c === id);
      const own = await body.locator('[data-testid=chain-tool], [data-testid$=-hint]').count();
      await win.locator('.core-win-tools [data-cmd="opt.rollchain.tool.pan"]').click(); await p.waitForTimeout(300);
      const pan = await win.locator('.core-win-tools [data-cmd="opt.rollchain.tool.pan"]').getAttribute('aria-pressed');
      // (전체 범위 does it: ⌘ + wheel zooms the group's bar axis — fewer bars drawn — and the command draws them all again)
      const shown = async () => JSON.parse((await body.getByTestId('chain-svg').getAttribute('data-bar-x')) ?? '[]').length;
      const all = await shown();
      const sv = await body.getByTestId('chain-svg').boundingBox();
      await p.mouse.move(sv.x + sv.width * 0.5, sv.y + sv.height * 0.5);
      await p.keyboard.down('Meta'); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(120); } await p.keyboard.up('Meta'); await p.waitForTimeout(800);
      const zoomed = await shown();
      await win.locator('.core-win-tools [data-cmd="chain.full"]').click(); await p.waitForTimeout(800);
      const back = await shown();
      check(`step 7: 전체 범위 — zoomed ${all} → ${zoomed} bars · the command → ${back}`, zoomed < all && back === all, { all, zoomed, back });
      await win.locator('.core-win-tools [data-cmd="opt.rollchain.tool.select"]').click(); await p.waitForTimeout(300);
      check(`step 7: rc8's tool row not drawn (${own}) · the window's: tool · 전체 범위 · 값 맞춤 (disabled: ${['chain.full', 'chain.valueFit'].map((x) => has(x)?.[1] ?? 'no').join(' · ')}) · 이동 pressed (${pan})`,
        own === 0 && has('opt.rollchain.tool.select') && has('chain.full') && has('chain.full')[1] !== 'true' && has('chain.valueFit') && has('chain.valueFit')[1] !== 'true' && pan === 'true', tools);
    }
    const n0 = asked.length;
    await win.locator('.core-win-tools [data-cmd="opt.rollchain.metric"]').click();
    await p.locator('[data-list="opt.rollchain.metric"] [data-cmd="opt.rollchain.metric.Bow"]').click(); await p.waitForTimeout(2500);
    check(`step 4: the index from the tool row — asked with it (${asked.slice(n0).join(' · ')})`, asked.slice(n0).some((x) => x.endsWith(':Bow')) && (await body.getAttribute('data-metric')) === 'Bow', asked);
    // two rolls (the model let go first — a roll inside the model picked is only its current one)
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click(); await p.waitForTimeout(300);
    const n1 = asked.length;
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(4000);
    const rolls = ((await body.getAttribute('data-rolls')) ?? '').split(',');
    const g2 = await body.evaluate((e) => ({ cur: e.dataset.cur, bars: e.querySelectorAll('[data-testid=chain-bar]').length, focus: e.querySelectorAll('[data-testid=chain-bar][data-focus=true]').length }));
    const h2 = await head();
    check(`two rolls — both drawn (${g2.bars} bars · ${g2.focus} the conclusion's) · the conclusion the first picked ("${h2}") · the other asked with its index (${asked.slice(n1).join(' · ')})`,
      rolls.length === 2 && g2.cur === rolls[0] && g2.bars > g2.focus && g2.focus > 0 && /고른 롤의 첫/.test(h2) && asked.slice(n1).some((x) => x.startsWith(`${rolls[1]}:`) && x.endsWith(':Bow')), { rolls, g2, h2 });
    // a bar of the second roll clicked — the conclusion its roll (Q1)
    const pt = await body.evaluate((e) => { const g = e.querySelector('[data-testid=chain-bar][data-focus=false] rect'); if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, uid: g.parentElement.dataset.uid }; });
    if (pt) { await p.mouse.click(pt.x, pt.y); await p.waitForTimeout(3000); }
    const h3 = await head();
    check(`Q1: a bar of the second roll clicked (${pt?.uid}) — the conclusion its roll (${await body.getAttribute('data-cur')} · "${h3}")`, !!pt && (await body.getAttribute('data-cur')) === rolls[1] && /지금 bar 의 롤/.test(h3), { pt, h3 });
    // a double click — the detail pane on that bar
    const pt2 = await body.evaluate((e) => { const g = e.querySelector('[data-testid=chain-bar] rect'); const r = g.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, lab: (g.parentElement.querySelector('title')?.textContent ?? '').split(' · ')[0] }; });
    await p.mouse.dblclick(pt2.x, pt2.y); await p.waitForTimeout(1500);
    const dp = (await p.locator('[data-testid=detail]').textContent().catch(() => '')) ?? '';
    check(`step 9: a double click — the detail pane on ${pt2.lab} (${dp.includes(pt2.lab)}) · the page stays`, !!pt2.lab && dp.includes(pt2.lab) && !/\/bar\//.test(p.url()), { lab: pt2.lab, dp: dp.slice(0, 120) });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
