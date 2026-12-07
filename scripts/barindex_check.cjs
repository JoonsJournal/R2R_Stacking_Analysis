// 6단계 형상 지수 — first light (U-140): barindex opens on the group's bar · its table is the app's answer (/bars/u/{uid}/norm)
// row by row (the value · the MADs from the usual · the percentile · the group's level) · no judgement words · PageDown to the
// next bar.
// Headless Chrome against a built app (VITE_R2R_WORK=1). Usage: NODE_PATH=frontend/node_modules node scripts/barindex_check.cjs <base url>
const { chromium } = require('playwright');
const { rollToBars } = require('./lib/pickBars.cjs');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
    const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
    await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
    await row(4, 0).click(); await p.waitForTimeout(300);
    await rollToBars(p); // (걸음 2-4: the Bar windows take bars — the roll's bars picked through 넘기기, as a person goes down)
    await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barindex"]');
    const body = p.getByTestId('barindex-body').first(); await body.getByTestId('barindex-table').waitFor({ timeout: 60000 }); await p.waitForTimeout(500);
    const uid = await body.getAttribute('data-uid');
    const shown = await body.locator('[data-testid=barindex-table] tbody tr').evaluateAll((l) => l.map((r) => ({ key: r.dataset.key, z: r.dataset.z, pct: r.dataset.pct, level: r.dataset.level })));
    const ds = await body.getAttribute('data-ds'); // (the window's data set)
    const api = await p.evaluate(async ([u, d]) => (await fetch(`/api/bars/u/${encodeURIComponent(u)}/norm?dataset=${d}`)).json(), [uid, ds]);
    const want = api.indices.map((x) => ({ key: x.key, z: x.z_mad == null ? '' : String(x.z_mad), pct: x.pct == null ? '' : String(x.pct), level: x.level ?? '' }));
    check(`opens on the roll's first bar (${uid?.split('|')[3]}) · ${shown.length} indices`, /Bar1\|/.test(uid ?? '') && shown.length >= 10, { uid, n: shown.length });
    check(`the table is the app's answer row by row (key · z · percentile · group level)`, JSON.stringify(shown) === JSON.stringify(want), { shown: shown.slice(0, 2), want: want.slice(0, 2) });
    const words = await body.innerText();
    check(`no judgement words (약함 · 뚜렷함 · 정상 · mixed · 이상) in the table`, !/약함\b|뚜렷함\b(?!\))|정상|mixed|이상/.test(words.replace(/판정의 말\(약함 · 뚜렷함\)/, '')), words.slice(0, 200));
    { // several bars (a roll: the window pages its bars) — one table: a row per bar · cells = the app's batch · the median row · the current row
      const many = body.getByTestId('barindex-many'); await many.waitFor({ timeout: 60000 });
      const rows = await many.locator('tbody tr[data-uid]').evaluateAll((l) => l.map((r) => ({ uid: r.dataset.uid, cur: r.getAttribute('aria-current') === 'true', z: [...r.querySelectorAll('td[data-key]')].map((c) => c.dataset.z) })));
      const uids = rows.map((r) => r.uid);
      const batch = await p.evaluate(async ([us, d]) => (await fetch(`/api/bars/norm?uids=${encodeURIComponent(us.join(','))}&dataset=${d}`)).json(), [uids, ds]);
      const keys = await many.locator('thead th[title]').count() ? batch.bars[0].indices.map((x) => x.key) : [];
      const wantZ = batch.bars.map((b) => keys.map((k) => { const x = b.indices.find((i) => i.key === k); return x?.z_mad == null ? '' : String(x.z_mad); }));
      check(`several bars: one table — ${rows.length} rows (the roll's bars) · every cell the app's batch answer`, rows.length > 10 && JSON.stringify(rows.map((r) => r.z)) === JSON.stringify(wantZ), { rows: rows.length, a: rows[0]?.z.slice(0, 3), w: wantZ[0]?.slice(0, 3) });
      const med = await body.getByTestId('barindex-sum').locator('td[data-key]').evaluateAll((l) => l.map((c) => c.dataset.median)); // (the median row: checked below — the clean bars only)
      const names = await many.locator('tbody tr[data-uid] td:first-child').allTextContents();
      check(`every row's name apart (${names.length} rows · ${new Set(names).size} names)`, new Set(names).size === names.length, names.filter((x, i) => names.indexOf(x) !== i));
      { // review S6-3 §3: ① the column head says its MAD · ② |z| ≥ 100 shown as ≫ · ③ a row not clean marked ⚠ · the median row from the clean only · ④ the explorer's names
        // (the explorer draws only the rows in view — compared by uid on those)
        if (!(await p.locator('[role=treeitem][aria-level="5"]').count())) { await row(4, 0).locator('.core-fold').click(); await p.waitForTimeout(1500); }
        const tree = new Map(await p.locator('[role=treeitem][aria-level="5"]').evaluateAll((l) => l.map((r) => [r.dataset.key.split('/bar:')[1], r.querySelector('.core-row-label')?.textContent?.trim() ?? ''])));
        const table = await many.locator('tbody tr[data-uid]').evaluateAll((l) => l.map((r) => [r.dataset.uid, r.querySelector('td')?.firstChild?.textContent?.trim() ?? '']));
        const both = table.filter(([u]) => tree.has(u)), apart = both.filter(([u, n]) => tree.get(u) !== n);
        check(`④ every row named as the explorer names it (${both.length} compared · e.g. "${both.find(([, n]) => /NG/.test(n))?.[1] ?? '—'}") · apart ${apart.length}`, both.length >= 10 && apart.length === 0 && both.some(([, n]) => n === 'Bar 13-NG1'), apart.slice(0, 4).map(([u, n]) => [n, tree.get(u)]));
        const marks = await many.locator('tbody tr[data-uid]').evaluateAll((l) => l.map((r) => ({ clean: r.dataset.clean, warn: !!r.querySelector('[data-testid=barindex-warn]') })));
        const wantClean = batch.bars.map((x) => (x.clean ? '1' : '0'));
        const nOut = batch.bars.filter((x) => !x.clean && x.why !== 'dummy_mixed').length; // (left out of the median row: NG · unusable · dummy unknown — a data set before the dummy split: every bar ⚠ but counted)
        const sumText = await body.getByTestId('barindex-sum').locator('td').first().textContent();
        check(`③ rows not clean marked ⚠ (${wantClean.filter((c) => c === '0').length} of ${marks.length} — the app's clean) · left out of the median row ${nOut}: "${sumText}"`, nOut > 0 && JSON.stringify(marks.map((m) => m.clean)) === JSON.stringify(wantClean) && marks.every((m) => m.warn === (m.clean === '0')) && new RegExp(`${nOut} bar 뺌`).test(sumText ?? ''), { nOut, sumText });
        const cleanCol0 = batch.bars.filter((x) => x.clean || x.why === 'dummy_mixed').map((x) => x.indices.find((i) => i.key === keys[0])?.z_mad).filter((z) => z != null).sort((a, b) => a - b);
        const cm = cleanCol0.length % 2 ? cleanCol0[(cleanCol0.length - 1) / 2] : (cleanCol0[cleanCol0.length / 2 - 1] + cleanCol0[cleanCol0.length / 2]) / 2;
        check(`③ the median row from the clean bars only (${Number(med[0]).toFixed(3)} = ${cm.toFixed(3)})`, Math.abs(Number(med[0]) - cm) < 1e-9, { med: med[0], cm });
        const heads = await many.locator('thead th[data-key]').evaluateAll((l) => l.map((h) => ({ mad: h.dataset.mad, title: h.title })));
        check(`① each column head says its MAD (${heads[0]?.title?.slice(0, 40)}…)`, heads.length > 10 && heads.every((h) => /MAD/.test(h.title)), heads.slice(0, 2));
        const big = await many.locator('td[data-key]').evaluateAll((l) => l.filter((c) => Math.abs(Number(c.dataset.z || 0)) >= 100).map((c) => ({ z: c.dataset.z, text: c.textContent, title: c.title })));
        check(`② |z| ≥ 100 shown ≫ / ≪ (${big.length} cells · e.g. "${big[0]?.text}" — tooltip ${big[0]?.title?.split(' · ').pop()})`, big.length > 0 && big.every((c) => /^(≫ \+100|≪ −100)$/.test(c.text) && /MAD/.test(c.title)), big.slice(0, 2));
      }
      check(`the current bar's row marked (${rows.find((r) => r.cur)?.uid?.split('|')[3]})`, rows.filter((r) => r.cur).length === 1 && rows.find((r) => r.cur).uid === uid, null);
    }
    { // 6단계 걸음 7 (review S6-11 §2): the columns shown — one of three groups (all · shape · jitter) — this window's option · kept
      const W = '.core-win:has([data-testid=barindex-body])';
      const JITTER = ['zigzag_um_per_100', 'zigzag_alt_rms_um', 'parity_offset_error_um', 'period_amp_um', 'envelope_rms_um', 'envelope_p99_um'];
      await p.locator(`${W} [data-cmd="opt.barindex.cols.jitter"]`).first().click(); await p.waitForTimeout(800);
      const cols = await body.locator('[data-testid=barindex-many] thead th[data-key]').evaluateAll((l) => l.map((h) => [h.dataset.key, h.title]));
      const rows = await body.locator('[data-testid=barindex-table] tbody tr[data-key]').evaluateAll((l) => l.map((r) => r.dataset.key));
      check(`보일 지수 → 흔들림: the table's columns ${cols.length} · the bar's rows ${rows.length} — all of the jitter group · the heads say "무리 흔들림"`,
        cols.length > 0 && cols.every(([k, tt]) => JITTER.includes(k) && /무리 흔들림/.test(tt)) && rows.length > 0 && rows.every((k) => JITTER.includes(k)), { cols: cols.map((c) => c[0]), rows });
      await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); await p.waitForTimeout(150); }
      await body.getByTestId('barindex-table').waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800);
      const kept = await body.getAttribute('data-cols');
      check(`kept by the frame — after a reload: ${kept}`, kept === 'jitter', kept);
      await p.locator(`${W} [data-cmd="opt.barindex.cols.all"]`).first().click(); await p.waitForTimeout(800);
    }
    await p.locator('.core-win:has([data-testid=barindex-body]) .core-win-head').click(); await p.keyboard.press('PageDown');
    await p.waitForFunction((u) => document.querySelector('[data-testid=barindex-body]')?.getAttribute('data-uid') !== u, uid, { timeout: 30000 });
    await body.getByTestId('barindex-table').waitFor({ timeout: 30000 });
    const curNow = await body.locator('[data-testid=barindex-many] tr[aria-current=true]').getAttribute('data-uid').catch(() => null);
    check(`PageDown → the next bar (${(await body.getAttribute('data-uid'))?.split('|')[3]}) · the table's mark moved (${curNow?.split('|')[3]})`, /Bar2\|/.test((await body.getAttribute('data-uid')) ?? '') && /Bar2\|/.test(curNow ?? ''), curNow);
    { // review S6-9 §4: this data set was loaded before the dummy split (U-133) — the window's head says every bar may carry dummies
      const why0 = await body.getByTestId('barindex-unclean').getAttribute('data-why').catch(() => null);
      check(`a data set before the dummy split → the head: "${((await body.getByTestId('barindex-unclean').textContent().catch(() => '')) ?? '').slice(0, 30)}…" (why ${why0})`, why0 === 'dummy_mixed', why0);
    }
    { // review S6-2 §2a ②: a bar that is not clean (an NG piece) says so — its group-relative numbers are for reference
      await p.locator('[role=treeitem]', { hasText: 'Bar 13-NG1' }).first().click(); await p.waitForTimeout(1200);
      await body.getByTestId('barindex-unclean').waitFor({ timeout: 30000 }); await p.waitForTimeout(500); // (U-195: that bar alone is the pick — one bar shows the cards, not the table: the line is the thing)
      const why = await body.getByTestId('barindex-unclean').getAttribute('data-why').catch(() => null);
      check(`an NG bar (${(await body.getAttribute('data-uid'))?.split('|').slice(3).join('|')}) → "${((await body.getByTestId('barindex-unclean').textContent().catch(() => '')) ?? '').slice(0, 30)}…" (why ${why})`, why === 'ng', why);
    }
    check('no page error · no console error', errors.length === 0, errors.slice(0, 4));
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
