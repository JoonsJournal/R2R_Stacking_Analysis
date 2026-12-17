// G9 (S8 rc9 걸음 0 · 9단계 남은 몫) — the three switches of baro/sepWin.ts `G9`, all on:
// §1 별도 창의 탭 여럿 (sepTabs): a separate window with one window has no tab row · a second window moved in by the tab's menu
//    '별도 창으로 ▸' → its tab row with 2 tabs, one body drawn, switching works · the menu lists '새 별도 창' and one line per open
//    separate window ('이름' · '이름 외 n') · [되돌리기] · the browser's ✕ of a separate window with 3 tabs (reordered) → the 3 at the
//    end of the main tab row in that order, the shown one shown · a tab's [본창으로] · 9 tabs: the line off with '탭이 많음 — 새 별도 창으로'
//    · `host.<h>.at` written (read from localStorage: anda.<app>.ws<shape>.host.<h>.at).
//    (A tab dragged from one OS window and let go over another cannot be sent reliably from Playwright — headless popups have no
//    real screen rects to hit. The menu path (FrameApp toSep) is the same move; the drop path (sepHit) is left to the eye.)
// §2 창 배치 (layouts): 보기 › 창 배치 ▾ = 지금 배치 저장… · the saved ones · 배치 관리… · five windows (tab 2 · float 2 · min 1) →
//    save → close all → load = the same kinds and places (floats ±2 px) and arrangement · the line '배치 "이름" — 창 5 개 · 새로 연 것 5'
//    · a load with windows open closes none and its [되돌리기] restores · saved at 1920 → loaded at 1366 (a second context with the
//    same storage) = every window inside the body, no head covered · the same name asks '바꿀까요' · the 10th refused · rename · delete
//    · the start panel's '최근 창 배치' ≤ 3.
// §3 작업 공간 파일 (wsFile): 파일 › 작업 공간 저장 → a download `*.anda-ws.json` · its text has no '://', no '\\', no drive form,
//    no app.* / back.* keys · localStorage cleared → 작업 공간 열기 with that file → the same windows · places · options · picks ·
//    with windows open: '지금 열린 창 n 개가 닫힙니다' and [취소] changes nothing · a broken file → '작업 공간 파일이 아님' · a shape
//    too new → '더 새 판에서 만든 파일 — 열 수 없음' — the workspace unchanged both times.
// Pictures (outDir): the separate window's tab row · the layouts menu · the open-file question (1920 · 1366).
// Usage: node scripts/g9_check.cjs <base> [outDir]
//   env: EQ (an equipment filter for the explorer — default: the first) · MODEL (a model under it — default: the first)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const { menuLine } = require('./lib/menuLine.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null;
const EQ = process.env.EQ || '', MODEL = process.env.MODEL || '';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'g9_'));
const KINDS = ['rollsum', 'rollstats', 'rolltrend', 'rollchain', 'rolldatum']; // (light roll windows on 롤 분석 — arrange_check's)

