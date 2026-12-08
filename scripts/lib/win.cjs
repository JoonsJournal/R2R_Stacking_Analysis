// rc5 #1 창과 탭 (S9a §6-3): the checks find windows by their id — a hidden tab has no `.core-win` (its body is down), so
// '열린 창의 수' is the tab row + the drawn ones + the minimized row, never `.core-win` alone. The frame's marks:
// tab `[data-area="tabs"] [data-tab-win][data-kind][aria-selected]` · window `section.core-win[data-win][data-kind][data-at][data-arr]`
// · minimized `[data-area="mins"] [data-min-win]` · main `main.core-main[data-area="main"]`.

/** Every window of the frame: [{ id, kind, at }] — tabs (shown or not), drawn ones (arranged · floating), minimized. */
async function wins(p) {
  return p.evaluate(() => {
    const out = new Map();
    for (const e of document.querySelectorAll('[data-area="tabs"] [data-tab-win]')) out.set(e.getAttribute('data-tab-win'), { id: e.getAttribute('data-tab-win'), kind: e.getAttribute('data-kind'), at: 'tab' });
    for (const e of document.querySelectorAll('section.core-win[data-win]')) { const id = e.getAttribute('data-win'); if (!out.has(id)) out.set(id, { id, kind: e.getAttribute('data-kind'), at: e.getAttribute('data-at') || 'tab' }); }
    for (const e of document.querySelectorAll('[data-area="mins"] [data-min-win]')) out.set(e.getAttribute('data-min-win'), { id: e.getAttribute('data-min-win'), kind: e.getAttribute('data-kind'), at: 'min' });
    return [...out.values()];
  });
}
/** The drawn windows (bodies up): [{ id, kind, at, arr }]. */
async function drawn(p) {
  return p.evaluate(() => [...document.querySelectorAll('section.core-win[data-win]')].map((e) => ({ id: e.getAttribute('data-win'), kind: e.getAttribute('data-kind'), at: e.getAttribute('data-at'), arr: e.hasAttribute('data-arr') })));
}
/** Run `run`, then the new window's id (null: none — e.g. the same analysis came forward). */
async function opened(p, run, ms = 15000) {
  const before = new Set((await wins(p)).map((x) => x.id));
  await run();
  for (let t = 0; t < ms; t += 100) {
    const now = (await wins(p)).find((x) => !before.has(x.id));
    if (now) return now.id;
    await p.waitForTimeout(100);
  }
  return null;
}
/** Show a window (press its tab · its name in the minimized row) — then its locator. */
async function show(p, id) {
  if (await p.locator(`section.core-win[data-win="${id}"]`).count()) return p.locator(`section.core-win[data-win="${id}"]`);
  const tab = p.locator(`[data-area="tabs"] [data-tab-win="${id}"]`);
  if (await tab.count()) await tab.click();
  else { const m = p.locator(`[data-area="mins"] [data-min-win="${id}"]`); if (await m.count()) await m.click(); }
  await p.waitForSelector(`section.core-win[data-win="${id}"]`, { timeout: 10000 });
  return p.locator(`section.core-win[data-win="${id}"]`);
}
const win = (p, id) => show(p, id);
/** The first window of a kind (shown first). */
async function winOf(p, kind) {
  const x = (await wins(p)).find((w) => w.kind === kind);
  return x ? show(p, x.id) : null;
}
/** 홈 › 창 배열: 'side' · 'tile' · 'stack' · 'none' (모두 탭으로). */
async function arrange(p, how) {
  await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.waitForTimeout(150);
  await p.locator(`.core-ribbon [data-cmd="arrange.${how}"]`).first().click(); await p.waitForTimeout(400);
  if (await p.locator('[data-testid=say-line]').count()) await p.locator('[data-testid=say-line]').first().hover({ timeout: 500 }).catch(() => {}); // (nothing — the line goes by itself)
}
/** Every window closed (by their tabs and drawn heads). */
async function closeAll(p) {
  for (let i = 0; i < 60; i++) {
    const x = p.locator('[data-area="tabs"] [data-tab-win] [data-cmd="win.close"], section.core-win [data-cmd="win.close"]').first();
    if (!(await x.count())) return;
    await x.click(); await p.waitForTimeout(120);
  }
}
module.exports = { wins, drawn, opened, show, win, winOf, arrange, closeAll };

/** n windows of one kind (rc5 #1 — U-172 ②: the ribbon brings an open one forward): the ribbon once (its tab `tab`), then
 *  새 창으로 복제 from the newest one's head (an arranged frame: each copy takes a cell). Returns their ids. */
async function openN(p, kind, n, tab = null) {
  if (tab) { await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(100); }
  const first = await opened(p, async () => { await p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first().click(); }, 5000);
  const ids = first ? [first] : [];
  for (let k = 1; k < n && ids.length; k++) {
    const last = ids[ids.length - 1];
    const id = await opened(p, async () => {
      const head = p.locator(`section.core-win[data-win="${last}"] .core-win-name`);
      if (await head.count()) await head.click({ button: 'right' }); else await p.locator(`[data-area=tabs] [data-tab-win="${last}"]`).click({ button: 'right' });
      await p.waitForTimeout(150);
      await p.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click();
    }, 5000);
    if (id) ids.push(id);
  }
  return ids;
}
module.exports.openN = openN;

/** Open kinds in order on the ribbon tab shown; a kind already opened in this run comes as a copy of it (새 창으로 복제 —
 *  rc5 #1: the ribbon would bring it forward). Returns the ids. */
async function openSeq(p, kinds) {
  const byKind = new Map(), ids = [];
  for (const k of kinds) {
    const from = byKind.get(k);
    const id = await opened(p, async () => {
      if (!from) { await p.locator(`.core-ribbon [data-cmd="open.${k}"]`).first().click(); return; }
      const head = p.locator(`section.core-win[data-win="${from}"] .core-win-name`);
      if (await head.count()) await head.click({ button: 'right' }); else await p.locator(`[data-area=tabs] [data-tab-win="${from}"]`).click({ button: 'right' });
      await p.waitForTimeout(150); await p.locator('[data-testid=quick-menu] [data-cmd="win.clone"]').first().click();
    }, 5000);
    if (id) { ids.push(id); if (!from) byKind.set(k, id); }
    await p.waitForTimeout(400);
  }
  return ids;
}
module.exports.openSeq = openSeq;

/** 상자 걸음 3: the equipment ranking opens as boxes — older checks read its value rows (cmp-row), so pick [값] first.
 *  Waits for either kind of row; a no-op when the rows are already values. */
async function eqrankValues(p, timeout = 60000) {
  const body = '[data-testid=eqrank-body]';
  await p.waitForSelector(`${body} [data-testid=box-row], ${body} [data-testid=cmp-row]`, { timeout });
  if (await p.locator(`${body} [data-testid=cmp-row]`).count()) return;
  await p.locator(`.core-win:has(${body}) .core-win-tools [data-cmd="opt.eqrank.shape"]`).first().click();
  await p.locator('[data-list="opt.eqrank.shape"] [data-cmd="opt.eqrank.shape.onevalue"]').first().click();
  await p.waitForSelector(`${body} [data-testid=cmp-row]`, { timeout });
}
module.exports.eqrankValues = eqrankValues;
