// 5단계 차례 3-나 걸음 3 (S5_차례3나_걸음0_묶음띠.md · review S5-6 §3): a mixed pick on one sheet — the roll matrix window
// with models of several equipments. Two models: two bands, both open (≤ 200 rolls), each its own question (two matrices
// drawn), the same column extent (data-axis), the second compact (no profile · minimap — the band in use has them), the
// colour range note gone once both are read. Many models (a name filter, a range picked — over 200 rolls): every band
// folded, no matrix asked; each folded strip one cell per roll; the head's "C 이하" = the explorer's shares of the model's
// rolls (gshare — the same numbers); opening one band asks one matrix. One model: the 3-가 body (no band).
// Headless Chrome against a built app. Usage: NODE_PATH=frontend/node_modules node scripts/matrix_bands_check.cjs <base url>
const { chromium } = require('playwright');
const { menuLine } = require('./lib/menuLine.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const open = async () => {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    const asked = []; p.on('request', (r) => { if (/\/matrix\?/.test(r.url())) asked.push(r.url()); });
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    return { p, asked };
  };
  const setOf = (p) => p.evaluate(() => { const id = JSON.parse(localStorage.getItem('anda.baro.ws2.group.g1.target') ?? '{}').value; const v = JSON.parse(localStorage.getItem(`anda.baro.ws2.set.${id}`) ?? '{}').value; return v ? { members: v.members.map((m) => m.id), cur: v.cur?.id ?? null } : null; });
  const matrix = async (p) => {
    await p.click('.core-ribbon-tabs [data-tab="tab.home"]'); await p.click('[data-cmd="arrange.none"]');
    await p.click('.core-ribbon-tabs [data-tab="tab.roll"]'); await p.click('.core-ribbon [data-cmd="open.rollmatrix"]');
    await p.getByTestId('matrix-body').waitFor({ timeout: 30000 }); await p.waitForTimeout(4000);
    return p.getByTestId('matrix-body');
  };
  try {
    { // two models of two equipments
      const { p, asked } = await open();
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await row(2, 1).locator('.core-fold').click(); await p.waitForTimeout(400);
      const ms = p.locator('[role=treeitem][aria-level="3"]');
      await ms.nth(0).click(); await ms.nth(1).click({ modifiers: ['Meta'] });
      const body = await matrix(p);
      const g = await body.evaluate((e) => ({ bands: e.dataset.bands, open: e.dataset.open,
        roots: [...e.querySelectorAll('[data-testid=matrix-band]')].map((x) => ({ axis: x.dataset.axis, compact: x.dataset.compact, mini: x.querySelectorAll('.mx-mini').length, main: x.querySelectorAll('[data-testid=mx-main]').length })),
        note: e.querySelector('[data-testid=mx-range-note]')?.textContent ?? null }));
      const models = new Set(asked.map((u) => new URL(u).searchParams.get('product') + '@' + new URL(u).pathname.split('/')[3]));
      check(`two models: two bands open, each drawn (${g.roots.map((x) => x.main).join(' · ')}) · asked for both models (${[...models].join(' · ')})`,
        g.bands === '2' && g.open === '2' && g.roots.length === 2 && g.roots.every((x) => x.main === 1) && models.size === 2, g);
      check(`two models: the same column extent (${g.roots.map((x) => x.axis).join(' · ')}) · the second compact, no minimap (${g.roots.map((x) => `${x.compact}/${x.mini}`).join(' · ')}) · the range note gone (${g.note})`,
        g.roots[0].axis && g.roots[0].axis === g.roots[1].axis && g.roots[0].compact === '0' && g.roots[1].compact === '1' && g.roots[1].mini === 0 && g.roots[0].mini === 1 && g.note === null, g);
      // 걸음 5 (S5-6b ①): one period bar for the bands — its count the bands' sum · dragged: both bands asked in the period
      const cnt = ((await body.getByTestId('period-count').textContent().catch(() => '')) ?? '').trim();
      const sums = await body.evaluate((e) => [...e.querySelectorAll('[data-testid=mx-band-head]')].map((h) => Number(/롤 (\d+)/.exec(h.textContent ?? '')?.[1] ?? 0)));
      const n0 = asked.length;
      const hasBar = await body.getByTestId('period-brush').count();
      if (!hasBar) check('step 5: one period bar for the bands', false, 'no period bar');
      const pb = hasBar ? await body.getByTestId('period-brush').boundingBox() : { x: 0, y: 0, width: 0, height: 0 };
      await p.mouse.move(pb.x + pb.width * 0.05, pb.y + pb.height / 2); await p.mouse.down(); await p.mouse.move(pb.x + pb.width * 0.6, pb.y + pb.height / 2, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(3000);
      const withPeriod = new Set(asked.slice(n0).filter((u) => new URL(u).searchParams.get('from')).map((u) => new URL(u).searchParams.get('product')));
      if (hasBar) check(`step 5: one period bar "${cnt}" (rolls ${sums.join(' + ')}) · dragged — both bands asked in the period (${[...withPeriod].join(' · ')})`,
        cnt.startsWith(`롤 ${sums.reduce((a2, b2) => a2 + b2, 0)}/`) && withPeriod.size === 2, { cnt, sums, asked: asked.slice(n0) });
      await p.locator('.core-win-line [data-cmd="win.lineClear"]').first().click().catch(() => {}); await p.waitForTimeout(2000);
      // 걸음 4 (review S5-6b ④): the head's layer-grade bar · the open band's right column "bar 최종 등급"
      const named = await body.evaluate((e) => ({ shares: e.querySelectorAll('[data-testid=mx-band-share]').length, right: [...e.querySelectorAll('[data-testid=matrix-band]')].map((x) => (x.textContent ?? '').includes('bar 최종 등급')) }));
      check(`step 4: each head a layer-grade bar (${named.shares}) · the open bands' right column says "bar 최종 등급" (${named.right.join(' · ')})`, named.shares === 2 && named.right.every(Boolean), named);
      const legend = ((await body.getByTestId('mx-band-legend').textContent().catch(() => '')) ?? '').trim();
      check(`step 7 (S5-6b ④ ③): the legend line names the two — "${legend.slice(0, 60)}…"`, /층 등급/.test(legend) && /bar 최종 등급/.test(legend), legend);
      // ↑ ↓ across bands: the first band's last row → ↓ → a bar of the second band (the keys follow the current bar)
      const b1 = body.locator('[data-testid=matrix-band]').nth(0), b2 = body.locator('[data-testid=matrix-band]').nth(1);
      const g1 = await b1.getByTestId('mx-main').boundingBox();
      const rows1 = await b1.getAttribute('data-nrows');
      await p.mouse.click(g1.x + 8, g1.y + 11 + 24 * (Number(rows1) - 1)); await p.waitForTimeout(900);
      { // (a cell of a roll whose bars the explorer has not read: the bar is placed under its roll first — the set stays)
        const st = await setOf(p), nb = await body.getAttribute('data-bands', { timeout: 3000 }).catch(() => null);
        check(`step 4: a cell of the last roll (not read yet) — the set keeps both models (${st?.members.join(' · ')}) · its bar current (${(st?.cur ?? '').split('|')[3]}) · bands ${nb}`,
          st?.members.length === 2 && /\|Bar\d+\|/.test(st?.cur ?? '') && nb === '2', st);
        if (nb !== '2') throw new Error('the set was replaced by the bar');
      }
      const s1 = await b1.getAttribute('data-sel');
      await p.keyboard.press('ArrowDown'); await p.waitForTimeout(900);
      const s2a = await b1.getAttribute('data-sel'), s2b = await b2.getAttribute('data-sel');
      await p.keyboard.press('ArrowUp'); await p.waitForTimeout(900);
      const s3 = await b1.getAttribute('data-sel');
      check(`step 4: ↓ from the first band's last row → the second band (${(s1 ?? '').split('|')[3]} → ${(s2b ?? '').split('|')[3]} of ${(s2b ?? '').split('|')[1]}) · ↑ back (${(s3 ?? '').split('|')[3]})`,
        /\|Bar\d+\|/.test(s1 ?? '') && !s2a && /\|Bar\d+\|/.test(s2b ?? '') && /\|Bar\d+\|/.test(s3 ?? ''), { s1, s2a, s2b, s3 });
      // the head's quick menu: 이것들을 고름 (its rolls) · 접기 / 펼치기 — folding from it
      const h2 = body.locator('[data-testid=mx-band-head]').nth(1);
      await h2.click({ button: 'right' }); await p.waitForTimeout(400);
      const items = await p.locator('[data-testid=quick-menu] [data-cmd]').evaluateAll((l) => l.map((e) => e.getAttribute('data-cmd')));
      await (await menuLine(p, 'matrix.bandFold')).click(); await p.waitForTimeout(600);
      const after = await body.evaluate((e) => [...e.querySelectorAll('[data-testid=mx-band]')].map((x) => x.dataset.open).join(''));
      check(`step 4: the head's menu has 이것들을 고름 · 접기 / 펼치기 (${items.filter((x) => /pick.these|bandFold/.test(x)).join(' · ')}) · folding from it (${after})`,
        items.includes('pick.these') && items.includes('matrix.bandFold') && after === '10', items);
    check(`S7-12 §1: the head's own lines first (${items.slice(0, 2).join(' · ')})`, items[0] === 'pick.these' && items[1] === 'matrix.bandFold', items);
      // the head pressed: its model the current one — the bands stay (a member of the set)
      await body.locator('[data-testid=mx-band-head]').nth(0).click({ position: { x: 120, y: 8 } }); await p.waitForTimeout(800);
      const setNow = await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('anda.baro.ws2.group.g1.target') ?? '{}').value; const v = JSON.parse(localStorage.getItem(`anda.baro.ws2.set.${id}`) ?? '{}').value; return v ? { members: v.members.map((m) => m.id), cur: v.cur?.id ?? null } : null; });
      const still = await body.getAttribute('data-bands');
      check(`step 4: the head pressed — its model the current one (${setNow?.cur}) · the set's two models kept (${setNow?.members.join(' · ')}) · the bands stay (${still})`,
        setNow?.cur === 'EQ001|CM03' && setNow.members.length === 2 && still === '2', { setNow, still });
      await p.context().close();
    }
    { // many models (over 200 rolls): folded
      const { p, asked } = await open();
      await p.getByPlaceholder('이름으로 거르기').fill('CM0'); await p.waitForTimeout(1500);
      const ms = p.locator('[role=treeitem][aria-level="3"]'); const nm = await ms.count();
      await ms.nth(0).click(); await ms.nth(nm - 1).click({ modifiers: ['Shift'] }); await p.waitForTimeout(800);
      const body = await matrix(p);
      const g = await body.evaluate((e) => ({ bands: Number(e.dataset.bands), open: e.dataset.open, folded: e.querySelectorAll('[data-testid=mx-band-folded]').length }));
      check(`many models (${g.bands} bands): every band folded (${g.folded}) · no matrix asked (${asked.length})`, g.bands > 10 && g.folded === g.bands && g.open === '0' && asked.length === 0, { ...g, asked: asked.length });
      // the first band's head: its rolls and "C 이하" = the explorer's numbers of that model
      const first = body.locator('[data-testid=mx-band]').first();
      const model = await first.getAttribute('data-model'), head = (await first.locator('[data-testid=mx-band-head]').textContent()) ?? '';
      const ds = await p.evaluate(() => new URL(location.href).searchParams.get('dataset')) ?? (await p.evaluate(async () => (await (await fetch('/api/datasets')).json()).find((d) => /rc8/.test(d.name))?.id));
      const tree = await p.evaluate(async (d) => (await fetch(`/api/explorer?dataset=${d}`)).json(), ds);
      const [eq, prod] = model.split('|');
      const rolls = tree.equipments.find((e) => e.equip === eq).products.find((x) => x.product === prod).rolls;
      const gs = rolls.map((r) => r.gshare).filter(Boolean);
      const le = gs.length ? Math.round((100 * gs.reduce((s, x) => s + x[2] + x[3] + x[4], 0)) / gs.length) : null;
      const cells = await first.locator('[data-testid=mx-band-folded] canvas').evaluate((c) => Math.round(parseFloat(c.style.width) / 12));
      check(`the first band's head "${head}" = the explorer's (롤 ${rolls.length} · C 이하 ${le} %) · its strip ${cells} cells`, head.includes(`롤 ${rolls.length}`) && (le == null || head.includes(`C 이하 ${le} %`)) && cells === rolls.length, { head, n: rolls.length, le, cells });
      // 걸음 4: a folded strip's cell — the frame's tooltip says the roll's layer grades
      const strip = await first.locator('[data-testid=mx-band-folded] canvas').boundingBox();
      await p.mouse.move(strip.x + 4, strip.y + 6); await p.mouse.move(strip.x + 5, strip.y + 7); await p.waitForTimeout(1100);
      const tip = ((await p.locator('.core-tip').textContent().catch(() => '')) ?? '').trim();
      check(`step 4: a folded cell's tooltip "${tip.slice(0, 50)}" — the layer grades`, /층 등급\(층의 몫\)/.test(tip) && /A \d+ %|등급 없음/.test(tip), tip);
      await p.mouse.move(5, 5);
      await body.locator('[data-testid=mx-band]').nth(2).locator('.mx-band-fold').click(); await p.waitForTimeout(3000);
      const mains = await body.locator('[data-testid=mx-main]').count();
      check(`opening one band asks one matrix (${asked.length}) and draws it (${mains})`, asked.length === 1 && mains === 1, { asked: asked.length, mains });
      await p.context().close();
    }
    { // 걸음 5 (note 4.2): 31 ~ 200 rolls — every band open, rows short (10 px) · bar order: the bands' width = 95 % of the rolls
      const { p } = await open();
      const answers = []; p.on('response', async (r) => { if (/\/matrix\?/.test(r.url()) && r.status() === 200) { try { answers.push(await r.json()); } catch { /* gone */ } } });
      await p.getByPlaceholder('이름으로 거르기').fill('CM22'); await p.waitForTimeout(1500);
      const ms = p.locator('[role=treeitem][aria-level="3"]'); const nm = await ms.count();
      await ms.nth(0).click(); for (let i = 1; i < nm; i++) await ms.nth(i).click({ modifiers: ['Meta'] });
      const body = await matrix(p);
      await body.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await p.waitForTimeout(3000); await body.evaluate((e) => { e.scrollTop = 0; }); await p.waitForTimeout(1000);
      const g = await body.evaluate((e) => ({ open: e.dataset.open, bands: e.dataset.bands,
        rows: [...e.querySelectorAll('[data-testid=matrix-band]')].map((x) => ({ n: Number(x.dataset.nrows), h: Math.round(x.querySelector('[data-testid=mx-main]')?.getBoundingClientRect().height ?? 0), axis: Number(x.dataset.axis) })) }));
      const lens = [];
      for (const m of answers) { const far = new Map(); m.cells.row.forEach((r, i) => { if (m.cells.x1[i] > (far.get(r) ?? 0)) far.set(r, m.cells.x1[i]); }); far.forEach((v) => lens.push(v)); }
      lens.sort((a2, b2) => a2 - b2);
      const p95 = lens[Math.min(lens.length - 1, Math.ceil(0.95 * lens.length) - 1)], longest = lens[lens.length - 1];
      const short = g.rows.filter((r) => r.n >= 3);
      check(`step 5: ${g.bands} models · 34 rolls — all open (${g.open}) · rows short (${short.map((r) => `${r.h}/${r.n}`).join(' ')} px/rolls)`,
        g.open === g.bands && short.length > 0 && short.every((r) => r.h <= r.n * 10 + 2), g.rows);
      check(`step 5: bar order — the bands' width ${g.rows[0]?.axis} = 95 % of the rolls (${p95}; the longest ${longest} scrolls on)`, g.rows.every((r) => r.axis === p95) && p95 < longest, { p95, longest, axes: g.rows.map((r) => r.axis) });
      await p.context().close();
    }
    { // one model: the 3-가 body
      const { p } = await open();
      const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
      await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(300);
      await p.locator('[role=treeitem][aria-level="3"]').first().click();
      const body = await matrix(p);
      const g = await body.evaluate((e) => ({ bands: e.querySelectorAll('[data-testid=mx-band]').length, main: e.querySelectorAll('[data-testid=mx-main]').length, period: e.querySelectorAll('[data-testid=period-brush]').length }));
      check(`one model: no band · the matrix and its period bar as 3-가 (${JSON.stringify(g)})`, g.bands === 0 && g.main === 1 && g.period === 1, g);
      // (3-가 too: a cell of the model's last roll — the model stays the set, the bar its current one)
      const mb = await body.getByTestId('mx-main').boundingBox(), nr = Number(await body.getAttribute('data-nrows'));
      await p.mouse.click(mb.x + 8, mb.y + 11 + 24 * (nr - 1)); await p.waitForTimeout(900);
      const st = await setOf(p);
      check(`one model: a cell of the last roll — the model stays the set (${st?.members.join(' · ')}) · its bar current (${(st?.cur ?? '').split('|')[3]})`,
        st?.members.length === 1 && !/\|Bar/.test(st.members[0]) && /\|Bar\d+\|/.test(st?.cur ?? ''), st);
      await p.context().close();
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 600)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
