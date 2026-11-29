// 7단계 차례 0 걸음 2-4: the Bar 분석 windows take bars only (U-142). A check that begins from a roll goes down as a person does —
// the roll picked, then 리본 › 롤 분석 › 넘기기 › Bar 분석으로 (the roll's bars become the pick; the 3D it opens is closed again
// unless kept) — and then opens the window it is about.
/** The roll row already picked → its bars picked. `keep`: leave the 3D window the line opened. Returns the bars' number. */
async function rollToBars(p, o = {}) {
  await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(150);
  const go = p.locator('.core-ribbon [data-cmd="baro.go.bar"]').first();
  for (let i = 0; i < 100 && (await go.getAttribute('aria-disabled')) === 'true'; i++) await p.waitForTimeout(100); // (the roll's bars being read)
  await go.click();
  // (the window the line opened — by its head 'i / n': its body may still wait for the settings — late_settings_check)
  await p.waitForFunction(() => [...document.querySelectorAll('.core-win:not(.core-win-empty) .core-win-head')].some((h) => /\/\s*\d+/.test(h.textContent ?? '') || /3D/.test(h.textContent ?? '')), null, { timeout: 30000 });
  const n = Number((/\/\s*(\d+)/.exec((await p.locator('.core-win:not(.core-win-empty) .core-win-head').first().textContent()) ?? '') ?? [])[1] ?? 1);
  if (!o.keep) { while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); } }
  return n;
}
/** The detail pane opened without touching the pick (보기 › 상세 창) — a double click on the roll's row would make the roll the
 *  pick again, and the Bar windows take bars. */
async function openDetail(p) {
  if (await p.locator('[role=tab][data-tab=option]').count()) return;
  await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150);
  await p.locator('.core-ribbon [data-cmd="cmd.detail"]').first().click(); await p.waitForTimeout(500);
}
module.exports = { rollToBars, openDetail };
