// rc6 '성분 바탕' 걸음 4 (걸음 0 §4-3): the explorer's roll rows carry ★ (the representative roll) · ◆ / ◇ (the most different)
// as letters after the name, the tooltip says why — the same rolls as the rep answer · the other rows none · page errors 0.
// GROUP=EQ077|CM03 (a group with three rolls or more compared). Needs a server whose bases are made. Usage: [GROUP=…] node … <base>
const { chromium } = require('playwright');
const W = require('./lib/win.cjs');
const BASE = process.argv[2], GROUP = process.env.GROUP || 'EQ077|CM03';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1920, height: 1065 } })).newPage();
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    await W.closeAll(p);
    const [eq, model] = GROUP.split('|');
    const g = await p.evaluate(async (grp) => {
      const ds = await (await fetch('/api/datasets')).json(); const d = (ds.find((x) => x.default) ?? ds[0]).id;
      return (await (await fetch(`/api/eqview/base/rep?dataset=${d}`)).json()).groups[grp];
    }, GROUP);
    if (!g?.star || !g?.diff) throw new Error(`no ★ ◆ ◇ for ${GROUP} (${g?.rank_why ?? g?.why})`);
    await p.getByPlaceholder('이름으로 거르기').fill(eq); await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(500);
    await p.locator('[role=treeitem][aria-level="3"]').filter({ hasText: model }).first().locator('.core-fold').click(); await p.waitForTimeout(2500);
    const rows = await p.locator('[role=treeitem][aria-level="4"]').evaluateAll((es) => es.map((e) => ({ text: (e.textContent || '').trim(), tip: e.getAttribute('data-tip') ?? '' })));
    const marked = rows.filter((r) => /[★◆◇]/.test(r.text));
    const starRow = marked.find((r) => r.text.includes('★')), diffRow = marked.find((r) => r.text.includes(g.diff.mark));
    const code = (roll) => String(roll).split('@')[0];
    check(`${GROUP}: ${rows.length} rolls · marked ${marked.length} — ★ ${starRow?.text.split(' ')[0]} (answer ${code(g.star.roll)}) · ${g.diff.mark} ${diffRow?.text.split(' ')[0]} (answer ${code(g.diff.roll)})`,
      marked.length === 2 && starRow?.text.startsWith(code(g.star.roll)) && diffRow?.text.startsWith(code(g.diff.roll)), { marked, star: g.star, diff: g.diff });
    check(`the tooltips say why ("${starRow?.tip.split(' — ').slice(1).join(' — ')}" · "${diffRow?.tip.split(' — ').slice(1).join(' — ')}")`,
      /대표 롤 — 다른 롤들과 모양의 상관 0\.\d\d/.test(starRow?.tip ?? '') && /가장 다른 롤 — 모양의 상관/.test(diffRow?.tip ?? ''), { starRow, diffRow });
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 2 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