// ---- the page ---------------------------------------------------------------------------------------------------------------
async function fresh(b, w = 1920, h = 1080, more = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: 'dark', acceptDownloads: true, ...more });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  ctx.on('page', (x) => x.on('pageerror', (e) => errors.push(`popup: ${String(e).slice(0, 200)}`)));
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
  await startOff(p);
  return { ctx, p };
}
async function startOff(p) { if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); } }
/** The model picked in the explorer (EQ · MODEL, else the first of each). */
async function pickModel(p) {
  if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(700); }
  const e2 = p.locator('[role=treeitem][aria-level="2"]').first();
  if ((await e2.getAttribute('aria-expanded')) !== 'true') { await e2.locator('.core-fold').click(); await p.waitForTimeout(500); }
  const rows = p.locator('[role=treeitem][aria-level="3"]');
  await (MODEL ? rows.filter({ hasText: MODEL }) : rows).first().click(); await p.waitForTimeout(700);
}
/** Every window closed — the minimized ones shown first. */
async function closeEvery(p) {
  for (let k = 0; k < 6; k++) {
    await W.closeAll(p);
    const left = await W.wins(p);
    if (!left.length) return;
    for (const x of left) { await W.show(p, x.id).catch(() => {}); await W.closeAll(p); }
  }
}
async function openKinds(p, kinds) { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.waitForTimeout(150); return W.openSeq(p, kinds); }
const tabIds = (pg) => pg.locator('[data-area="tabs"] [data-tab-win]').evaluateAll((l) => l.map((e) => e.getAttribute('data-tab-win')));
const shownTab = (pg) => pg.evaluate(() => document.querySelector('[data-area="tabs"] [data-tab-win][aria-selected="true"]')?.getAttribute('data-tab-win') ?? null);
const drawnIds = (pg) => pg.locator('section.core-win[data-win]').evaluateAll((l) => l.map((e) => e.getAttribute('data-win')));
const sayText = async (p) => ((await p.getByTestId('say-line').first().innerText({ timeout: 3000 }).catch(() => '')) || '').replace(/\s+/g, ' ').trim();
/** The workspace as stored (localStorage — anda.<app>.ws<shape>.<key> = { at, by, value | gone }): key → value. */
const store = (pg) => pg.evaluate(() => {
  const o = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i), m = k && k.match(/^anda\.[^.]+\.ws\d+\.(.*)$/);
    if (!m) continue;
    try { const r = JSON.parse(localStorage.getItem(k)); if (r && !r.gone) o[m[1]] = r.value; } catch { /* (not a record) */ }
  }
  return o;
});
/** The window's own menu: its tab (right click), else its head. */
async function winMenu(pg, id) {
  const tab = pg.locator(`[data-area="tabs"] [data-tab-win="${id}"]`);
  if ((await tab.count()) && (await tab.first().isVisible())) await tab.first().click({ button: 'right' });
  else await pg.locator(`section.core-win[data-win="${id}"] .core-win-name`).first().click({ button: 'right' });
  await pg.waitForTimeout(250);
}
/** '별도 창으로 ▸' opened — its sub menu's lines [{ cmd, text, off, html }]. */
async function sepSub(pg, id) {
  await winMenu(pg, id);
  const l = await menuLine(pg, 'win.toSep');
  await l.hover(); await pg.waitForTimeout(300);
  if (!(await pg.locator('[data-sub="win.toSep"]').count())) { await l.click(); await pg.waitForTimeout(300); }
  return pg.locator('[data-sub="win.toSep"] [data-cmd]').evaluateAll((l2) => l2.map((e) => ({ cmd: e.getAttribute('data-cmd'), text: (e.textContent || '').trim(),
    off: e.getAttribute('aria-disabled') === 'true' || e.classList.contains('off'), html: e.outerHTML })));
}
const esc = async (pg) => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(150); };
/** The frame's places: arrangement · tabs · floats (rects in the body, px) · minimized — and each window's kind. */
const places = (pg) => pg.evaluate(() => {
  const main = document.querySelector('main.core-main'), mb = main?.getBoundingClientRect();
  const tabs = [...document.querySelectorAll('[data-area="tabs"] [data-tab-win]')].map((e) => ({ id: e.getAttribute('data-tab-win'), kind: e.getAttribute('data-kind'), at: 'tab' }));
  const secs = [...document.querySelectorAll('section.core-win[data-win]')].map((e) => { const r = e.getBoundingClientRect();
    return { id: e.getAttribute('data-win'), kind: e.getAttribute('data-kind'), at: e.getAttribute('data-at') || 'tab', arr: e.hasAttribute('data-arr'),
      rect: mb ? { x: Math.round(r.left - mb.left), y: Math.round(r.top - mb.top), w: Math.round(r.width), h: Math.round(r.height) } : null }; });
  const mins = [...document.querySelectorAll('[data-area="mins"] [data-min-win]')].map((e) => ({ id: e.getAttribute('data-min-win'), kind: e.getAttribute('data-kind'), at: 'min' }));
  return { arr: main?.getAttribute('data-arr') ?? null, tabs, floats: secs.filter((x) => x.at === 'float'), mins, body: mb ? { w: Math.round(mb.width), h: Math.round(mb.height) } : null };
});
const kindsAt = (s) => [...s.tabs.map((x) => `${x.kind}:tab`), ...s.floats.map((x) => `${x.kind}:float${x.arr ? '+arr' : ''}`), ...s.mins.map((x) => `${x.kind}:min`)].sort();
const rectsOk = (a, b, tol = 2) => a.floats.every((x) => { const y = b.floats.find((z) => z.kind === x.kind); return y && ['x', 'y', 'w', 'h'].every((k) => Math.abs(x.rect[k] - y.rect[k]) <= tol); });

