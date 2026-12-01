// 5단계 차례 3-가 걸음 14 (START_S5 §3 ② · review S5-4 §4 — "rc8 과 같은 숫자"): the roll matrix in a 2판 window ↔ rc8's roll
// screen of the same model (the index 최종 등급 · columns by bar) — with no period and with one period (the same from · to given
// to rc8 by its address): the matrix each page was answered (its rows — roll means · grade shares —, every cell — bar · value ·
// flags —, the column means, the counts, the period's histogram — the two frames ask the same question) · on the screen: each
// row's first cell's tooltip (the same lines) · the period bar's count · 롤 요약's NG with the period (fix 13 — the 2판 card ↔
// rc8's summary card).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_same_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  // the last matrix a page was answered (the question's metric · columns · period with it)
  const answers = (page) => { const got = []; page.on('response', async (r) => { if (/\/matrix\?/.test(r.url()) && r.status() === 200) { try { got.push({ url: r.url(), j: await r.json() }); } catch { /* gone */ } } }); return got; };
  const pick = (j) => JSON.stringify({ rows: j.rows, cells: j.cells, profile: j.profile, n: [j.n_rolls, j.n_bars, j.n_rolls_total], period: j.period, hist: j.hist, kind: j.kind, metric: j.metric, col: j.col_mode });
  const qOf = (u) => { const x = new URL(u).searchParams; return ['metric', 'col_mode', 'from', 'to'].map((k) => (x.get(k) ?? '').slice(0, 16)).join(' · '); }; // (to the minute — rc8's address has no seconds: 20:59 = 20:59:59, the answers say it)
  // each row's first cell pointed at — the tooltip's lines (rows 24 px · 22 px cells)
  const firsts = async (page, main, tipSel, wait) => {
    const g = await main.boundingBox(), out = [];
    for (let r = 0; r < 8 && 11 + 24 * r < g.height; r++) {
      await page.mouse.move(g.x + 6, g.y + 11 + 24 * r); await page.mouse.move(g.x + 7, g.y + 12 + 24 * r); await page.waitForTimeout(wait);
      out.push(((await page.locator(tipSel).first().innerText().catch(() => '')) ?? '').replace(/[\s·]+/g, ' ').trim()); // (the lines' words — a blank line is a '·' in the frame's tip)
      await page.mouse.move(g.x - 40, g.y - 40); await page.waitForTimeout(wait === 0 ? 0 : 150);
    }
    return out;
  };
  try {
    // the 2판: the model picked, the matrix and 롤 요약
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    const ga = answers(p);
    p.on('pageerror', (x) => errors.push(`2판: ${String(x).slice(0, 160)}`));
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(400);
    await row(3, 0).click(); await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.side"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]'); await p.click('.core-ribbon [data-cmd="open.rollsum"]');
    const body = p.getByTestId('matrix-body');
    await body.getByTestId('mx-main').waitFor({ timeout: 30000 }); await p.getByTestId('cards-body-sum').getByTestId('sum-ng').waitFor({ timeout: 30000 }); await p.waitForTimeout(1500);
    const model = await body.getAttribute('data-model'), ds = await body.getAttribute('data-ds');
    const [eq, product] = (model ?? '').split('|');
    // rc8: the roll screen of the same model
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    const q = await ctx.newPage();
    const go = answers(q);
    q.on('pageerror', (x) => errors.push(`old: ${String(x).slice(0, 160)}`));
    const old = async (period) => {
      await q.goto(`${BASE}/roll/${eq}?product=${product}&dataset=${ds}${period ? `&from=${encodeURIComponent(period.from)}&to=${encodeURIComponent(period.to)}` : ''}&shell=old`, { waitUntil: 'networkidle' });
      await q.getByTestId('mx-main').waitFor({ timeout: 60000 }); await q.waitForTimeout(2000);
    };
    const count = async (page, root) => ((await root.getByTestId('period-count').textContent().catch(() => '')) ?? '').trim();
    for (const scene of ['none', 'period']) {
      let period = null;
      if (scene === 'period') { // (a period dragged on the 2판 matrix — the same from · to given to rc8)
        const pb = await body.getByTestId('period-brush').boundingBox();
        await p.mouse.move(pb.x + pb.width * 0.05, pb.y + pb.height / 2); await p.mouse.down(); await p.mouse.move(pb.x + pb.width * 0.4, pb.y + pb.height / 2, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(2000);
        const r = body.locator('[data-testid=brush-range]');
        period = { from: await r.getAttribute('data-from'), to: await r.getAttribute('data-to') };
      }
      go.length = 0; await old(period);
      const A = ga[ga.length - 1], O = go[go.length - 1];
      check(`${scene}: the question — 2판 "${A && qOf(A.url)}" · rc8 "${O && qOf(O.url)}"`, !!A && !!O && qOf(A.url) === qOf(O.url), { a: A?.url, o: O?.url });
      const same = !!A && !!O && pick(A.j) === pick(O.j);
      check(`${scene}: the matrix's numbers — rolls ${A?.j.n_rolls} · bars ${A?.j.n_bars} · cells ${A?.j.cells?.uid?.length} · columns ${A?.j.profile?.length} — ${same ? 'the same' : 'differ'}`, same && A.j.cells.uid.length > 30, same ? null : { a: pick(A?.j ?? {}).slice(0, 300), o: pick(O?.j ?? {}).slice(0, 300) });
      const ta = await firsts(p, body.getByTestId('mx-main'), '.core-tip', 1100), to = await firsts(q, q.getByTestId('mx-main'), '.mx-tip', 300);
      check(`${scene}: each row's first cell's tooltip (${ta.filter(Boolean).length} of ${ta.length} rows — "${ta[0]?.slice(0, 50)}")`, ta.filter(Boolean).length > 0 && JSON.stringify(ta) === JSON.stringify(to), { ta, to });
      const ca = await count(p, body), co = await count(q, q.locator('body'));
      check(`${scene}: the period bar's count — 2판 "${ca}" · rc8 "${co}"`, !!ca && ca === co, { ca, co });
      if (scene === 'period') {
        const ngA = ((await p.getByTestId('cards-body-sum').getByTestId('sum-ng').locator('.v').textContent()) ?? '').trim();
        const ngO = ((await q.getByTestId('roll-summary').getByTestId('sum-ng').locator('.v').textContent().catch(() => '')) ?? '').trim();
        check(`period: 롤 요약's NG in the period (fix 13) — 2판 ${ngA} · rc8 ${ngO}`, !!ngA && ngA === ngO, { ngA, ngO, period });
      }
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 700)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
