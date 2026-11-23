// Stage 4 차례 4 걸음 8 (ARCH_05 6.1 · 6.4 — hit · tip · U-43): what is under the pointer in the FP 연속 차트 window —
// the frame's tooltip says it (the bar · its layer · the row · the value), a double click shows that bar in the detail
// pane (not the old frame's Bar screen — U-43: a double click = the detail pane, Enter / [Bar 보기에서 열기] = open).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/fprun_hit_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(200);
    await p.click('.core-rbtn[data-cmd="open.fprun"]');
    const body = p.locator('[data-testid=fprun-body]').first();
    await body.locator('[data-testid=fprun-chart]').first().waitFor({ timeout: 30000 });
    await p.waitForTimeout(1500);
    const plot = await body.locator('[data-testid=fprun-chart] canvas').first().boundingBox();
    // the tooltip: what is under the pointer
    await p.mouse.move(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5);
    await p.mouse.move(plot.x + plot.width * 0.41, plot.y + plot.height * 0.5);
    await p.waitForTimeout(900);
    const tipText = await p.locator('.core-tip').textContent().catch(() => null);
    check(`the frame's tooltip says what is under the pointer: "${tipText}"`, tipText && /Bar\s?\d+ · \d+층 \((홀|짝)\)/.test(tipText) && /µm/.test(tipText), tipText);
    await p.mouse.move(plot.x + plot.width * 0.6, plot.y + plot.height * 0.5); await p.waitForTimeout(200);
    const tip2 = await p.locator('.core-tip').textContent().catch(() => null);
    check('it follows the pointer at once (another bar or layer)', tip2 && tip2 !== tipText, { tipText, tip2 });
    await p.mouse.move(960, 10); await p.waitForTimeout(300);
    check('it goes when the pointer leaves the drawing', (await p.locator('.core-tip').count()) === 0);
    // a double click: the detail pane looks at that bar (U-43)
    const url0 = p.url();
    await p.mouse.dblclick(plot.x + plot.width * 0.4, plot.y + plot.height * 0.5); await p.waitForTimeout(1500);
    const head = await p.locator('[data-testid=detail-head]').textContent().catch(() => null);
    const pane = await p.locator('[data-testid=detail]').textContent().catch(() => '');
    check(`a double click: the detail pane looks at that one bar ("${head}" · ${(pane.match(/Bar\s?\d+/) ?? [''])[0]}) — the page stays (not the old Bar screen)`,
      head && head.startsWith('선택 bar 1') && /Bar\s?\d+/.test(pane) && p.url() === url0, { head, pane: pane.slice(0, 120), url: p.url() });
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
