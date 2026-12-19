// rc10 (검토 S8-27e §2 ④ · rc10_todo §4 '서버 · 안의 열쇠가 화면에 없음'): a server's or the store's key never shows as words — an unknown
// key is said '—' (검토 S8-27d ③ · ④ A). For each target (an equipment · three rolls · a bar) every enabled ribbon row that opens a
// window (open.*) is pressed; in the window (and the detail pane's 결과 tab) the visible text nodes are matched against key shapes:
// snake_case (/^[a-z]+(_[a-z0-9]+)+$/) and camelCase (/^[a-z]+[A-Z][A-Za-z0-9]*$/) plus the words a missing value prints (undefined · null
// · NaN). Required: 0 outside the exclusion list. Excluded on purpose (each with its reason):
//   · RolltrendSummary's settings keys (도구 › 조정 요약 — the tuning table is read and copied by hand into config, so the key IS the
//     value): min_effect_um · share_* · reset_*
//   · text inside <code> — the app's way of showing a file path or a config key the user types (원인 분석 › 자료 › '설정에 넣는 것':
//     data/meta/pattern_nominal/모델.json · physics.film_modulus_gpa …) — a place to type, not an answer
//   · t_x · t_y — the words table's own names for the move signals (baro.opt.heat.param.tx · ty 't_x (MD)' · 't_y (CD)' — 층 히트맵
//     옵션 · Bar 프로파일 제목): a chosen symbol, not a leaked key (whether to spell it 'Tx' like M1's modes is the reviewer's call)
// Usage: NODE_PATH=frontend/node_modules node scripts/keys_sweep.cjs <base> [outDir]   env: EQ (an equipment name filter) · TARGETS
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], OUT = process.argv[3] || null, EQ = process.env.EQ || '';
const TARGETS = (process.env.TARGETS || 'equipment,rolls,bar').split(',');
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const EXCLUDE = [/^min_effect_um$/, /^share_[a-z0-9_]+$/, /^reset_[a-z0-9_]+$/, /^t_[xy]$/];
const SKIP = new Set(['open.causean_old']); // (none yet — a row named here is not pressed)

