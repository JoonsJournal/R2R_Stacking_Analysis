// 7단계 차례 3 걸음 4 (S7_차례3_걸음4_걸음0_설비요약): 설비 요약 in a 2판 window (a work build, ?unfinished):
//   ① nothing picked → the frame's '탐색기에서 선택하면 그립니다'
//   ② an equipment picked → rc8's 설비 진단 of it in ≤ 1 s · its conclusion and factor rows = the server's /compare/equip answer
//      (the same answer drawn) · the camera-lead line · rc8's own head (설비 진단 — EQ · ✕ · ③) not drawn
//   ③ 설비 만약 분석 asked only when pressed
//   ④ [B] → the B answer (its conclusion = /compare/equip?cut=B)
//   ⑤ two picked → PageDown: the second equipment
//   ⑥ no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/eqsummary_check.cjs <base url> [img dir]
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
    const asked = [];
    p.on('request', (r) => { if (/whatif-equip/.test(r.url())) asked.push(r.url()); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await p.waitForTimeout(200);
    await p.locator('.core-ribbon [data-cmd="open.eqsummary"]').first().click();
    await p.waitForSelector('.core-win', { timeout: 20000 }); await p.waitForTimeout(500);
    const none = await p.locator('.core-win').first().innerText().catch(() => '');
    check(`① nothing picked → the frame's "${(none.match(/탐색기에서[^\n]*/) ?? [''])[0]}"`, /탐색기에서 선택하면 그립니다/.test(none), none.slice(0, 120));
    const tr = (n) => p.locator('[role=treeitem][aria-level="2"]').nth(n);
    const t0 = Date.now();
    await tr(0).click();
    await p.waitForSelector('[data-testid=eqsummary-body] [data-testid=cmp-diag-conclusion]', { timeout: 30000 });
    const sec = (Date.now() - t0) / 1000;
    const eq = await p.locator('[data-testid=eqsummary-body]').getAttribute('data-eq');
    const want = async (cut) => p.evaluate(async ([e, c]) => { const ds = document.querySelector('[data-testid=eqsummary-body]').dataset.ds;
      const d = await (await fetch(`/api/compare/equip/${encodeURIComponent(e)}?cut=${c}&dataset=${ds}`)).json();
      return { text: d.fragments ? d.fragments.map((f) => f.text ?? '').join('') : d.conclusion ?? '', n: (d.profile ?? []).length }; }, [eq, cut]);
    const seen = async () => p.evaluate(() => { const bd = document.querySelector('[data-testid=eqsummary-body]');
      return { text: bd.querySelector('[data-testid=cmp-diag-conclusion]')?.textContent ?? '', n: bd.querySelectorAll('[data-testid=cmp-factor]').length,
        cam: !!bd.querySelector('[data-testid=cmp-camlead]'), head: /설비 진단 —/.test(bd.textContent ?? '') || !!bd.querySelector('[data-testid=cmp-to-roll]') }; });
    await p.waitForSelector('[data-testid=eqsummary-body] [data-testid=cmp-camlead]', { timeout: 15000 }).catch(() => {});
    const s1 = await seen(), w1 = await want('C');
    check(`② ${eq}: drawn in ${sec.toFixed(2)} s (≤ 1 s) · conclusion = the server's (${s1.text === w1.text}) · factors ${s1.n} = ${w1.n} · camera lead ${s1.cam} · rc8's head ${s1.head}`,
      sec <= 1 && s1.text === w1.text && s1.n === w1.n && s1.cam && !s1.head, { s1, w1 });
    if (OUT) await shot(p, { path: `${OUT}/S7_3_4_eqsummary_d1920.png` });
    const before = asked.length;
    await p.locator('[data-testid=eqsummary-body] [data-testid=cmp-whatif-run]').click(); await p.waitForTimeout(800);
    check(`③ 설비 만약 분석: asked ${before} times before the press · ${asked.length - before} after`, before === 0 && asked.length - before >= 1, { before, after: asked.length });
    await p.locator('.core-win button:has-text("C 이하")').first().click().catch(() => {}); await p.waitForTimeout(200);
    await p.locator('[role=menuitemradio]:has-text("B 이하"), [role=menuitem]:has-text("B 이하"), [role=option]:has-text("B 이하"), .core-win button:has-text("B 이하")').first().click().catch(() => {});
    await p.waitForFunction(() => document.querySelector('[data-testid=eqsummary-body]')?.getAttribute('data-cut') === 'B', null, { timeout: 10000 }).catch(() => {});
    await p.waitForSelector('[data-testid=eqsummary-body] [data-testid=cmp-diag-conclusion]', { timeout: 30000 }).catch(() => {});
    const s2 = await seen(), w2 = await want('B'), cut = await p.locator('[data-testid=eqsummary-body]').getAttribute('data-cut');
    check(`④ [B]: cut ${cut} · conclusion = the server's B answer (${s2.text === w2.text})`, cut === 'B' && s2.text === w2.text, { s2, w2 });
    await tr(1).click({ modifiers: [MOD] }); await p.waitForTimeout(600);
    await p.locator('[data-testid=eqsummary-body]').click({ position: { x: 5, y: 5 } }).catch(() => {});
    await p.keyboard.press('PageDown'); await p.waitForTimeout(800);
    const eq2 = await p.locator('[data-testid=eqsummary-body]').getAttribute('data-eq');
    check(`⑤ two picked → PageDown: ${eq} → ${eq2}`, !!eq2 && eq2 !== eq, eq2);
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 5 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
