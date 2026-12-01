// 7단계 차례 3 걸음 2 (S7_차례3_걸음0_타임라인 §3 · 검토 S7-33 §2): 설비 타임라인 in a 2판 window (a work build):
//   ① nothing picked → the data set whole, by name — the first drawing (the ribbon click → the rows drawn) ≤ 1 s at 1920
//   ② the colour (S7-34 §2 · S7-35a — rc8's way): zoomed out one roll = one colour (its C-or-worse share on the grade colours):
//      a 0 % roll = the legend's A · A : the paper ≥ 3 : 1; zoomed in each bar its grade stripe — A = the legend's A
//   ③ the window is its frame: no shell of the old screen · no '타임라인 | 설비 비교' switch · no rc8 side panel · no notice pill
//   ④ the explorer's pick narrows it: two equipment picked → '설비 2대'
//   ⑤ picks are the window's own (S7-33 §2): a click outlines one roll, Ctrl adds — the equipment stay (the app's pick not moved) ·
//      a right click = the roll's quick menu (거르기 · 롤 분석) · the window's height: the body does not scroll, the rolls' box does
//   ⑦ on Windows the wheel hint says Ctrl · no page error.
//   ⑧ 걸음 3 (S7-37 §2): 현상 표지 끔 at first (no dots) → a phenomenon picked: each drawn row's dots = its rolls that came out
//      (the server's rollmarks) · the row's end 'k / n' (or '계산 a / b')
//   ⑨ (with a DB copy's address — a scratch data set): an equipment record added → a line in that row with its words; removed after
// Usage: … <base url> [img dir] [scratch base url]
// Usage: NODE_PATH=frontend/node_modules node scripts/timeline_check.cjs <base url> [img dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const BASE = process.argv[2], OUT = process.argv[3], SCRATCH = process.argv[4] || null;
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
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    const body = '[data-testid=eqtimeline-body]';
    const t0 = Date.now();
    await p.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
    await p.waitForSelector(`${body} [data-testid=tl-roll-fill]`, { timeout: 30000 });
    const first = (Date.now() - t0) / 1000;
    const count = async () => (await p.locator(`${body} [data-testid=tl-count]`).innerText().catch(() => '')).trim();
    const sort = await p.locator(`${body} select:not([data-testid=tl-mark-pick])`).first().inputValue().catch(() => '');
    check(`① nothing picked: the data set whole ("${await count()}") · by name (${sort}) · drawn in ${first.toFixed(2)} s (≤ 1 s)`, /설비 \d+대/.test(await count()) && sort === 'name' && first <= 1, first);
    const measure = (mode) => p.evaluate(([sel, mode]) => {
      const rgb = (x) => (x.startsWith('#') ? [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)) : x.match(/[\d.]+/g).slice(0, 3).map(Number));
      const lum = (v) => { const f = (u) => { u /= 255; return u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]); };
      const sw = document.querySelector(`${sel} [data-testid=grade-legend] .sw`);
      let A, n;
      if (mode === 'dist') { const r = document.querySelector(`${sel} [data-testid=tl-dist] rect[data-g="A"]`); A = r && rgb(r.getAttribute('fill')); n = document.querySelectorAll(`${sel} [data-testid=tl-dist] rect`).length; }
      else { const fills = [...document.querySelectorAll(`${sel} [data-testid=tl-roll-fill]`)].map((r) => rgb(r.getAttribute('fill')).join(','));
        const k = {}; for (const f of fills) k[f] = (k[f] ?? 0) + 1; const top = Object.entries(k).sort((a, b) => b[1] - a[1])[0]; A = top && top[0].split(',').map(Number); n = fills.length; }
      if (!A) return { n, band: '(none)', legend: '', ratio: 0 };
      let el = document.querySelector(`${sel} [data-testid=tl-roll-fill]`), bg = 'rgba(0, 0, 0, 0)'; while (el && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { el = el.parentElement; bg = el ? getComputedStyle(el).backgroundColor : bg; }
      const L = rgb(getComputedStyle(sw).backgroundColor), B = rgb(bg);
      const [x, y] = [lum(A), lum(B)].sort((m, q) => q - m);
      return { n, band: A.join(','), legend: L.join(','), ratio: (x + 0.05) / (y + 0.05), dist: document.querySelectorAll(`${sel} [data-testid=tl-dist]`).length };
    }, [body, mode]);
    const q = await measure('quality');
    check(`② zoomed out: ${q.n} rolls one colour each (tl-dist ${q.dist}) · the most rolls' colour ${q.band} = legend A ${q.legend} · : the paper ${q.ratio.toFixed(2)} (≥ 3)`, q.n > 0 && q.dist === 0 && q.band === q.legend && q.ratio >= 3, q);
    if (OUT) await shot(p, { path: `${OUT}/S7_3_2_timeline_quality_d1920.png` });
    // (S7-35a: rc8's way — zoomed in, each bar its grade stripe; the stripes' A = the legend's A · the hint says it)
    const say = await p.locator(`${body} [data-testid=tl-zoom-say]`).innerText().catch(() => '');
    for (let k = 0; k < 8 && !(await p.locator(`${body} [data-testid=tl-stripes] rect[data-grade="A"]`).count()); k++) { await p.locator(`${body} button[aria-label="확대"]`).click(); await p.waitForTimeout(300); }
    const st = await p.evaluate((sel) => { const r = document.querySelector(`${sel} [data-testid=tl-stripes] rect[data-grade="A"]`), sw = document.querySelector(`${sel} [data-testid=grade-legend] .sw`);
      const rgb = (x) => (x.startsWith('#') ? [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)) : x.match(/[\d.]+/g).slice(0, 3).map(Number));
      return r ? { stripe: rgb(r.getAttribute('fill')).join(','), legend: rgb(getComputedStyle(sw).backgroundColor).join(','), n: document.querySelectorAll(`${sel} [data-testid=tl-stripes]`).length } : null; }, body);
    const wide = await p.evaluate((sel) => { const bd = document.querySelector(sel); return bd.scrollWidth - bd.clientWidth; }, body);
    check(`② zoomed in (rc8's way): ${st?.n ?? 0} rolls in bar stripes · stripe A ${st?.stripe} = legend A ${st?.legend} · the hint "${say}" · the window not widened (${wide} px)`, !!st && st.stripe === st.legend && /확대하면 bar 마다의 등급/.test(say) && wide <= 1, { st, wide });
    if (OUT) await shot(p, { path: `${OUT}/S7_3_2_timeline_zoomed_d1920.png` });
    await p.locator(`${body} button:has-text("맞춤")`).click(); await p.waitForTimeout(300);
    const frame = await p.evaluate((sel) => ({ shell: document.querySelectorAll(`${sel} .shell, ${sel} header`).length, view: !!document.querySelector(`${sel} [data-testid=tl-view]`),
      side: !!document.querySelector(`${sel} .tl-side`), notice: !!document.querySelector(`${sel} [data-testid=grade-notice]`) }), body);
    const rowsN = await p.evaluate((sel) => ({ tools: document.querySelector('.core-win')?.querySelectorAll('.core-win-tools').length ?? 0, heat: /히트맵/.test(document.querySelector(sel)?.textContent ?? '') }), body);
    check(`③ the window is its frame — shell ${frame.shell} · switch ${frame.view} · side panel ${frame.side} · notice ${frame.notice} · one tool row (the frame's ${rowsN.tools}) · 히트맵 ${rowsN.heat}`,
      frame.shell === 0 && !frame.view && !frame.side && !frame.notice && rowsN.tools === 1 && !rowsN.heat, { frame, rowsN }); // (S7-57e: the frame's tool row — 색 · 처음 상태로)
    { // (검토 S7-57e §2-1): rc8's 색 지수 and [처음 상태로] — the window's tool row
      const tools = p.locator('.core-win').first().locator('.core-win-tools');
      const word = async () => ((await tools.locator('[data-cmd="opt.eqtimeline.metric"]').first().textContent()) ?? '').trim();
      const w0 = await word();
      await tools.locator('[data-cmd="opt.eqtimeline.metric"]').first().click(); await p.waitForTimeout(300);
      await p.locator('[data-list="opt.eqtimeline.metric"] [data-cmd="opt.eqtimeline.metric.score"]').first().click(); await p.waitForTimeout(1500);
      const w1 = await word();
      await tools.locator('[data-cmd="eqtimeline.full"]').first().click(); await p.waitForTimeout(1500);
      const w2 = await word();
      check(`S7-57e: 색 "${w0}" → 평균 품질 점수 "${w1}" → [처음 상태로] "${w2}"`, w0 !== w1 && /점수/.test(w1) && w2 === w0, { w0, w1, w2 });
    }
    { const rolls = p.locator(`${body} [data-testid=tl-roll]`), before = await count();
      const picked = () => p.evaluate((sel) => [...document.querySelectorAll(`${sel} [data-testid=tl-roll]`)].filter((r) => Number(r.getAttribute('stroke-width')) === 3).length, body);
      await rolls.nth(0).click(); await p.waitForTimeout(400); const one = await picked(), after1 = await count();
      await rolls.nth(3).click({ modifiers: [MOD] }); await p.waitForTimeout(400); const two = await picked();
      await rolls.nth(3).click({ button: 'right' }); await p.waitForTimeout(400);
      const menu = await p.locator('[data-testid=quick-menu]').innerText().catch(() => ''); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      const fit = await p.evaluate((sel) => { const bd = document.querySelector(sel), sc = bd.querySelector('.tl-scroll'); return { body: bd.scrollHeight - bd.clientHeight, box: sc.scrollHeight - sc.clientHeight }; }, body);
      check(`⑤ picks in the window: click → ${one} outlined · Ctrl → ${two} · equipment "${before}" → "${after1}" · menu 거르기 ${/거르기/.test(menu)} · 롤 분석 ${/롤 분석/.test(menu)} · body overflow ${fit.body} px · the rolls' box scrolls ${fit.box} px`,
        one === 1 && two === 2 && before === after1 && /거르기/.test(menu) && /롤 분석/.test(menu) && fit.body <= 1 && fit.box > 0, { one, two, before, after1, menu: menu.slice(0, 120), fit }); }
    // ⑧ the phenomenon marks
    { const dots0 = await p.locator(`${body} [data-testid=tl-mark]`).count();
      await p.locator(`${body} [data-testid=tl-mark-pick]`).selectOption('settle');
      await p.waitForSelector(`${body} [data-testid=tl-rowmark]`, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(500);
      const got = await p.evaluate(async (sel) => { const ds = document.querySelector(sel).dataset.ds;
        const m = await (await fetch(`/api/eqview/rollmarks?ph=settle&dataset=${ds}`)).json();
        return [...document.querySelectorAll(`${sel} [data-testid=tl-row]`)].map((r) => { const e = m.eqs[r.dataset.equip] ?? { hit: 0, seen: 0, read: 0, n: 0 };
          const want = e.read < e.n ? `계산 ${e.read} / ${e.n}` : `${e.hit} / ${e.seen}`;
          return { eq: r.dataset.equip, dots: r.querySelectorAll('[data-testid=tl-mark]').length, hit: e.hit, text: r.querySelector('[data-testid=tl-rowmark]')?.textContent ?? '', want }; }); }, body);
      const bad = got.filter((g) => g.dots !== g.hit || g.text !== g.want);
      check(`⑧ 현상 표지: 끔 at first (${dots0} dots) → 초반 자리 잡기: ${got.length} rows drawn · dots ${got.reduce((a, g) => a + g.dots, 0)} = came out ${got.reduce((a, g) => a + g.hit, 0)} · row words like "${got.find((g) => g.hit)?.text ?? got[0]?.text}" · off ${bad.length}`,
        dots0 === 0 && got.length > 0 && bad.length === 0, bad.slice(0, 3));
      if (OUT) await shot(p, { path: `${OUT}/S7_3_3_timeline_marks_d1920.png` });
      await p.locator(`${body} [data-testid=tl-mark-pick]`).selectOption('nomark'); await p.waitForTimeout(300); }
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    await tr(0).click(); await tr(1).click({ modifiers: [MOD] });
    await p.waitForFunction((sel) => /설비 2대/.test(document.querySelector(`${sel} [data-testid=tl-count]`)?.textContent ?? ''), body, { timeout: 15000 }).catch(() => {});
    await p.waitForFunction(() => /설비 2 \/ \d+/.test(document.querySelector('.core-win')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => {});
    const headLine = (await p.locator('.core-win').first().innerText().catch(() => '')).split('\n').slice(0, 4).join(' · ');
    check(`④ two equipment picked in the explorer → "${await count()}" · the window's head "${(headLine.match(/설비 \d+ \/ \d+/) ?? [''])[0]}" (S7-36 §3)`, /설비 2대/.test(await count()) && /설비 2 \/ \d+/.test(headLine), headLine);
    // ⑨ an equipment record on a scratch copy
    if (SCRATCH) { const w = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
      w.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await w.goto(`${SCRATCH}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await w.waitForTimeout(1200);
      if (await w.locator('[data-testid=start]').count()) { await w.click('[data-testid=start] [data-cmd="dialog.close"]'); await w.waitForTimeout(200); }
      const made = await w.evaluate(async () => { const ds = (await (await fetch('/api/datasets')).json()).find((d) => d.default).id;
        const tl = await (await fetch(`/api/timeline?dataset=${ds}`)).json(); const e = tl.equipments.map((x) => x.equip_id).sort()[0], r0 = tl.equipments.find((x) => x.equip_id === e).rolls[0];
        const at = r0.start.slice(0, 16);
        const rec = await (await fetch(`/api/equipments/${e}/equip-records?dataset=${ds}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at, kind: 'maintenance', memo: 'timeline_check 시험 기록' }) })).json();
        return { ds, e, id: rec.id }; });
      await w.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await w.waitForTimeout(200);
      await w.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
      await w.waitForSelector(`${body} [data-testid=tl-record]`, { timeout: 20000 }).catch(() => {});
      const line = await w.evaluate(([sel, e]) => { const g = document.querySelector(`${sel} [data-testid=tl-row][data-equip="${e}"] [data-testid=tl-record]`); return g ? { kind: g.dataset.kind, title: g.querySelector('title')?.textContent ?? '' } : null; }, [body, made.e]);
      if (OUT) await shot(w, { path: `${OUT}/S7_3_3_timeline_record_d1920.png` });
      await w.evaluate(async (m) => { await fetch(`/api/equipments/${m.e}/equip-records/${m.id}?dataset=${m.ds}`, { method: 'DELETE' }); }, made);
      check(`⑨ an equipment record (scratch copy · ${made.e}) → its row's line: ${JSON.stringify(line)} · removed after`, !!line && line.kind === 'maintenance' && /유지보수 — timeline_check 시험 기록/.test(line.title), line);
      await w.context().close(); }
    // ⑦ on Windows the wheel hint says Ctrl (S7-35 §3 — the key name helper)
    { const w = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
      await w.addInitScript(() => { Object.defineProperty(navigator, 'platform', { get: () => 'Win32' }); Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: 'Windows', brands: [], mobile: false }) }); Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0' }); });
      w.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
      await w.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await w.waitForTimeout(1200);
      if (await w.locator('[data-testid=start]').count()) { await w.click('[data-testid=start] [data-cmd="dialog.close"]'); await w.waitForTimeout(200); }
      await w.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await w.waitForTimeout(200);
      await w.locator('.core-ribbon [data-cmd="open.eqtimeline"]').first().click();
      await w.waitForSelector(`${body} [data-testid=tl-hint]`, { timeout: 30000 });
      const hint = (await w.locator(`${body} [data-testid=tl-hint]`).textContent()) ?? '';
      check(`⑦ on Windows the hint says Ctrl ("${hint}")`, /Ctrl\+휠/.test(hint) && !hint.includes('⌘'), hint);
      await w.context().close(); }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === (SCRATCH ? 10 : 9) && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