// ---- §2 helpers ---------------------------------------------------------------------------------------------------------------
async function layoutMenu(p) {
  await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(150);
  await p.locator('.core-ribbon [data-cmd="layout.menu"]').first().click(); await p.waitForTimeout(300);
  return p.locator('[data-testid=quick-menu]').last();
}
const savedNames = async (p) => { const m = await layoutMenu(p); const l = await m.locator('[data-cmd^="layout.load."] .core-grow').allTextContents(); /* (the name only — the line's hint '창 n' apart) */ await esc(p); return l.map((x) => x.trim()); };
async function saveAs(p, name) { // → 'saved' · 'replace' (asked) · 'full'
  const m = await layoutMenu(p); await m.locator('[data-cmd="layout.save"]').first().click(); await p.waitForTimeout(250);
  const f = p.getByTestId('layout-save');
  await f.locator('[data-field="layout.name"]').fill(name);
  await f.locator('[data-cmd="layout.saveIt"]').click(); await p.waitForTimeout(300);
  if (await p.getByTestId('layout-replace').count()) return 'replace';
  if (await p.getByTestId('layout-full').count()) return 'full';
  return 'saved';
}
async function loadNamed(p, name) {
  const m = await layoutMenu(p);
  await m.locator('[data-cmd^="layout.load."]').filter({ hasText: name }).first().click(); await p.waitForTimeout(1500);
}
async function dialogOff(p) { const x = p.locator('.core-dialog [data-cmd="dialog.close"]'); if (await x.count()) await x.first().click(); else await esc(p); await p.waitForTimeout(200); }
/** Five windows: tab 2 · float 2 · min 1. */
async function five(p) {
  const ids = await openKinds(p, KINDS);
  await W.arrange(p, 'none').catch(() => {});
  for (const id of ids.slice(2, 4)) { await winMenu(p, id); await (await menuLine(p, 'win.float')).click(); await p.waitForTimeout(400); }
  await winMenu(p, ids[4]); await (await menuLine(p, 'win.min')).click(); await p.waitForTimeout(400);
  // (the floats come cascaded 28 px — the back head 28 px seen, under the 64 px the load keeps (layout.ts HEAD_SEEN): the load
  //  would move the front one down. The front one dragged 80 px down first, so the saved layout hides no head.)
  { const h = p.locator(`section.core-win[data-win="${ids[3]}"] .core-win-name`).first(), bb = await h.boundingBox();
    if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 + 40, { steps: 4 });
      await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 + 80, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(400); } }
  return ids;
}

// ---- §3 helpers ---------------------------------------------------------------------------------------------------------------
/** What a workspace file must bring back: windows (kind · place) · float rects · options per kind · the picks. */
async function wsSnap(p) {
  const s = await places(p), st = await store(p);
  const heads = Object.keys(st).filter((k) => /^win\.[^.]+$/.test(k));
  const opts = heads.map((k) => `${st[k]?.kind ?? '?'}:${JSON.stringify(st[`${k}.opt`] ?? {})}`).sort();
  const picks = Object.keys(st).filter((k) => /^group\.[^.]+\.target$/.test(k)).map((k) => JSON.stringify(st[k])).sort();
  const sel = await p.locator('[role=treeitem][aria-selected="true"]').allTextContents().catch(() => []);
  return { kinds: kindsAt(s), floats: s.floats.map((x) => ({ kind: x.kind, rect: x.rect })).sort((a, b) => (a.kind < b.kind ? -1 : 1)), arr: s.arr, opts, picks, sel: sel.map((x) => x.split('\n')[0].trim()).sort() };
}
// (the explorer's highlighted rows are printed, not compared: a reopened page has its folds closed — the picks are group.*.target)
const sameSnap = (a, b, tol = 2) => JSON.stringify([a.kinds, a.arr, a.opts, a.picks]) === JSON.stringify([b.kinds, b.arr, b.opts, b.picks])
  && a.floats.length === b.floats.length && a.floats.every((x, i) => ['x', 'y', 'w', 'h'].every((k) => Math.abs(x.rect[k] - b.floats[i].rect[k]) <= tol));
