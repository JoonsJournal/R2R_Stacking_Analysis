// 7단계 차례 2 걸음 1 (S7_차례2_걸음0_순위_기여): 설비 순위 in a 2판 window (a work build, ?unfinished):
//   ① nothing picked → the data set whole: its rows = rc8's /compare effects (same equipment, order, calls) in ≤ 1 s (cached)
//   ② [깔때기] → the funnel · [B] → the B answer
//   ③ a row picked in the window (the explorer's pick unchanged) · a right click → the equipment's quick menu (설비 요약)
//   ④ two equipment picked in the explorer → 2 rows · the head '설비 2 / N'
//   ⑤ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/eqrank_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    const ds = await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => d.default).id);
    const server = (cut) => p.evaluate(async ([d, c]) => (await (await fetch(`/api/compare?cut=${c}&dataset=${d}`)).json()), [ds, cut]);
    await server('C');
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqrank"]').first().click();
    // (상자 걸음 3: the rows open as boxes — one a equipment, in the ranking's order; then 값 for the forest below)
    await p.waitForSelector('[data-testid=eqrank-body] [data-testid=box-row]', { timeout: 30000 });
    const sec = (Date.now() - t0) / 1000;
    const boxN = await p.locator('[data-testid=eqrank-body] [data-testid=box-row]').count(), effN = (await server('C')).effects.length;
    check(`상자 처음: 줄 ${boxN} = 설비 ${effN}`, boxN === effN && boxN > 0, { boxN, effN });
    { const marks = await p.locator('[data-testid=eqrank-body] [data-testid=box-row][data-mark]').evaluateAll((l) => l.map((g) => g.dataset.mark)), sq = await p.locator('[data-testid=eqrank-body] [data-testid=box-mark]').count();
      check(`상자: 줄마다 상태 표지(검토 S7-150 §4) — 표지 ${sq} = 줄 ${marks.length} = 설비 ${effN} · ${[...new Set(marks)].join(' · ')}`, sq === effN && marks.length === effN, { sq, n: marks.length }); }
    await p.locator('.core-win:has([data-testid=eqrank-body]) .core-win-tools [data-cmd="opt.eqrank.shape"]').first().click();
    await p.locator('[data-list="opt.eqrank.shape"] [data-cmd="opt.eqrank.shape.onevalue"]').first().click();
    await p.waitForSelector('[data-testid=eqrank-body] [data-testid=cmp-row]', { timeout: 30000 });
    const rows = () => p.evaluate(() => [...document.querySelectorAll('[data-testid=eqrank-body] [data-testid=cmp-row]')].map((g) => `${g.dataset.equip}:${g.dataset.cls}`));
    const s1 = await server('C'), d1 = await rows();
    const fw = await p.evaluate(() => { const svg = document.querySelector('[data-testid=eqrank-body] [data-testid=cmp-ranking]'), bd = document.querySelector('[data-testid=eqrank-body]'); return { w: svg?.getBoundingClientRect().width ?? 0, box: bd.clientWidth, ticks: document.querySelectorAll('[data-testid=eqrank-tick]').length, zero: !!document.querySelector('[data-testid=eqrank-zero]'), vals: document.querySelectorAll('[data-testid=eqrank-value]').length }; });
    check(`① the data set whole: ${d1.length} rows = rc8's /compare ${s1.effects.length} (same equipment · order · calls) · ${sec.toFixed(2)} s · the forest ${Math.round(fw.w)} / ${fw.box} px wide · ticks ${fw.ticks} · '0 = 전체와 같음' ${fw.zero} · values at row ends ${fw.vals} (S7-42 §2)`,
      sec <= 1 && JSON.stringify(d1) === JSON.stringify(s1.effects.map((e) => `${e.equip}:${e.cls}`)) && fw.w >= fw.box * 0.9 && fw.ticks >= 3 && fw.zero && fw.vals === d1.length, { n: d1.length, sec, fw });
    if (OUT) await shot(p, { path: `${OUT}/S7_2_1_eqrank_d1920.png` });
    await p.locator('.core-win button:has-text("순위")').first().click(); await p.waitForTimeout(200);
    await p.locator('[role=menuitemradio]:has-text("깔때기"), [role=menuitem]:has-text("깔때기"), [role=option]:has-text("깔때기"), .core-win button:has-text("깔때기")').first().click();
    await p.waitForSelector('[data-testid=eqrank-body] [data-testid=cmp-funnel-svg]', { timeout: 10000 }).catch(() => {});
    const funnel = await p.locator('[data-testid=eqrank-body] [data-testid=cmp-funnel-pt]').count();
    await p.locator('.core-win button:has-text("C 이하")').first().click(); await p.waitForTimeout(200);
    await p.locator('[role=menuitemradio]:has-text("B 이하"), [role=menuitem]:has-text("B 이하"), [role=option]:has-text("B 이하"), .core-win button:has-text("B 이하")').first().click();
    await p.waitForFunction(() => document.querySelector('[data-testid=eqrank-body]')?.getAttribute('data-cut') === 'B', null, { timeout: 10000 }).catch(() => {});
    await p.waitForSelector('[data-testid=eqrank-body] [data-testid=cmp-funnel-pt]', { timeout: 30000 }).catch(() => {});
    const sB = await server('B'), fB = await p.locator('[data-testid=eqrank-body] [data-testid=cmp-funnel-pt]').count();
    check(`② 깔때기: ${funnel} points · [B]: ${fB} points = rc8's B funnel ${sB.funnel.points.filter((x) => x.ratio != null).length}`, funnel > 0 && fB === sB.funnel.points.filter((x) => x.ratio != null).length, { funnel, fB });
    await p.locator('.core-win-tools button:has-text("깔때기")').first().click(); await p.waitForTimeout(200);
    await p.locator('[role=menuitemradio]:has-text("순위")').first().click();
    await p.waitForSelector('[data-testid=eqrank-body] [data-testid=cmp-row]', { timeout: 30000 });
    const sel0 = await p.locator('[role=treeitem][aria-selected=true]').count();
    const row = p.locator('[data-testid=eqrank-body] [data-testid=cmp-row]').nth(1), eq = await row.getAttribute('data-equip');
    await row.locator('text').first().click(); await p.waitForTimeout(300);
    const picked = await p.locator('[data-testid=eqrank-body]').getAttribute('data-picked'), sel1 = await p.locator('[role=treeitem][aria-selected=true]').count();
    await row.locator('text').first().click({ button: 'right' }); await p.waitForTimeout(400);
    const menu = await p.locator('[data-testid=quick-menu]').innerText().catch(() => ''); await p.keyboard.press('Escape');
    check(`③ ${eq} picked in the window (${picked}) · explorer picks ${sel0} → ${sel1} · its menu: ${(menu.split('\n')[0] ?? '').slice(0, 40)} … 넘기기 ${/넘기기/.test(menu)}`,
      picked === eq && sel0 === sel1 && /넘기기/.test(menu), { picked, menu: menu.slice(0, 150) });
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    await p.waitForFunction(() => document.querySelectorAll('[data-testid=eqrank-body] [data-testid=cmp-row]').length === 2, null, { timeout: 15000 }).catch(() => {});
    await p.waitForFunction(() => /설비 2 \/ \d+/.test(document.querySelector('.core-win')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => {});
    const n2 = await p.locator('[data-testid=eqrank-body] [data-testid=cmp-row]').count(), head = (await p.locator('.core-win').first().innerText()).split('\n').slice(0, 4).join(' · ');
    check(`④ two equipment picked → ${n2} rows · head "${(head.match(/설비 \d+ \/ \d+/) ?? [''])[0]}"`, n2 === 2 && /설비 2 \/ \d+/.test(head), head);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 6 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
