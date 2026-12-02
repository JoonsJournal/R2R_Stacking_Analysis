// rc5 #1 창과 탭 (S9a §1-4 · §6-4 · 검토 S7-63 §2-8 · Q1): an rc4 workspace (shape 1 — 작업판) left in this browser is
// opened by rc5 ① its windows become tabs in the boards' order · the board in use was 좌우 → those two arranged side by
// side · the window of a closed board is not brought back ② one line said at the start (작업판 n개의 창 m개를 탭으로)
// ③ the windows' options came along ④ rc4's place (shape 1) is left as it was ⑤ a reload: no second copy-up, no line
// · page errors 0. The rc4 storage is written before the page loads (the same keys rc4 wrote — core/ws/board of rc4).
// Usage: node scripts/migrate_check.cjs http://127.0.0.1:8071   (scratch — never the user's data set)
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2] || 'http://127.0.0.1:8071';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
const ME = 'migr1', H = `h${ME}`, T = 1700000000000;
const head = (kind, board, slot) => ({ kind, group: 'g1', binding: { set: 'follow', pick: 'all' }, place: { host: H, board, slot: String(slot) } });
const seed = {
  'win.wa': head('rollsum', 'b1', 0), 'win.wb': head('rollstats', 'b1', 1), 'win.wc': head('rolltrend', 'b2', 0),
  'win.wb.opt': { order: 'bar' },
  'host.hmigr1.boards': { active: 'b1', list: [{ id: 'b1', layout: 'two', slots: ['wa', 'wb', null, null], name: '견줌' }, { id: 'b2', layout: 'one', slots: ['wc', null, null, null] }] },
  'host.hmigr1.closed': ['b0'],
};
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 }, colorScheme: 'dark' });
  // (before any page script: this tab's window id · rc4's keys under shape 1 — written once, by the first page only)
  await ctx.addInitScript(({ me, seed, t }) => {
    if (sessionStorage.getItem('anda.baro.win')) return;
    sessionStorage.setItem('anda.baro.win', me);
    if (localStorage.getItem('mig.seeded')) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('anda.baro.ws')) localStorage.removeItem(k);
    let i = 0; for (const [k, v] of Object.entries(seed)) localStorage.setItem(`anda.baro.ws1.${k}`, JSON.stringify({ at: t + ++i, by: me, value: v }));
    localStorage.setItem('mig.seeded', '1');
  }, { me: ME, seed, t: T });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const say = (await p.locator('[data-testid=say-line]').innerText().catch(() => '')).split('\n')[0];
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const wins = await W.wins(p), drawn = await W.drawn(p);
    const arr = await p.locator('main.core-main').getAttribute('data-arr');
    check(`① three windows → ${wins.map((x) => `${x.kind}:${x.at}`).join(' · ')} · the board in use (좌우) arranged '${arr}' (${drawn.filter((x) => x.arr).map((x) => x.kind).join(' · ')})`,
      wins.length === 3 && arr === 'side' && JSON.stringify(drawn.filter((x) => x.arr).map((x) => x.kind)) === JSON.stringify(['rollsum', 'rollstats']) && wins.some((x) => x.kind === 'rolltrend' && x.at === 'tab'), { wins, drawn, arr });
    check(`② said once at the start: "${say}"`, /작업판 2개의 창 3개를 탭으로/.test(say), { say });
    const opt = await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('anda.baro.ws2.win.wb.opt') ?? 'null'); return r?.value ?? null; });
    check(`③ the options came along (${JSON.stringify(opt)})`, opt?.order === 'bar', { opt });
    const old = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('anda.baro.ws1.')).sort());
    check(`④ rc4's place (shape 1) left as it was (${old.length} keys · the boards' list there: ${old.includes('anda.baro.ws1.host.hmigr1.boards')})`, old.length === 6 && old.includes('anda.baro.ws1.host.hmigr1.boards'), { old });
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    const say2 = (await p.locator('[data-testid=say-line]').innerText().catch(() => '')).split('\n')[0];
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    const wins2 = await W.wins(p);
    check(`⑤ a reload: the same three (${wins2.length}) · no line again ("${say2}")`, wins2.length === 3 && !/작업판/.test(say2), { wins2, say2 });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 5 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
