// The 2판 frame's scenes for the measuring script (review S4-10 — SETUP=scripts/v07_scenes.cjs): the shot's query says
// `layout` (one · two · four — that many windows of the first kind, or of `kind`) · `theme` (dark · light) · `pick` (1 = open the
// first equipment › model › roll and choose the roll, so the windows have something) · `panel` (1 = the explorer's
// filter panel open, a grade chosen) · `detail` (1 = the detail pane open) · `menu` (1 = a roll's quick menu open) · `tab` (a ribbon tab's id) · `present` (1 = 발표 보기) · `start` (1 = the start panel) · `find` (the search's text).
module.exports = async (p, q) => {
  const n = { one: 1, two: 2, four: 4 }[q.get('layout') ?? 'one'] ?? 1;
  if (q.get('theme') === 'light') { await p.click('.core-merged-right [data-cmd="theme"]'); await p.waitForTimeout(200); }
  // (5단계: `kind` — that kind's windows, opened from the ribbon tab `ktab` after the roll is picked: a kind that takes bars
  //  one at a time draws the chosen roll's first)
  const kind = q.get('kind');
  if (!kind) for (let i = 0; i < n; i++) { await p.click('.core-rbtn[data-cmd^="open."]'); await p.waitForTimeout(120); }
  if (q.get('pick') === '1') {
    await p.locator('[role=treeitem][aria-level="2"]').nth(0).locator('.core-fold').click(); await p.waitForTimeout(300);
    await p.locator('[role=treeitem][aria-level="3"]').nth(0).locator('.core-fold').click(); await p.waitForTimeout(300);
    await p.locator('[role=treeitem][aria-level="4"]').nth(0).locator('.core-fold').click(); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="4"]').nth(0).click(); await p.waitForTimeout(300);
  }
  if (kind) {
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    // (7단계 차례 0 걸음 2-4 — U-153: a Bar 분석 kind takes bars; the roll picked goes down through 넘기기 first)
    if (q.get('pick') === '1' && /^(bar|fpchart$)/.test(kind)) await require('./lib/pickBars.cjs').rollToBars(p);
    if (q.get('ktab')) await p.click(`.core-ribbon-tabs [data-tab="${q.get('ktab')}"]`);
    for (let i = 0; i < n; i++) { await p.click(`.core-rbtn[data-cmd="open.${kind}"]`); await p.waitForTimeout(400); }
    await p.waitForTimeout(2500); // (the windows' answers)
  }
  if (q.get('panel') === '1') { // the explorer's filter panel open with a grade chosen (chips under it)
    await p.click('.core-explorer [data-cmd="explorer.filter"]'); await p.click('[data-filter="grade:C"]'); await p.waitForTimeout(300);
  }
  if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); } // (a fresh board's start panel)
  if (q.get('start') === '1') { await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="cmd.start"]'); await p.waitForTimeout(300); }
  if (q.get('find')) { await p.keyboard.press('Control+k'); await p.keyboard.type(q.get('find')); await p.waitForTimeout(400); return; } // (the list stays for the photo)
  if (q.get('tab')) { await p.click(`.core-ribbon-tabs [data-tab="${q.get('tab')}"]`); await p.waitForTimeout(200); } // a ribbon tab (slice ③-나)
  if (q.get('present') === '1') { await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.click('[data-cmd="cmd.present"]'); await p.waitForTimeout(300); }
  if (q.get('detail') === '1') { await p.keyboard.press('Meta+.'); await p.waitForTimeout(300); } // the detail pane open (slice ③)
  if (q.get('menu') === '1') { // a roll's quick menu open (it stays for the photo — the pointer goes elsewhere first)
    await p.locator('[role=treeitem][aria-level="4"]').nth(0).click({ button: 'right' }); await p.waitForTimeout(300);
    return;
  }
  const v = p.viewportSize(); await p.mouse.move(v.width / 2, 10); await p.waitForTimeout(200); // (in the title line — no tooltip in the photo)
};
