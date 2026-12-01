// 검토 S7-57 §2 (rc8 부품 대조의 빠짐 — Bar 맨 앞): 3D 보기 — ① rc8 LayerControl 의 층 고르기: ▶ → a layer chosen (the group's ·
// the number said) · the slider moved → another · ◀ → one down · × → let go · ② rc8 의 3D 층 툴팁: the pointer over the bar →
// the frame's tooltip says one line '층 n (홀수층 / 짝수층) · the colour's value' (NOTE_1201b — the values: 선택 항목) · no page error.
// Usage: NODE_PATH=frontend/node_modules node scripts/bar3d_layer_check.cjs <base> [img dir]
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [], errors = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(400); await rollToBars(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.locator('.core-ribbon [data-cmd="open.bar3d"]').click();
    await p.waitForFunction(() => { const c = document.querySelector('[data-testid=bar3d-body] canvas'); return !!c && c.width > 10; }, null, { timeout: 60000 }); await p.waitForTimeout(1500);
    const body = p.getByTestId('bar3d-body').first(), ctl = body.getByTestId('layer-ctl');
    const k = async () => body.getAttribute('data-k'), num = async () => (await ctl.getByTestId('layer-num').textContent()) ?? '';
    const k0 = await k();
    await ctl.getByTestId('layer-next').click(); await p.waitForTimeout(500); const k1 = await k(), n1 = await num();
    const sl = ctl.getByTestId('layer-slider'); const sb = await sl.boundingBox();
    await p.mouse.click(sb.x + sb.width * 0.7, sb.y + sb.height / 2); await p.waitForTimeout(500); const k2 = await k();
    await ctl.getByTestId('layer-prev').click(); await p.waitForTimeout(500); const k3 = await k();
    await ctl.getByTestId('layer-clear').click(); await p.waitForTimeout(500); const k4 = await k();
    check(`① 층 고르기: ${k0 ?? '–'} → ▶ ${k1} ("${n1}") → slider ${k2} → ◀ ${k3} → × ${k4 ?? '–'}`, k0 == null && k1 != null && /층$/.test(n1) && Number(k2) > Number(k1) && Number(k3) < Number(k2) && k4 == null, { k0, k1, n1, k2, k3, k4 });
    const bb = await body.boundingBox(); let said = '';
    for (const f of [0.5, 0.45, 0.55, 0.4, 0.6]) { await p.mouse.move(bb.x + bb.width * 0.5, bb.y + bb.height * f, { steps: 3 }); await p.waitForTimeout(500);
      said = ((await p.locator('.core-tip').first().textContent().catch(() => '')) ?? ''); if (/층 \d+/.test(said)) break; }
    if (OUT) await shot(p, { path: `${OUT}/S7_57_3d_layer_d1920.png` });
    check(`② 3D 층 툴팁(한 줄 — 값은 '선택 항목'): "${said.slice(0, 80)}"`, /^층 \d+ \((홀수층|짝수층)\)( · .+ -?\d)?/.test(said) && !said.includes('회전 변위'), { said });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n')[0]}`); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — got ${JSON.stringify(r.got).slice(0, 300)}`}`);
  console.log(`page errors: ${errors.length}${errors.length ? ` — ${JSON.stringify(errors.slice(0, 3))}` : ''}`);
  process.exit(res.length === 2 && res.every((r) => r.ok) && errors.length === 0 ? 0 : 1);
})();