async function wsOpenWith(p, files) {
  await p.click('.core-ribbon-tabs [data-tab="tab.file"]'); await p.waitForTimeout(150);
  const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.locator('.core-ribbon [data-cmd="wsfile.open"]').first().click()]);
  await fc.setFiles(files); await p.waitForTimeout(1500);
}

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  let p, ctx;
  try {
    // ================= §1 별도 창의 탭 여럿 =================
    ({ ctx, p } = await fresh(b));
    await closeEvery(p); await W.arrange(p, 'none').catch(() => {}); await pickModel(p);
    const [A, B, C] = await openKinds(p, ['rollsum', 'rollstats', 'rolltrend']);
    // ① A into a new separate window (the menu's '새 별도 창')
    const sub0 = await sepSub(p, A);
    const [pop] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), p.locator('[data-sub="win.toSep"] [data-cmd="win.sep.new"]').first().click()]);
    await pop.waitForLoadState('networkidle'); await pop.waitForTimeout(3000);
    const one = { thin: await pop.locator('.core-frame.thin').count(), tabsRow: await pop.locator('.core-frame.thin-tabs').count(), rowShown: await pop.locator('[data-area="tabs"]').first().isVisible().catch(() => false), drawn: await drawnIds(pop) };
    check(`§1 ① '새 별도 창' (menu: ${sub0.map((x) => x.text).join(' · ')}) → one window: no tab row (thin ${one.thin} · thin-tabs ${one.tabsRow} · row shown ${one.rowShown}) · drawn ${one.drawn.join()}`,
      sub0.some((x) => x.cmd === 'win.sep.new' && x.text === '새 별도 창') && one.thin === 1 && one.tabsRow === 0 && !one.rowShown && one.drawn.join() === A, { sub0, one });
    // ② host.<h>.at written by the separate window (every 2 s)
    await p.waitForTimeout(2500);
    const ats = Object.entries(await store(p)).filter(([k, v]) => /^host\..+\.at$/.test(k) && v && v.w > 0);
    check(`§1 ② host.<h>.at written (${ats.map(([k, v]) => `${k}=${v.x},${v.y} ${v.w}×${v.h}`).join(' · ')})`, ats.length === 1, ats);
    const hostKey = ats[0] ? ats[0][0].replace(/^host\.|\.at$/g, '') : '';
    // ③ B's menu lists '새 별도 창' and the open one by its first tab's name → B moves in: 2 tabs, one body, switching works
    const sub1 = await sepSub(p, B), line1 = sub1.find((x) => x.cmd !== 'win.sep.new');
    const nameA = (await pop.locator(`section.core-win[data-win="${A}"] .core-win-name`).first().innerText().catch(() => '')).trim();
    check(`§1 ③ '별도 창으로 ▸' lines: ${sub1.map((x) => `${x.cmd}="${x.text}"`).join(' · ')} (the open one = its first tab "${nameA}")`,
      sub1.length === 2 && sub1[0].cmd === 'win.sep.new' && !!line1 && !!nameA && (nameA.includes(line1.text) || line1.text.startsWith(nameA)) && !/외/.test(line1.text), sub1);
    await p.locator(`[data-sub="win.toSep"] [data-cmd="${line1.cmd}"]`).first().click(); await pop.waitForTimeout(2000);
    const two = { tabs: await tabIds(pop), rowShown: await pop.locator('[data-area="tabs"]').first().isVisible().catch(() => false), drawn: await drawnIds(pop), main: await tabIds(p) };
    if (OUT) await shot(pop, { path: `${OUT}/G9_1_sep_tabs_d1920.png` });
    const other = two.tabs.find((x) => x !== two.drawn[0]);
    if (other) { await pop.locator(`[data-area="tabs"] [data-tab-win="${other}"]`).click(); await pop.waitForTimeout(800); }
    const after = await drawnIds(pop);
    check(`§1 ③ B moved in → tab row ${two.rowShown} · tabs ${two.tabs.join()} · drawn ${two.drawn.join()} → switched to ${after.join()} · main ${two.main.join()}`,
      two.rowShown && two.tabs.length === 2 && two.tabs.includes(A) && two.tabs.includes(B) && two.drawn.length === 1 && after.length === 1 && after[0] === other && !two.main.includes(B), two);
    // ④ [되돌리기] (the said line's act after a move) → B back in the main window
    await esc(p);
    const sub2 = await sepSub(p, C), line2 = sub2.find((x) => x.cmd !== 'win.sep.new');
    check(`§1 ④ two in it → its line "${line2?.text}" ('이름 외 1')`, !!line2 && /외 1$/.test(line2.text), sub2);
    await p.locator(`[data-sub="win.toSep"] [data-cmd="${line2.cmd}"]`).first().click(); await p.waitForTimeout(1200);
    const said = await sayText(p);
    await p.locator('[data-testid=say-line] [data-cmd="say.act"]').first().click().catch(() => {}); await p.waitForTimeout(1500);
    const back = { main: await tabIds(p), pop: await tabIds(pop) };
    check(`§1 ④ "${said.slice(0, 50)}" [되돌리기] → C back (main ${back.main.join()} · separate ${back.pop.join()})`, /별도 창으로 뺐음/.test(said) && back.main.includes(C) && !back.pop.includes(C), { said, back });
    // ⑤ C in again → 3 tabs; reordered in the separate window (the last dragged to the front), the middle one shown; the browser's ✕
    await sepSub(p, C); await p.locator(`[data-sub="win.toSep"] [data-cmd="${line2.cmd}"]`).first().click(); await pop.waitForTimeout(1500);
    { const ts = await tabIds(pop), last = pop.locator(`[data-area="tabs"] [data-tab-win="${ts[ts.length - 1]}"]`), first = pop.locator(`[data-area="tabs"] [data-tab-win="${ts[0]}"]`);
      const lb = await last.boundingBox(), fb = await first.boundingBox();
      await pop.mouse.move(lb.x + 20, lb.y + lb.height / 2); await pop.mouse.down(); await pop.mouse.move(lb.x - 10, lb.y + lb.height / 2, { steps: 4 });
      await pop.mouse.move(fb.x + 4, fb.y + fb.height / 2, { steps: 8 }); await pop.mouse.up(); await pop.waitForTimeout(800); }
    const order = await tabIds(pop);
    await pop.locator(`[data-area="tabs"] [data-tab-win="${order[1]}"]`).click(); await pop.waitForTimeout(600);
    const shown3 = await shownTab(pop), before3 = await tabIds(p);
    const closed = pop.waitForEvent('close', { timeout: 10000 }).then(() => true).catch(() => false);
    await pop.close({ runBeforeUnload: true }); await closed; await p.waitForTimeout(3000);
    const main3 = await tabIds(p), tail = main3.slice(-3);
    check(`§1 ⑤ 3 tabs reordered (${order.join()} — moved ${order[0] !== A}) · shown ${shown3} → browser ✕ → main tail ${tail.join()} · shown ${await shownTab(p)} · was ${before3.join()}`,
      order.length === 3 && JSON.stringify(tail) === JSON.stringify(order) && (await shownTab(p)) === shown3 && main3.length === before3.length + 3, { order, tail, shown3 });
    { const st = await store(p); check(`§1 ⑤ its host.<h>.at gone (${hostKey})`, !st[`host.${hostKey}.at`], Object.keys(st).filter((k) => k.startsWith('host.'))); }
    // ⑥ a tab's [본창으로] in a separate window
    const [pop2] = await Promise.all([ctx.waitForEvent('page', { timeout: 15000 }), (async () => { await sepSub(p, A); await p.locator('[data-sub="win.toSep"] [data-cmd="win.sep.new"]').first().click(); })()]);
    await pop2.waitForLoadState('networkidle'); await pop2.waitForTimeout(2500);
    { const sub = await sepSub(p, B); const l = sub.find((x) => x.cmd !== 'win.sep.new'); if (l) await p.locator(`[data-sub="win.toSep"] [data-cmd="${l.cmd}"]`).first().click(); await pop2.waitForTimeout(1500); }
    await winMenu(pop2, B); await (await menuLine(pop2, 'win.home')).click(); await p.waitForTimeout(1500);
    check(`§1 ⑥ [본창으로] on one tab → B home (main ${(await tabIds(p)).includes(B)}) · A stays (${(await tabIds(pop2).catch(() => [])).join() || (await drawnIds(pop2).catch(() => [])).join()})`,
      (await tabIds(p)).includes(B) && (await drawnIds(pop2).catch(() => [])).includes(A), {});
    // ⑦ nine tabs: the line off — '탭이 많음 — 새 별도 창으로'
    const cand = await W.openN(p, 'rolldatum', 9, 'tab.roll'); // (a kind not open yet: the ribbon once, then 새 창으로 복제 — nine copies in the main window)
    let lineN = null;
    for (const id of cand) {
      const sub = await sepSub(p, id); lineN = sub.find((x) => x.cmd !== 'win.sep.new');
      if (!lineN || lineN.off) { await esc(p); break; }
      await p.locator(`[data-sub="win.toSep"] [data-cmd="${lineN.cmd}"]`).first().click(); await p.waitForTimeout(700);
    }
    const nIn = (await tabIds(pop2)).length;
    const left = (await tabIds(p)).filter((x) => cand.includes(x)); // (the copies still in the main window)
    const subFull = left.length ? await sepSub(p, left[left.length - 1]) : [];
    const full = subFull.find((x) => x.cmd !== 'win.sep.new');
    check(`§1 ⑦ ${nIn} tabs in it → its line "${full?.text}" off ${full?.off} · '탭이 많음 — 새 별도 창으로' ${!!full && full.html.includes('탭이 많음')}`, nIn === 9 && !!full && full.off && full.html.includes('탭이 많음 — 새 별도 창으로'), { nIn, full });
    await esc(p);
    await pop2.close({ runBeforeUnload: true }).catch(() => {}); await p.waitForTimeout(2500);
    await ctx.close();

    // ================= §2 창 배치 =================
    ({ ctx, p } = await fresh(b));
    await closeEvery(p); await pickModel(p);
    { const m = await layoutMenu(p); const t = (await m.innerText()).replace(/\s+/g, ' ');
      const cmds = await m.locator('[data-cmd]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
      check(`§2 ① 보기 › 창 배치 ▾: "${t.slice(0, 80)}" (${cmds.join(' · ')})`, /지금 배치 저장…/.test(t) && /배치 관리…/.test(t) && cmds.includes('layout.save') && cmds.includes('layout.manage'), { t, cmds });
      await esc(p); }
    await five(p);
    const s0 = await places(p);
    check(`§2 ② five windows: ${kindsAt(s0).join(' · ')}`, s0.tabs.length === 2 && s0.floats.length === 2 && s0.mins.length === 1, s0);
    const NAME = 'G9 시험 배치';
    const r0 = await saveAs(p, NAME);
    const saidSave = await sayText(p);
    if (OUT) { await layoutMenu(p); await p.waitForTimeout(200); await shot(p, { path: `${OUT}/G9_2_layouts_menu_d1920.png` }); await esc(p); }
    check(`§2 ③ saved (${r0}) — "${saidSave}"`, r0 === 'saved' && saidSave.includes(`배치 "${NAME}" 저장 — 창 5 개`), { r0, saidSave });
    await closeEvery(p);
    await loadNamed(p, NAME);
    const saidLoad = await sayText(p), s1 = await places(p);
    check(`§2 ④ close all → load: "${saidLoad}" · ${kindsAt(s1).join(' · ')} · arr ${s0.arr} → ${s1.arr} · floats ±2 px ${rectsOk(s0, s1)} (${s0.floats.map((x) => `${x.kind} ${x.rect.x},${x.rect.y} ${x.rect.w}×${x.rect.h}`).join(' · ')} → ${s1.floats.map((x) => `${x.kind} ${x.rect.x},${x.rect.y} ${x.rect.w}×${x.rect.h}`).join(' · ')})`,
      saidLoad.includes(`배치 "${NAME}" — 창 5 개 · 새로 연 것 5`) && JSON.stringify(kindsAt(s1)) === JSON.stringify(kindsAt(s0)) && s1.arr === s0.arr && rectsOk(s0, s1), { saidLoad, s0, s1 });
    // ⑤ a load with windows open: one float put back to a tab first — the load closes none, its [되돌리기] restores
    { const f = s1.floats[0]; await winMenu(p, f.id); await (await menuLine(p, 'win.tab')).click(); await p.waitForTimeout(400); }
    const idsBefore = (await W.wins(p)).map((x) => x.id).sort(), sB = await places(p);
    await loadNamed(p, NAME);
    const saidOpen = await sayText(p), idsAfter = (await W.wins(p)).map((x) => x.id), sA = await places(p);
    const kept = idsBefore.every((x) => idsAfter.includes(x));
    await p.getByTestId('say-line').getByRole('button', { name: '되돌리기' }).first().click({ timeout: 5000 }).catch((e) => console.log(`     (⑤ undo not pressed: ${String(e).slice(0, 160)})`)); await p.waitForTimeout(1500);
    const sU = await places(p);
    check(`§2 ⑤ load with ${idsBefore.length} open: "${saidOpen}" · closed ${idsBefore.filter((x) => !idsAfter.includes(x)).length} · placed ${kindsAt(sA).join(' · ')} · [되돌리기] → ${kindsAt(sU).join(' · ')}`,
      kept && JSON.stringify(kindsAt(sA)) === JSON.stringify(kindsAt(s0)) && JSON.stringify(kindsAt(sU)) === JSON.stringify(kindsAt(sB)), { saidOpen, sB, sA, sU });
    // ⑥ the same name → '바꿀까요'
    const r1 = await saveAs(p, NAME);
    const ask = (await p.getByTestId('layout-replace').innerText().catch(() => '')).trim();
    await p.locator('[data-cmd="layout.cancel"]').first().click().catch(() => {}); await p.waitForTimeout(200);
    check(`§2 ⑥ the same name → "${ask}"`, r1 === 'replace' && /바꿀까요/.test(ask), { r1, ask });
    // ⑦ saved at 1920 → loaded at 1366: every window inside the body, no head covered
    { const st = await ctx.storageState();
      const c2 = await b.newContext({ viewport: { width: 1366, height: 768 }, colorScheme: 'dark', storageState: st }), q = await c2.newPage();
      q.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      await q.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1200); await startOff(q);
      await closeEvery(q); await loadNamed(q, NAME);
      const inside = await q.evaluate(() => { const m = document.querySelector('main.core-main').getBoundingClientRect();
        return [...document.querySelectorAll('section.core-win[data-win]')].map((s) => { const r = s.getBoundingClientRect(), h = (s.querySelector('[data-area=win-head], .core-win-head') ?? s).getBoundingClientRect();
          const pts = [[h.left + 16, h.top + h.height / 2], [h.left + Math.min(h.width - 4, 64), h.top + h.height / 2]];
          return { id: s.getAttribute('data-win'), at: s.getAttribute('data-at'), in: r.left >= m.left - 1 && r.top >= m.top - 1 && r.right <= m.right + 1 && r.bottom <= m.bottom + 1,
            seen: pts.every(([x, y]) => s.contains(document.elementFromPoint(x, y))) }; }); });
      const said = await sayText(q);
      check(`§2 ⑦ saved at 1920 → loaded at 1366: "${said.slice(0, 50)}" · ${inside.map((x) => `${x.at}:${x.in ? 'in' : 'OUT'}/${x.seen ? 'seen' : 'COVERED'}`).join(' · ')}`,
        inside.length >= 2 && inside.every((x) => x.in && (x.at !== 'float' || x.seen)), inside); // (a tab window lies under the floats by design — only the floats' heads must be seen)
      if (OUT) await shot(q, { path: `${OUT}/G9_2_layout_loaded_d1366.png` });
      await c2.close(); }
    // ⑧ up to nine — the tenth refused
    { let names = await savedNames(p), k = 2;
      while (names.length < 9 && k < 20) { await saveAs(p, `G9 시험 ${k++}`); names = await savedNames(p); }
      const r = await saveAs(p, `G9 시험 열째`), full = (await p.getByTestId('layout-full').innerText().catch(() => '')).trim();
      await p.locator('[data-cmd="layout.cancel"]').first().click().catch(() => {}); await p.waitForTimeout(200);
      const after = await savedNames(p);
      check(`§2 ⑧ ${names.length} saved → the tenth: ${r} "${full}" · still ${after.length}`, names.length === 9 && r === 'full' && /9 개까지/.test(full) && after.length === 9, { names, r, full }); }
    // ⑨ rename · delete (배치 관리…)
    { const m = await layoutMenu(p); await m.locator('[data-cmd="layout.manage"]').first().click(); await p.waitForTimeout(300);
      const row = p.locator('[data-testid=layout-manage] .core-layout-row').filter({ has: p.locator(`input[value="${NAME}"]`) }).first();
      const inp = (await row.count()) ? row.locator('input') : p.locator('[data-testid=layout-manage] .core-layout-row input').first();
      await inp.fill('G9 새 이름'); await inp.press('Enter'); await p.waitForTimeout(300); await dialogOff(p);
      const n1 = await savedNames(p);
      const m2 = await layoutMenu(p); await m2.locator('[data-cmd="layout.manage"]').first().click(); await p.waitForTimeout(300);
      const row2 = p.locator('[data-testid=layout-manage] .core-layout-row').filter({ has: p.locator('input[value="G9 새 이름"]') }).first();
      await ((await row2.count()) ? row2 : p.locator('[data-testid=layout-manage] .core-layout-row').first()).locator('[data-cmd="layout.drop"]').click(); await p.waitForTimeout(300);
      const said = await sayText(p); await dialogOff(p);
      const n2 = await savedNames(p);
      check(`§2 ⑨ rename → ${n1.includes('G9 새 이름')} (no "${NAME}": ${!n1.includes(NAME)}) · delete → "${said}" · ${n1.length} → ${n2.length}`,
        n1.includes('G9 새 이름') && !n1.includes(NAME) && /지움/.test(said) && n2.length === n1.length - 1 && !n2.includes('G9 새 이름'), { n1, n2, said }); }
    // ⑩ the start panel: '최근 창 배치' ≤ 3
    { await closeEvery(p); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      const sp = p.locator('[data-testid=start]'), has = await sp.count();
      const n = has ? await sp.locator('[data-layout]').count() : -1, txt = has ? (await sp.innerText()).replace(/\s+/g, ' ') : '';
      check(`§2 ⑩ start panel: '최근 창 배치' ${/최근 창 배치/.test(txt)} · ${n} lines`, has === 1 && /최근 창 배치/.test(txt) && n >= 1 && n <= 3, { n, txt: txt.slice(0, 200) });
      await startOff(p); }
    await ctx.close();

    // ================= §3 작업 공간 파일 =================
    ({ ctx, p } = await fresh(b));
    await closeEvery(p); await pickModel(p);
    { const ids = await openKinds(p, ['rollsum', 'rollstats', 'rolltrend']); await W.arrange(p, 'none').catch(() => {});
      await winMenu(p, ids[2]); await (await menuLine(p, 'win.float')).click(); await p.waitForTimeout(500); }
    const w0 = await wsSnap(p);
    await p.click('.core-ribbon-tabs [data-tab="tab.file"]'); await p.waitForTimeout(150);
    await p.locator('.core-ribbon [data-cmd="wsfile.save"]').first().click(); await p.waitForTimeout(300);
    const note = (await p.getByTestId('wsfile-note').innerText().catch(() => '')).trim();
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.locator('[data-testid=wsfile-save] [data-cmd="wsfile.saveIt"]').click()]);
    const fname = dl.suggestedFilename(), fpath = path.join(TMP, 'saved.anda-ws.json');
    await dl.saveAs(fpath);
    const text = fs.readFileSync(fpath, 'utf8');
    let keys = [], shape = null;
    try { const j = JSON.parse(text); keys = Object.keys(j.entries || {}); shape = j.shape; } catch { /* (checked below) */ }
    const bad = { url: text.includes('://'), unc: text.includes('\\\\'), drive: /[A-Za-z]:[\\/]/.test(text), app: keys.filter((k) => k.startsWith('app.')), back: keys.filter((k) => k.startsWith('back.')) };
    check(`§3 ① 작업 공간 저장 → "${fname}" (${text.length} B · ${keys.length} keys · shape ${shape}) · note "${note.slice(0, 40)}" · :// ${bad.url} · \\\\ ${bad.unc} · drive ${bad.drive} · app.* ${bad.app.length} · back.* ${bad.back.length}`,
      /\.anda-ws\.json$/.test(fname) && keys.length > 0 && Number.isInteger(shape) && !bad.url && !bad.unc && !bad.drive && !bad.app.length && !bad.back.length, bad);
    // ② localStorage cleared → 작업 공간 열기 with that file → the same
    await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500); await startOff(p);
    const wE = await wsSnap(p);
    await wsOpenWith(p, fpath); await p.waitForTimeout(1500);
    const saidWs = await sayText(p), w1 = await wsSnap(p);
    check(`§3 ② cleared (${wE.kinds.length} windows) → opened: "${saidWs.slice(0, 60)}" · ${w1.kinds.join(' · ')} · same windows/places/options/picks ${sameSnap(w0, w1)}`, wE.kinds.length === 0 && sameSnap(w0, w1), { w0, w1 });
    // ③ with windows open: the question · [취소] changes nothing (pictures 1920 · 1366)
    for (const [vw, vh] of [[1920, 1080], [1366, 768]]) {
      await p.setViewportSize({ width: vw, height: vh }); await p.waitForTimeout(500);
      const wa = await wsSnap(p);
      await wsOpenWith(p, fpath);
      const q = (await p.getByTestId('wsfile-ask').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
      if (OUT) await shot(p, { path: `${OUT}/G9_3_open_ask_d${vw}.png` });
      await p.locator('[data-testid=wsfile-ask] [data-cmd="wsfile.cancel"]').first().click().catch(() => {}); await p.waitForTimeout(500);
      const wb = await wsSnap(p);
      check(`§3 ③ ${vw}: windows open → "${q.slice(0, 60)}" · [취소] → unchanged ${sameSnap(wa, wb, 0)}`, new RegExp(`지금 열린 창 ${wa.kinds.length} 개가 닫힙니다`).test(q) && sameSnap(wa, wb, 0), { q, wa, wb });
    }
    await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(400);
    // ④ a broken file · a shape too new → said, nothing changed
    const brokenPath = path.join(TMP, 'broken.anda-ws.json'), newerPath = path.join(TMP, 'newer.anda-ws.json');
    fs.writeFileSync(brokenPath, '{"format":"anda.ws", "shape": ');
    { const j = JSON.parse(text); j.shape = (Number(j.shape) || 1) + 50; fs.writeFileSync(newerPath, JSON.stringify(j)); }
    for (const [file, want] of [[brokenPath, '작업 공간 파일이 아님'], [newerPath, '더 새 판에서 만든 파일 — 열 수 없음']]) {
      const wa = await wsSnap(p);
      await wsOpenWith(p, file);
      const said = await sayText(p), asked = await p.getByTestId('wsfile-ask').count(), wb = await wsSnap(p);
      if (asked) await p.locator('[data-testid=wsfile-ask] [data-cmd="wsfile.cancel"]').first().click().catch(() => {});
      check(`§3 ④ ${path.basename(file)} → "${said}" · asked ${asked} · unchanged ${sameSnap(wa, wb, 0)}`, said.includes(want) && !asked && sameSnap(wa, wb, 0), { said, wa, wb });
    }
    await ctx.close();
  } catch (e) { if (process.env.SHOT && p) await p.screenshot({ path: process.env.SHOT }).catch(() => {}); errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  check('no page error', errors.length === 0, errors);
  await b.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(res.length >= 27 && res.every((r) => r.ok) ? 0 : 1);
})();
