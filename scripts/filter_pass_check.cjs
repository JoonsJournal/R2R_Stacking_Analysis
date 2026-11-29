// 7단계 차례 0 걸음 3-5 (S7_차례0_걸음3_걸음0 §6 · §9): what is picked → the filter — '거르기 ▸' on the explorer's rows
// (이 설비들로 · 이 모델로 · 이 기간으로 · 거르개 모두 풀기) and on the roll matrix's dragged region (이 기간으로): a key replaced,
// the others kept, what is picked kept, the menus at most twelve lines, a line that does not fit not listed.
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/filter_pass_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
const Q = '[data-testid=quick-menu]';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const api = await p.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id; return (await (await fetch(`/api/explorer?dataset=${ds}`)).json()); });
    const slice = p.getByTestId('slice-explorer'); await slice.waitFor({ timeout: 30000 });
    const chip = async (k) => (await slice.locator(`[data-slice=${k}]`).innerText()).trim();
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    const picked = () => p.locator('[role=treeitem][aria-selected=true]').count();
    /** Right press on a row · '거르기 ▸' · the line · what the menu had at its top. */
    const viaMenu = async (loc, id) => {
      await loc.scrollIntoViewIfNeeded(); await loc.click({ button: 'right' }); await p.waitForTimeout(400);
      const top = await p.locator(`${Q} [data-cmd]`).evaluateAll((l) => l.filter((e) => !e.closest('.core-submenu')).map((e) => e.getAttribute('data-cmd')));
      const f = p.locator(`${Q} [data-cmd="baro.filter"]`); const hasF = await f.count();
      let sub = [];
      if (hasF) { await f.first().dispatchEvent('click'); await p.waitForTimeout(300); sub = await p.locator(`${Q} .core-submenu [data-cmd]`).evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd'))); }
      const line = p.locator(`${Q} [data-cmd="${id}"]`);
      if (await line.count()) { await line.first().click(); await p.waitForTimeout(600); } else { await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); }
      return { top, sub };
    };
    // ── two equipment picked → 이 설비들로 ──
    await row(2, 0).click(); await p.waitForTimeout(200); await row(2, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    const e2 = [await row(2, 0).innerText(), await row(2, 1).innerText()].map((x) => x.trim().split(/\s+/)[0]);
    const m1 = await viaMenu(row(2, 0), 'baro.filter.eq');
    check(`two equipment → 거르기 ▸ (${m1.sub.join(' · ')}) 이 설비들로 → '${await chip('eq')}' · still picked ${await picked()} · menu ${m1.top.length} lines (≤ 12)`,
      /설비 2/.test(await chip('eq')) && (await picked()) === 2 && m1.top.length <= 12 && m1.sub.includes('baro.filter.eq') && !m1.sub.includes('baro.filter.period') && !m1.sub.includes('baro.filter.model'), { m1, e2 });
    // ── a model row → 이 모델로 (its equipment too) ──
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    const mr = row(3, 0); const mName = (await mr.innerText()).trim().split(/\s+/)[0];
    const m2 = await viaMenu(mr, 'baro.filter.model');
    check(`a model row (${mName}) → 이 모델로 → '${await chip('model')}' · '${await chip('eq')}' (its equipment) · 거르개 모두 풀기 listed (${m2.sub.includes('baro.filter.clear')}) · ${m2.top.length} lines`,
      /모델 1/.test(await chip('model')) && /설비 1/.test(await chip('eq')) && m2.sub.includes('baro.filter.clear') && m2.top.length <= 12, m2);
    // ── two rolls → 이 기간으로 (their starts' first ~ last day) ──
    await mr.locator('.core-fold').click(); await p.waitForTimeout(600);
    const r0 = row(4, 0), r1 = row(4, 2);
    await p.getByTestId('explorer-foot').locator('[data-cmd="explorer.unpick"]').click().catch(() => {}); await p.waitForTimeout(250); // (the equipment let go — a click inside a picked one only moves the current one)
    await r0.click(); await p.waitForTimeout(200); await r1.click({ modifiers: ['Meta'] }); await p.waitForTimeout(300);
    const eq0 = e2[0], rollsOf = api.equipments.find((e) => e.equip === eq0).products.find((x) => x.product === mName).rolls;
    const names = [await r0.innerText(), await r1.innerText()].map((x) => x.trim().split(/\s+/)[0]);
    const own = rollsOf.filter((x) => names.some((n) => x.roll.includes(n))).map((x) => (x.start ?? '').slice(0, 10)).sort();
    const m3 = await viaMenu(r0, 'baro.filter.period');
    const per = await slice.locator('[data-slice=period]').getAttribute('data-period');
    check(`two rolls (${names.join(' ')}) → 이 기간으로 → period ${per} (own ${own[0]}|${own[own.length - 1]}) · model · equipment kept ('${await chip('model')}') · ${m3.top.length} lines`,
      per === `${own[0]}|${own[own.length - 1]}` && /모델 1/.test(await chip('model')) && m3.top.length <= 12, { m3, per, own });
    // ── 거르개 모두 풀기 ──
    await viaMenu(r0, 'baro.filter.clear');
    check(`거르개 모두 풀기 → '${await chip('eq')}' · '${await chip('model')}' · '${await chip('period')}' · still picked ${await picked()}`,
      /설비 전부/.test(await chip('eq')) && /모델 전부/.test(await chip('model')) && /기간 전부/.test(await chip('period')) && (await picked()) === 2, {});
    // ── the roll matrix: a dragged region → 이 기간으로 ──
    await mr.click(); await p.waitForTimeout(300);
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.locator('.core-ribbon [data-cmd="open.rollmatrix"]').first().click();
    const mx = p.getByTestId('matrix-body').first(); await mx.getByTestId('mx-main').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    const g = await mx.getByTestId('mx-main').first().boundingBox();
    await p.mouse.move(g.x + 10, g.y + 10); await p.mouse.down(); await p.mouse.move(g.x + 120, g.y + 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(400);
    await p.mouse.click(g.x + 40, g.y + 30, { button: 'right' }); await p.waitForTimeout(400);
    const top4 = await p.locator(`${Q} [data-cmd]`).evaluateAll((l) => l.filter((e) => !e.closest('.core-submenu')).map((e) => e.getAttribute('data-cmd')));
    const pl = await menuLine(p, 'baro.filter.period'); const hasP = await pl.count();
    if (hasP) { await pl.click(); await p.waitForTimeout(700); } else { await p.keyboard.press('Escape'); }
    const per4 = await slice.locator('[data-slice=period]').getAttribute('data-period');
    check(`the matrix's region → 거르기 ▸ 이 기간으로 (${hasP}) → period ${per4} · the region's menu ${top4.length} lines (≤ 12)`, hasP === 1 && /^\d{4}-\d\d-\d\d\|\d{4}-\d\d-\d\d$/.test(per4 ?? '') && top4.length <= 12, { top4, per4 });
    // ── 걸음 3-5 나: one period — the matrix's 기간 shows the filter's · the matrix's 끝 typed → the slice's chip ──
    const brushFrom = await mx.getByTestId('brush-range').first().getAttribute('data-from').catch(() => null);
    const toIn = mx.locator('input[type=datetime-local]').nth(1);
    await toIn.fill('2026-11-12T12:00'); await toIn.press('Tab'); await p.waitForTimeout(800);
    const per5 = await slice.locator('[data-slice=period]').getAttribute('data-period');
    check(`one period: the matrix shows the filter's start (${brushFrom} — ${per4?.split('|')[0]}) · the matrix's 끝 typed → the slice's period ${per5}`,
      !!brushFrom && brushFrom.startsWith(per4.split('|')[0]) && /\|2026-11-12T12:00/.test(per5 ?? ''), { brushFrom, per4, per5 });
    await slice.locator('[data-cmd="slice.clearAll"]').click().catch(() => {}); await p.waitForTimeout(400); // (the filter is kept in the workspace — let it go for the checks after)
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 500)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
