// 5단계 차례 4 걸음 4 (S5_차례4_걸음0_풀링_마진.md · review S5-8 §2): 마진·Grade in a 2판 window. One 마진·Grade on the 롤 분석
// and 설비 분석 tabs (the old-frame row gone) · a model picked → rc8's panel drawn from the frame's answers (no select of its
// own) over the rolls the model shows (its head says so) · the index from the window's tool row → asked with it · the what-if
// command off with its reason (no roll picked) · two rolls picked → its head "고른 롤 2개" · the command pressed → asked.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/margin_check.cjs <base url>
const { chromium } = require('playwright');
const { zoomCheck } = require('./lib/zoomCheck.cjs');

const BASE = process.argv[2], OUT = process.argv[3]; // (OUT: the U-185 pictures)
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, ...(OUT ? { colorScheme: "dark" } : {}) }) /* (pictures dark — 검토 S7-119) */).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = { mg: [], wi: [] };
    p.on('request', (r) => { const u = r.url(); if (/\/margin-grade\?/.test(u)) asked.mg.push(new URL(u).searchParams.get('metric')); if (/\/whatif-rolls\?/.test(u)) asked.wi.push(new URL(u).searchParams.get('rolls')); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const ones = [];
    for (const tab of ['tab.roll', 'tab.eq']) {
      await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(200);
      ones.push((await p.locator('.core-ribbon [data-cmd]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-cmd'), (e.textContent ?? '').trim()]))).filter(([, w]) => w === '마진·Grade').map(([c]) => c).join(','));
    }
    check(`step 4: one 마진·Grade on 롤 분석 · 설비 분석 (${ones.join(' | ')}) — the old-frame row gone`, ones.every((x) => x === 'open.rollmargin'), ones);
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300); await p.locator('[role=treeitem][aria-level="3"]').first().click();
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmargin"]');
    const body = p.getByTestId('margin-body'), win = p.locator('.core-win', { has: body });
    await body.locator('.mg-grid').waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const g = await body.evaluate((e) => ({ selects: e.querySelectorAll('select').length, rolls: e.dataset.rolls?.split(',').length, panels: e.querySelectorAll('[data-testid=mg-ranking], [data-testid=mg-scatter]').length }));
    const head = ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    check(`step 4: rc8's panel from the frame's answers — no select of its own (${g.selects}) · the rolls shown (${g.rolls}) · its head "${head}"`, g.selects === 0 && g.rolls === 5 && g.panels >= 2 && /모델의 롤 모두/.test(head), g);
    { const z = await zoomCheck(p, body.getByTestId('mg-scatter-box'), OUT && `${OUT}/U185b_margin`); check(`U-185 산점도: ${z.r0} → ${z.r1} · "${z.note}" · Home → ${z.r2}`, z.ok, z); }
    { // 걸음 9: a point's double click — the detail pane on that bar (its label), the page stays
      // (a point on top where the pointer is — points of the same value lie over each other)
      const hit = await body.evaluate((e) => { for (const c of e.querySelectorAll('[data-testid=mg-point]')) { const r = c.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); if (top === c || c.contains(top)) return { x, y, lab: (c.querySelector('title')?.textContent ?? '').split(' · ')[0], under: null }; } const c = e.querySelector('[data-testid=mg-point]'); const r = c.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { x: 0, y: 0, lab: '', under: top ? top.tagName + '.' + top.getAttribute('class') + '#' + top.getAttribute('data-testid') : null }; });
      const lab = hit.lab;
      if (hit.under) console.log('UNDER', hit.under);
      await p.mouse.dblclick(hit.x, hit.y); await p.waitForTimeout(1500);
      const dp = (await p.locator('[data-testid=detail]').textContent().catch(() => '')) ?? '';
      check(`step 9: a point's double click — the detail pane on ${lab} (${dp.includes(lab)}) · the page stays`, !!lab && dp.includes(lab) && !/\/bar\//.test(p.url()), { lab, dp: dp.slice(0, 120) });
    }
    const n0 = asked.mg.length;
    await win.locator('.core-win-tools [data-cmd="opt.rollmargin.metric"]').click();
    await p.locator('[data-list="opt.rollmargin.metric"] [data-cmd="opt.rollmargin.metric.Bow"]').click(); await p.waitForTimeout(2500);
    check(`step 4: the index from the tool row — asked with it (${asked.mg.slice(n0).join(' · ')})`, asked.mg.slice(n0).includes('Bow') && (await body.getAttribute('data-metric')) === 'Bow', asked.mg);
    const wiCmd = win.locator('.core-win-tools [data-cmd="margin.whatif"]');
    const off = await wiCmd.getAttribute('aria-disabled'), why = (await wiCmd.getAttribute('data-tip-off')) ?? '';
    check(`step 4: 만약 분석 계산 off with its reason — no roll picked (${off} · "${why}")`, off === 'true' && /1 ~ 4/.test(why), { off, why });
    // two rolls picked (the model is the set — the rolls marks): its head · the command on · pressed → asked
    await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click(); await p.waitForTimeout(300); // (the model let go first — a roll inside the model picked is only its current one)
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(2500);
    const head2 = ((await win.locator('.core-win-line').textContent().catch(() => '')) ?? '').trim();
    const on = await wiCmd.getAttribute('aria-disabled');
    await wiCmd.click(); await p.waitForTimeout(6000);
    check(`step 4: two rolls — its head "${head2}" · the command on (${on}) · pressed → asked (${asked.wi.join(' · ')}) · rows ${await body.getByTestId('mg-whatif-row').count()}`,
      /고른 롤 2개/.test(head2) && on !== 'true' && asked.wi.length === 1 && (await body.getByTestId('mg-whatif-row').count()) === 2, { head2, on, wi: asked.wi });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
