// FEEDBACK_1127 F9 (가) · (다): DB 로드의 미리보기 — adding to an existing data set whose rows make it too much says so
// ("더할 데이터셋 n행 + 새 n행"), offers "새 데이터셋으로 받기", and a load into it asks once more. The server's count
// (parquet metadata) has its unit test; here the preview's answer is given that state (route) on the seeded test DB.
// Headless Chrome against a built app whose server has the test DB site. Usage:
//   NODE_PATH=frontend/node_modules node scripts/load_guard_check.cjs <base url>
const { chromium } = require('playwright');

const BASE = process.argv[2];
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
    await p.route(/\/api\/preview_jobs\/[^/?]+$/, async (route) => {
      const r = await route.fetch(); const j = await r.json();
      if (j.result) j.result.memory = { ...(j.result.memory ?? {}), est_bytes: 9 * 2 ** 30, avail_bytes: 4 * 2 ** 30, total_bytes: 16 * 2 ** 30, warn: true, parts: 3, new_rows: 789, add_rows: 123456, add_warn: true };
      await route.fulfill({ response: r, json: j });
    });
    // (the merge check is not what is checked here — the data set on this PC may need recomputing first: told 'ok')
    await p.route(/\/api\/sites\/[^/]+\/merge_check$/, async (route) => { const r = await route.fetch(); const j = await r.json(); await route.fulfill({ response: r, json: { ...j, ok: true, reasons: [] } }); });
    await p.goto(`${BASE}/data?shell=new`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.getByTestId('db-status').waitFor({ timeout: 20000 });
    const sel = p.locator('#db-target');
    const firstDs = await sel.locator('optgroup option', { hasText: /^test / }).first().getAttribute('value'); // (a DB data set of this site — the merge check lets it take rows)
    await sel.selectOption(firstDs); await p.waitForTimeout(300);
    await p.getByLabel('조회 시작').fill('2026-11-06T07:00'); await p.getByLabel('조회 끝').fill('2026-11-06T07:59');
    await p.getByRole('button', { name: '조회 미리보기' }).click();
    const warn = p.getByTestId('mem-add-warn');
    await warn.waitFor({ timeout: 60000 }).catch(() => {});
    const text = ((await warn.textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
    check(`adding: "더할 데이터셋 n행 + 새 n행" and the button (${text.slice(0, 60)})`, /더할 데이터셋 123,456행 \+ 새 789행/.test(text) && (await p.getByTestId('mem-to-new').count()) === 1, text);
    check('the plain split advice is not shown beside it', (await p.getByTestId('mem-warn').count()) === 0, null);
    // a load into it asks once more
    const go = p.getByTestId('db-load-go');
    await go.click({ timeout: 8000 }); await p.waitForTimeout(800);
    const ask = ((await p.locator('[role=dialog], [role=alertdialog]').first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ');
    check(`a load into it asks once more ("${ask.slice(0, 40)}")`, /메모리가 모자랄 수 있음/.test(ask) && /123,456행/.test(ask), ask.slice(0, 200));
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    const stillAsk = await p.locator('[role=dialog], [role=alertdialog]').count();
    if (stillAsk) await p.getByRole('button', { name: /취소|닫기/ }).first().click().catch(() => {});
    // "새 데이터셋으로 받기" → the target is a new data set (the preview again)
    await p.getByTestId('mem-to-new').click(); await p.waitForTimeout(600);
    check(`"새 데이터셋으로 받기" → the target is new (${await sel.inputValue()})`, (await sel.inputValue()) === 'new' && (await p.getByTestId('mem-add-warn').count()) === 0, null);
    { // F11 (라): a target carried over (the kept form's) that is too big to add to becomes a new data set — said
      const q = await (await b.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
      q.on('pageerror', (x) => errors.push(String(x).slice(0, 160)));
      // (the kept form is the site's — its id from the server: 'test' on the e2e fixture, 'home' on this PC's gate)
      const site = await p.evaluate(async () => (await (await fetch('/api/sites')).json()).default);
      await q.addInitScript(([ds, st]) => { try { localStorage.setItem(`r2r.db.form.${st}`, JSON.stringify({ from: '2026-11-06 07:00:00', to: '2026-11-06 07:59:00', equips: [], typed: '', models: '', boundary: 'time', target: ds })); } catch { /* */ } }, [firstDs, site]);
      await q.route(/\/api\/preview_jobs\/[^/?]+$/, async (route) => {
        const r = await route.fetch(); const j = await r.json();
        if (j.result) j.result.memory = { ...(j.result.memory ?? {}), est_bytes: 9 * 2 ** 30, avail_bytes: 4 * 2 ** 30, total_bytes: 16 * 2 ** 30, warn: true, parts: 3, new_rows: 789, add_rows: 123456, add_warn: true };
        await route.fulfill({ response: r, json: j });
      });
      await q.goto(`${BASE}/data?shell=new`, { waitUntil: 'networkidle' }); await q.waitForTimeout(1500);
      const before = await q.locator('#db-target').inputValue();
      await q.getByRole('button', { name: '조회 미리보기' }).click();
      await q.waitForFunction(() => document.querySelector('#db-target')?.value === 'new', null, { timeout: 60000 }).catch(() => {});
      const after = await q.locator('#db-target').inputValue();
      const said = ((await q.locator('body').textContent()) ?? '').includes('새 데이터셋으로 받게 바꿨습니다');
      check(`a carried target too big to add to → a new data set, said (${before === firstDs ? 'carried' : before} → ${after} · ${said})`, before === firstDs && after === 'new' && said, { before, after, said });
    }
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 300)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
