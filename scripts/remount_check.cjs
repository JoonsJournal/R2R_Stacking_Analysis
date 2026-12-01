// rc5 #1 창과 탭 · S9a §5-1 (검토 S7-63 §4 — 첫날): a hidden tab's body is taken down (unmounted) and drawn again when its tab
// is pressed. Today that already happens between 작업판 (core/app/windows.tsx draws the shown board's slots only) — so this
// check measures it on the frame as it is, before the tabs: per window kind ① open it on a fitting pick ② touch its body as a
// person would (scroll what scrolls · the first unpressed tab · the first folded line · the first unpressed button · the
// first box · the first list) ③ its fingerprint ④ to another 작업판 and back (= another tab and back) ⑤ the fingerprint
// again — what differs is what a person loses. The list says which kinds lose what; the ones that annoy go to view.set
// (the kind's own — not core). Not a gate: a measure (exit 0 unless the script stopped or a kind did not draw).
// Usage: node scripts/remount_check.cjs http://127.0.0.1:8071 [outJson] [kind …]   (scratch — never the user's data set)
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071', OUT = process.argv[3] && process.argv[3].endsWith('.json') ? process.argv[3] : null;
const ONLY = process.argv.slice(OUT ? 4 : 3);
const errors = [];

// the window's fingerprint — what a person sees and set: scroll places · boxes · lists · pressed · selected · open
const finger = (sel) => {
  const w = document.querySelector(sel); if (!w) return null;
  const body = w.querySelector('.core-win-body'); if (!body) return null;
  const name = (e) => (e.getAttribute('aria-label') || e.getAttribute('data-testid') || e.getAttribute('data-cmd') || (e.textContent || '').trim()).slice(0, 30);
  const out = {};
  [...body.querySelectorAll('*')].forEach((e, i) => {
    if (e.scrollHeight > e.clientHeight + 4 && e.scrollTop > 0) out[`scrollY#${i}`] = Math.round(e.scrollTop);
    if (e.scrollWidth > e.clientWidth + 4 && e.scrollLeft > 0) out[`scrollX#${i}`] = Math.round(e.scrollLeft);
  });
  body.querySelectorAll('input, select, textarea').forEach((e, i) => { out[`val#${i} ${name(e)}`] = e.type === 'checkbox' || e.type === 'radio' ? String(e.checked) : String(e.value); });
  for (const a of ['aria-pressed', 'aria-selected', 'aria-expanded', 'aria-checked']) body.querySelectorAll(`[${a}]`).forEach((e, i) => { out[`${a}#${i} ${name(e)}`] = e.getAttribute(a); });
  body.querySelectorAll('details').forEach((e, i) => { out[`details#${i}`] = String(e.open); });
  return out;
};
// the touches — each in the window's body; what it did is said so a difference can be read
const touch = async (p, sel) => {
  const did = [];
  const n = await p.evaluate((s) => {
    const body = document.querySelector(s)?.querySelector('.core-win-body'); if (!body) return 0;
    let k = 0;
    for (const e of body.querySelectorAll('*')) { if (k >= 3) break; if (e.scrollHeight > e.clientHeight + 40 && getComputedStyle(e).overflowY !== 'visible') { e.scrollTop = Math.round((e.scrollHeight - e.clientHeight) * 0.4); k += 1; } }
    for (const e of body.querySelectorAll('*')) { if (k >= 4) break; if (e.scrollWidth > e.clientWidth + 40 && getComputedStyle(e).overflowX !== 'visible') { e.scrollLeft = Math.round((e.scrollWidth - e.clientWidth) * 0.4); k += 1; } }
    return k;
  }, sel);
  if (n) did.push(`scroll ${n}`);
  const body = p.locator(`${sel} .core-win-body`);
  const press = async (what, loc) => {
    if (!(await loc.count())) return;
    try { await loc.first().click({ timeout: 2000 }); did.push(what); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.waitForTimeout(200); } catch { /* (covered · moving — skipped) */ }
  };
  await press('tab', body.locator('[role=tab][aria-selected=false]:visible'));
  await press('fold', body.locator('[aria-expanded=false]:visible'));
  await press('pressed', body.locator('button[aria-pressed=false]:visible'));
  await press('box', body.locator('input[type=checkbox]:visible'));
  const s = body.locator('select:visible');
  if (await s.count()) { const v = await s.first().evaluate((e) => e.options.length > 1 ? e.options[1].value : null); if (v != null) { await s.first().selectOption(v).catch(() => {}); did.push('list'); await p.waitForTimeout(400); } }
  return did;
};
const drawn = (sel) => {
  const w = document.querySelector(sel)?.querySelector('.core-win-body'); if (!w) return false;
  if (w.querySelector('[role=status], [data-testid=job-progress]')) return false;
  if (document.querySelector(`${sel} [data-tone="wait"]`)) return false;
  const cv = [...w.querySelectorAll('canvas')].some((c) => c.width > 10 && c.height > 10);
  const svg = [...w.querySelectorAll('svg')].some((s) => s.querySelectorAll('circle, path, rect, line, polyline').length > 5);
  return cv || svg || (w.innerText ?? '').trim().length > 20; // (a window that says why it draws nothing — the scratch copy is small)
};

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  const rows = [];
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1000);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const closeAll = async () => { while (await p.locator('.core-win [data-cmd="win.close"]').count()) { await p.locator('.core-win [data-cmd="win.close"]').first().click(); await p.waitForTimeout(150); } };
    const boards = p.locator('.core-board-tabs [data-board]');
    if ((await boards.count()) < 2) { await p.locator('[data-cmd="board.add"]').first().click(); await p.waitForTimeout(400); }
    await boards.nth(0).click(); await p.waitForTimeout(300); await closeAll();
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    const unfold = async (l) => { if ((await row(l, 0).getAttribute('aria-expanded')) !== 'true') { await row(l, 0).locator('.core-fold').click().catch(() => {}); await p.waitForTimeout(400); } };
    const unpick = async () => { await p.locator('[data-cmd="explorer.unpick"]').first().click().catch(() => {}); await p.waitForTimeout(200); };
    const picks = {
      roll: async () => { await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await unpick(); await unfold(2); await unfold(3); await row(4, 0).click(); await row(4, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(400); },
      eq: async () => { await p.click('.core-ribbon-tabs [data-tab="tab.eq"]'); await unpick(); await row(2, 0).click(); await row(2, 1).click({ modifiers: ['Meta'] }); await p.waitForTimeout(400); },
      bar: async () => { await closeAll(); await picks.roll(); await unpick(); await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p); }, // (one roll — a click on a picked row keeps the others)
    };
    const kindsOf = async (tab) => { await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(200); return p.locator('.core-ribbon [data-cmd^="open."]').evaluateAll((l) => [...new Set(l.map((e) => e.getAttribute('data-cmd').slice(5)))]); };
    const plan = [['roll', 'tab.roll'], ['roll', 'tab.cause'], ['eq', 'tab.eq'], ['eq', 'tab.cause'], ['bar', 'tab.bar']]; // (a kind off on one pick is tried on the next)
    const seen = new Set();
    for (const [pk, tab] of plan) {
      const kinds = (await kindsOf(tab)).filter((k) => !seen.has(k) && (!ONLY.length || ONLY.includes(k)));
      if (!kinds.length) continue;
      await picks[pk]();
      for (const kind of kinds) {
        await closeAll();
        await p.click(`.core-ribbon-tabs [data-tab="${tab}"]`); await p.waitForTimeout(150);
        const btn = p.locator(`.core-ribbon [data-cmd="open.${kind}"]`).first();
        if ((await btn.getAttribute('aria-disabled')) === 'true') { console.log(`off   ${kind} (${pk})`); continue; }
        seen.add(kind);
        await btn.click();
        const sel = '.core-win:not(.core-win-empty)';
        const ok = await p.waitForFunction(drawn, sel, { timeout: 60000, polling: 100 }).then(() => true).catch(() => false);
        if (!ok) { rows.push({ kind, pick: pk, drawn: false }); console.log(`FAIL  ${kind} — not drawn`); continue; }
        await p.waitForTimeout(1500);
        const id = await p.locator(sel).first().getAttribute('data-win');
        const one = `.core-win[data-win="${id}"]`;
        const f0 = await p.evaluate(finger, one);
        const did = await touch(p, one);
        await p.waitForTimeout(800);
        const f1 = await p.evaluate(finger, one);
        await boards.nth(1).click(); await p.waitForTimeout(500);
        const gone = !(await p.locator(one).count());
        await boards.nth(0).click();
        await p.waitForFunction(drawn, one, { timeout: 60000, polling: 100 }).catch(() => {});
        await p.waitForTimeout(1500);
        const f2 = await p.evaluate(finger, one);
        const keys = [...new Set([...Object.keys(f1 ?? {}), ...Object.keys(f2 ?? {})])];
        const lost = keys.filter((k) => (f1 ?? {})[k] !== (f2 ?? {})[k]).map((k) => `${k}: ${(f1 ?? {})[k] ?? '—'} → ${(f2 ?? {})[k] ?? '—'}`);
        const set = keys.filter((k) => (f0 ?? {})[k] !== (f1 ?? {})[k]).length;
        rows.push({ kind, pick: pk, unmounted: gone, did, set, lost });
        console.log(`${lost.length ? 'LOSES' : 'keeps'} ${kind} (${pk}) · unmounted ${gone} · touched [${did.join(' ')}] · changed ${set} · lost ${lost.length}`);
        lost.slice(0, 6).forEach((x) => console.log(`        ${x.slice(0, 140)}`));
      }
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  const lose = rows.filter((r) => r.lost?.length).length, fail = rows.filter((r) => r.drawn === false).length;
  console.log(`kinds ${rows.length} · lose something ${lose} · not drawn ${fail} · page errors ${errors.length}`);
  errors.slice(0, 5).forEach((e) => console.log('  ' + e));
  if (OUT) require('fs').writeFileSync(OUT, JSON.stringify({ rows, errors }, null, 1));
  process.exit(!fail && !errors.some((e) => e.startsWith('the script stopped')) ? 0 : 1);
})();