const scan = () => { // (in the page: visible text nodes that look like a key — text · the nearest data-testid · the window's kind)
  const re = /^([a-z]+(_[a-z0-9]+)+|[a-z]+[A-Z][A-Za-z0-9]*|undefined|null|NaN)$/, out = [], tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n; while ((n = tw.nextNode())) { const t = (n.textContent || '').trim(), el = n.parentElement;
    if (!t || !el || /^(SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(el.tagName) || el.closest('[role=tree], .core-explorer')) continue;
    if (el.closest('code')) { out.push({ w: '<code>', t: t.slice(0, 60), at: el.closest('[data-testid]')?.getAttribute('data-testid') ?? 'CODE', win: '' }); continue; } // (excluded — counted apart) // (the explorer shows names, not answers)
    for (const w of t.split(/[\s:·,()[\]{}/=<>"'“”‘’|]+/)) if (re.test(w) && el.getClientRects().length && (!el.checkVisibility || el.checkVisibility()))
      out.push({ w, t: t.slice(0, 60), at: el.closest('[data-testid]')?.getAttribute('data-testid') ?? el.tagName, win: el.closest('section.core-win')?.getAttribute('data-kind') ?? el.closest('section.core-win')?.getAttribute('data-win') ?? '' }); }
  return out; };

(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const hits = new Map(), excluded = new Map(), errors = []; let pressed = 0, scans = 0;
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' })).newPage();
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const look = async (where) => { scans++; for (const h of await p.evaluate(scan).catch(() => [])) { const k = `'${h.w}' in '${h.t}' @ ${h.at} ${h.win} (${where})`;
    (h.w === '<code>' || EXCLUDE.some((x) => x.test(h.w)) ? excluded : hits).set(k, 1); } };
  const home = async () => { await W.closeAll(p).catch(() => {}); await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(200); }
    await W.arrange(p, 'none').catch(() => {});
    if (EQ) { await p.getByPlaceholder('이름으로 거르기').fill(EQ); await p.waitForTimeout(500); }
    if (!(await p.locator('[role=treeitem][aria-level="2"]').count())) { await p.locator('[role=treeitem][aria-level="1"]').first().locator('.core-fold').click(); await p.waitForTimeout(500); } };
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  const unfold = async (loc) => { if ((await loc.getAttribute('aria-expanded')) !== 'true') { await loc.locator('.core-fold').click(); await p.waitForTimeout(500); } };
  const pick = async (t) => {
    if (t === 'equipment') { await row(2, 0).click(); return true; }
    await unfold(row(2, 0)); await unfold(row(3, 0));
    if (t === 'rolls') { const n = Math.min(3, await p.locator('[role=treeitem][aria-level="4"]').count()); await row(4, 0).click(); for (let i = 1; i < n; i++) await row(4, i).click({ modifiers: [MOD] }); return n > 0; }
    if (t === 'bar') { await unfold(row(4, 0)); if (!(await p.locator('[role=treeitem][aria-level="5"]').count())) return false; await row(5, 0).click(); return true; }
    return false; };
  try {
    for (const t of TARGETS) {
      await home(); if (!(await pick(t))) { console.log(`(${t}: no such target — skipped)`); continue; } await p.waitForTimeout(400);
      const tabs = await p.locator('.core-ribbon-tabs [data-tab]').evaluateAll((l) => l.map((e) => e.getAttribute('data-tab')));
      const cmds = [];
      for (const tb of tabs) { await p.click(`.core-ribbon-tabs [data-tab="${tb}"]`); await p.waitForTimeout(150);
        for (const c of await p.locator('.core-ribbon [data-cmd^="open."]').evaluateAll((l) => l.filter((e) => e.getAttribute('aria-disabled') !== 'true' && !e.disabled && e.getClientRects().length).map((e) => e.getAttribute('data-cmd'))))
          if (!cmds.some((x) => x[1] === c) && !SKIP.has(c)) cmds.push([tb, c]); }
      for (const [tb, c] of cmds) {
        await p.click(`.core-ribbon-tabs [data-tab="${tb}"]`).catch(() => {}); await p.waitForTimeout(100);
        const id = await W.opened(p, async () => { await p.locator(`.core-ribbon [data-cmd="${c}"]`).first().click(); }, 8000).catch(() => null);
        pressed++; await p.waitForTimeout(3500); await look(`${t} ${c}`);
        const cb = p.getByTestId('cause-body').first(); // (원인 분석: each tab)
        if (c === 'open.causean' && await cb.count()) { await cb.locator('[data-testid=c1-old], [data-testid=cause-found]').first().waitFor({ timeout: 120000 }).catch(() => {});
          if (await cb.getByTestId('c1-old').count()) { await cb.getByTestId('c1-old').click(); await p.waitForTimeout(800); }
          for (const k of await cb.locator('[data-testid^=cause-tab-]').evaluateAll((l) => l.map((e) => e.getAttribute('data-testid')))) { await cb.getByTestId(k).click().catch(() => {}); await p.waitForTimeout(700); await look(`${t} ${c} ${k}`); } }
        if (await p.locator('[role=tab][id=dtab-result]').count()) { await p.locator('[role=tab][id=dtab-result]').first().click().catch(() => {}); await p.waitForTimeout(1200); await look(`${t} ${c} 결과`); }
        if (id) await W.closeAll(p).catch(() => {});
      }
      console.log(`${t}: ${cmds.length} windows pressed`);
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 2).join(' | ')}`); if (OUT) await p.screenshot({ path: `${OUT}/keys_sweep_fail.png` }).catch(() => {}); }
  await b.close();
  console.log(`excluded (on purpose — see the head): ${excluded.size}`); [...excluded.keys()].slice(0, 8).forEach((k) => console.log('  ' + k));
  const ok = hits.size === 0 && pressed > 0;
  console.log(`${ok ? 'ok  ' : 'FAIL'} keys on screen: ${hits.size} in ${pressed} windows · ${scans} looks (snake_case · camelCase · undefined · null · NaN — 모르는 열쇠 → '—')`);
  [...hits.keys()].slice(0, 30).forEach((k) => console.log('  ' + k));
  console.log(`${errors.length ? 'FAIL' : 'ok  '} page errors ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(ok && !errors.length ? 0 : 1);
})();
