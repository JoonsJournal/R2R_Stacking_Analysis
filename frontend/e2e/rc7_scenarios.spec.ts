// RC7 묶음 7 (docs/RC7_SCENARIOS.md): what the scenarios found, kept as checks. File fixture (E2E).
import { expect, test } from '@playwright/test';

test('S-A1 · B8: arriving on a tab by the address (② "롤 보기로 비교" = 마진·Grade), then FP 연속 차트 and a point there — the tab stays', async ({ page }) => {
  await page.goto('/roll/E2E?tab=margin');
  await expect(page.getByTestId('tab-margin')).toHaveAttribute('aria-selected', 'true', { timeout: 30000 });
  await page.getByTestId('tab-fprun').click();
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.4, b.y + b.height / 2);
  await expect(page).toHaveURL(/sel=/);
  await expect(page).not.toHaveURL(/tab=margin/); // (before: the selection put the arrival address's tab back)
  await expect(page.getByTestId('tab-fprun')).toHaveAttribute('aria-selected', 'true');
});

test('S-A1 · B9: a double click on the run chart opens ④ at the layer its click showed (zoomed out: a pixel holds several layers)', async ({ page }) => {
  await page.goto('/roll/E2E');
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  for (const f of [0.23, 0.42, 0.61, 0.87]) {
    await page.mouse.click(b.x + b.width * f, b.y + b.height / 2);
    const want = /(\d+)층/.exec(await page.getByTestId('fprun-point').innerText())![1];
    await page.mouse.dblclick(b.x + b.width * f, b.y + b.height / 2);
    await expect(page).toHaveURL(new RegExp(`/bar/.*[?&]layer=${want}(&|$)`));
    await page.goBack();
    await expect(cv).toBeVisible({ timeout: 30000 });
  }
});

test('S-A2 · B11: 홀수층 / 짝수층 zoomed out (a column holds several layers) — a click chooses a layer of that parity, ④ opens it', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 }); // (the fixture roll is thinned only this narrow — two layers a column)
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-step', '2', { timeout: 30000 });
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  for (const [btn, word] of [['홀수층', '홀'], ['짝수층', '짝']] as const) {
    await page.getByTestId('fprun').getByRole('button', { name: btn, exact: true }).click();
    await cv.scrollIntoViewIfNeeded();
    const b = (await cv.boundingBox())!;
    for (const f of [0.17, 0.33, 0.52, 0.71, 0.9]) {
      await page.mouse.click(b.x + b.width * f, b.y + b.height / 2);
      await expect(page.getByTestId('fprun-point')).toContainText(`(${word})`);
    }
  }
  const want = /(\d+)층/.exec(await page.getByTestId('fprun-point').innerText())![1];
  await page.getByTestId('fprun-point-open').click();
  await expect(page).toHaveURL(new RegExp(`[?&]layer=${want}(&|$)`));
});

test('S-C2 · B14: a point chosen in a separate window, that window closed — a window opened again shows the same point', async ({ page, context }) => {
  test.setTimeout(120_000);
  const pointOf = async (p: import('@playwright/test').Page) => (/(Bar\d+)[^\d]*(\d+)층/.exec(await p.getByTestId('fprun-point').innerText().catch(() => '')) ?? []).slice(1).join(':');
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await aw.waitForURL(/\/roll-anim\?/);
  const q = new URL(aw.url()).search; await aw.close(); // (the address of ③'s rolls)
  const w = await context.newPage();
  await w.goto(`/roll-fp${q}`);
  const cv = w.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  await w.mouse.click(b.x + b.width * 0.6, b.y + b.height / 2);
  const want = await pointOf(w);
  expect(want).not.toBe('');
  await expect.poll(() => pointOf(page), { timeout: 5000 }).toBe(want);
  await w.close();
  const w2 = await context.newPage();
  await w2.goto(`/roll-fp${q}`);
  await expect.poll(() => pointOf(w2), { timeout: 30000 }).toBe(want); // (before: only the window that made a choice told a new one)
});

test('S-C3 · B15: 🔗 off in a separate window — ③ changing its rolls does not reach it; 🔗 on again — it catches up', async ({ page, context }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E?rolls=R1,R2'); // (the fixture's two rolls — scripts/e2e_fixture.py)
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await aw.waitForURL(/\/roll-anim\?/);
  const q = new URL(aw.url()).searchParams; await aw.close();
  const all = q.get('rolls')!, one = all.split(',')[0];
  expect(all.split(',').length).toBe(2);
  const w = await context.newPage();
  await w.goto(`/roll-fp?${q}`);
  await expect(w.getByTestId('fprun-detached')).toHaveAttribute('data-rolls', all, { timeout: 30000 });
  await w.getByTestId('link-on').click();
  await expect(w.getByTestId('link-on')).toHaveAttribute('aria-pressed', 'false');
  const u = new URL(page.url()); u.searchParams.set('rolls', one);
  await page.goto(u.toString());
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(2000);
  await expect(w.getByTestId('fprun-detached')).toHaveAttribute('data-rolls', all); // (before: it followed ③'s rolls with 🔗 off)
  await w.getByTestId('link-on').click();
  await expect(w.getByTestId('fprun-detached')).toHaveAttribute('data-rolls', one, { timeout: 10000 });
});

test('S-G3: the FP run window at an address whose roll has no bar here says so (not an empty chart)', async ({ page }) => {
  await page.goto('/roll-fp?eq=E2E&rolls=NOPE&product=P1');
  await expect(page.getByTestId('fprun-empty')).toContainText('NOPE', { timeout: 30000 });
  await expect(page.locator('[data-testid="fprun-marks"]')).toHaveCount(0);
});

test('T-3a · B17: the layer heatmap in 홀수층 / 짝수층 (a row = every other layer) — a click high in the bar chooses that layer and draws it', async ({ page }) => {
  await page.goto('/roll/E2E?tab=layers');
  const c = page.locator('[data-testid="layer-heatmaps"] canvas[style*="touch-action: none"]').first();
  await expect(c).toBeVisible({ timeout: 30000 });
  for (const [btn, rem] of [['홀수층', 1], ['짝수층', 0]] as const) {
    await page.getByTestId('layer-heatmaps').getByRole('button', { name: btn, exact: true }).first().click();
    await expect(page.getByTestId('lh-panel').first()).not.toHaveAttribute('data-first', '');
    await c.scrollIntoViewIfNeeded();
    const b = (await c.boundingBox())!;
    for (const f of [0.1, 0.3, 0.8]) {
      await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * f);
      await page.mouse.click(b.x + b.width * 0.4, b.y + b.height * f);
      await expect(c).toHaveAttribute('data-sel-layer', /^\d+$/); // (before: above the middle row nothing was drawn — layer numbers read as rows)
      expect(Number(await c.getAttribute('data-sel-layer')) % 2).toBe(rem);
    }
  }
});

test('T-3a · B18: zoomed out, a click on a thinned dot (a column\'s min or max) chooses the layer of that value', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 900 }); // (the fixture roll is thinned only this narrow)
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-step', '2', { timeout: 30000 });
  const cv = page.getByTestId('fprun-chart').first().locator('canvas').first();
  await cv.scrollIntoViewIfNeeded();
  await expect(cv).toHaveAttribute('data-top-dot', /^[\d.]+,[\d.]+,\d+$/);
  const [x, y, at] = (await cv.getAttribute('data-top-dot'))!.split(',').map(Number);
  const b = (await cv.boundingBox())!;
  await page.mouse.click(b.x + x, b.y + y);
  await expect(page.getByTestId('fprun-point')).toContainText(`${at % 100000}층`); // (before: the column's first layer of that parity)
});

test('T-4 · B22: Esc while dragging on a chart drops the drag — letting go afterwards makes no span', async ({ page }) => {
  await page.goto('/roll/E2E');
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!, y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.3, y); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.6, y, { steps: 6 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-sel', ''); // (before: the span was made on letting go)
  await page.mouse.move(b.x + b.width * 0.3, y); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.6, y, { steps: 6 }); await page.mouse.up();
  await expect(page.getByTestId('fprun')).not.toHaveAttribute('data-sel', ''); // (a drag without Esc still makes one)
});

test('무작위 101 · B23: an even layer chosen, then 홀수층 — the point moves to the odd neighbour in ③ and the separate window alike', async ({ page, context }) => {
  test.setTimeout(120_000);
  const pointOf = async (p: import('@playwright/test').Page) => (/(Bar\d+)[^\d]*(\d+)층/.exec(await p.getByTestId('fprun-point').innerText().catch(() => '')) ?? []).slice(1).join(':');
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await aw.waitForURL(/\/roll-anim\?/);
  const q = new URL(aw.url()).search; await aw.close();
  const w = await context.newPage(); await w.goto(`/roll-fp${q}`);
  await expect(w.locator('[data-testid="fprun-marks"]').first()).toBeVisible({ timeout: 30000 });
  const cv = page.locator('[data-testid="fprun-marks"]').first(); await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  let even = '';
  for (const f of [0.2, 0.31, 0.43, 0.57, 0.68, 0.79]) {
    await page.mouse.click(b.x + b.width * f, b.y + b.height / 2);
    const p = await pointOf(page);
    if (p && Number(p.split(':')[1]) % 2 === 0) { even = p; break; }
  }
  expect(even).not.toBe('');
  await page.getByTestId('fprun').getByRole('button', { name: '홀수층', exact: true }).first().click();
  const [bar, layer] = even.split(':');
  const want = `${bar}:${Number(layer) - 1}`;
  await expect.poll(() => pointOf(page), { timeout: 5000 }).toBe(want);
  await expect.poll(() => pointOf(w), { timeout: 5000 }).toBe(want);
});

test('무작위 102 · B24: a bar\'s first layer chosen in another window — ③ thinned (a column may begin in the bar before) names the same bar', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext();
  const pointOf = async (p: import('@playwright/test').Page) => (/(Bar\d+)[^\d]*(\d+)층/.exec(await p.getByTestId('fprun-point').innerText().catch(() => '')) ?? []).slice(1).join(':');
  const page = await ctx.newPage();
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-step', '2', { timeout: 30000 });
  const [aw] = await Promise.all([ctx.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await aw.waitForURL(/\/roll-anim\?/);
  const q = new URL(aw.url()).search; await aw.close();
  const w = await ctx.newPage(); await w.setViewportSize({ width: 1600, height: 900 }); await w.goto(`/roll-fp${q}`);
  const wc = w.getByTestId('fprun-chart').first().locator('canvas').first();
  await expect(wc).toBeVisible({ timeout: 30000 });
  await wc.scrollIntoViewIfNeeded();
  const bb = (await wc.boundingBox())!;
  const starts = (JSON.parse((await wc.getAttribute('data-bar-x'))!) as [string, number][]).slice(1);
  for (const [, x] of starts) {
    await w.mouse.click(bb.x + x + 1, bb.y + bb.height / 2);
    const want = await pointOf(w);
    await expect.poll(() => pointOf(page), { timeout: 5000 }).toBe(want); // (before: the bar of the column's first layer)
  }
  await ctx.close();
});

test('T-2 · B25: ② 품질 보고서 xlsx on a big dataset (about 4 s) — after 1 s "만드는 중", after 3 s [취소] that ends it', async ({ page }) => {
  // (RC8 묶음 C: the file is a server job now — its start is the slow request)
  await page.route(/reports\/quality\.xlsx|jobs\/xlsx\/quality/, async (r) => { await new Promise((ok) => setTimeout(ok, 6000)); await r.fulfill({ status: 200, body: 'x', contentType: 'application/octet-stream' }).catch(() => {}); });
  await page.goto('/equipment');
  const btn = page.getByTestId('quality-report');
  await btn.click();
  await expect(btn).toContainText('만드는 중', { timeout: 2500 }); // (before: nothing for the whole wait)
  await page.getByTestId('quality-report-cancel').click({ timeout: 4000 });
  await expect(btn).toHaveText('품질 보고서 xlsx', { timeout: 2000 });
});

test('S-B6 · B28: a roll split by hand renames the rolls after it — the chosen rolls follow their bars; undone, back', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/roll/E2E?rolls=R1,R2&tab=fprun');
  const mx = page.getByTestId('mx-main');
  await expect(mx).toBeVisible({ timeout: 30000 });
  const ds = new URL(page.url()).searchParams.get('dataset') ?? (await (await page.request.get('/api/datasets')).json()).find((d: { default?: boolean }) => d.default)?.id;
  const overrides = async () => ((await (await page.request.get(`/api/equipments/E2E/matrix${ds ? `?dataset=${ds}` : ''}`)).json()).overrides ?? []).map((o: { uid: string }) => o.uid) as string[];
  const had = new Set(await overrides());
  try {
    await page.getByRole('button', { name: '롤 분할/병합…' }).click();
    await mx.scrollIntoViewIfNeeded();
    const b = (await mx.boundingBox())!;
    const before = await (await page.request.get(`/api/equipments/E2E/bars${ds ? `?dataset=${ds}` : ''}`)).json();
    const nRolls = new Set(before.bars.map((x: { roll_id: string }) => x.roll_id)).size;
    await page.mouse.click(b.x + b.width * 0.42, b.y + 10); // (R1, a bar in its middle: a new roll starts there)
    await page.getByRole('dialog').getByRole('button', { name: '적용', exact: true }).click();
    await expect.poll(async () => (new URL(page.url()).searchParams.get('rolls') ?? '').split(',').length, { timeout: 20000 }).toBe(3); // (before: R1,R2 — the last bars fell out)
    const after = await (await page.request.get(`/api/equipments/E2E/bars${ds ? `?dataset=${ds}` : ''}`)).json();
    expect(new Set(after.bars.map((x: { roll_id: string }) => x.roll_id)).size).toBe(nRolls + 1);
    await page.locator('.mx-edit table').getByRole('button', { name: '취소', exact: true }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: '적용', exact: true }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get('rolls'), { timeout: 20000 }).toBe('R1,R2');
  } finally {
    // (only this test's split: a reset would also drop the dataset's own stop rule)
    if (ds) for (const u of await overrides()) if (!had.has(u)) await page.request.post(`/api/datasets/${ds}/rolls`, { data: { undo: u } });
  }
});

test('T-4g · B29: ← → and ⌘ + → move the chosen point as a click does — the parity\'s layer of a thinned column, the separate window follows', async ({ page, context }) => {
  test.setTimeout(120_000);
  const pointOf = async (p: import('@playwright/test').Page) => (/(Bar\d+)[^\d]*(\d+)층/.exec(await p.getByTestId('fprun-point').innerText().catch(() => '')) ?? []).slice(1).join(':');
  await page.setViewportSize({ width: 600, height: 900 }); // (thinned: two layers a column)
  await page.goto('/roll/E2E?tab=fprun');
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-step', '2', { timeout: 30000 });
  const w = await context.newPage();
  await w.goto('/roll-fp?eq=E2E');
  await expect(w.locator('[data-testid="fprun-marks"]').first()).toBeVisible({ timeout: 30000 });
  await page.bringToFront();
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  for (const [btn, odd] of [['홀수층', 1], ['짝수층', 0]] as const) {
    await page.getByTestId('fprun').getByRole('button', { name: btn, exact: true }).click();
    await cv.scrollIntoViewIfNeeded();
    const b = (await cv.boundingBox())!;
    await page.mouse.click(b.x + b.width * 0.3, b.y + b.height / 2);
    for (const k of ['ArrowRight', 'ArrowRight', 'ArrowLeft', `${process.platform === 'darwin' ? 'Meta' : 'Control'}+ArrowRight`, 'ArrowRight']) {
      const before = await pointOf(page);
      await page.mouse.move(b.x + b.width * 0.5, b.y + b.height / 2);
      await page.keyboard.press(k);
      await expect.poll(() => pointOf(page), { timeout: 5000 }).not.toBe(before);
      const now = await pointOf(page);
      expect(+now.split(':')[1] % 2, `${btn} ${k} → ${now}`).toBe(odd); // (before: the column's own layer — the other parity)
      await expect.poll(() => pointOf(w), { timeout: 5000 }).toBe(now); // (before: the separate window stayed at the click)
    }
  }
});

test('T-3c · B30: a span on a thinned chart — its ends are layers of the parity shown, and the separate window shows the same span', async ({ page, context }) => {
  test.setTimeout(120_000);
  const chip = async (p: import('@playwright/test').Page) => ((await p.getByTestId('fprun-chip-sel').innerText().catch(() => '')).split('\n')[0].match(/선택: ([^·]*· )?(.*?층(?: ~ .*?층)?)/)?.[0] ?? '').replace(/\s+/g, ' ');
  await page.setViewportSize({ width: 600, height: 900 }); // (thinned: two layers a column)
  await page.goto('/roll/E2E?tab=fprun');
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-step', '2', { timeout: 30000 });
  const w = await context.newPage();
  await w.setViewportSize({ width: 1400, height: 900 }); // (another width: other columns)
  await w.goto('/roll-fp?eq=E2E');
  await expect(w.locator('[data-testid="fprun-marks"]').first()).toBeVisible({ timeout: 30000 });
  await page.bringToFront();
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  for (const [btn, odd] of [['홀수층', 1], ['짝수층', 0]] as const) {
    await page.getByTestId('fprun').getByRole('button', { name: btn, exact: true }).click();
    await cv.scrollIntoViewIfNeeded();
    const b = (await cv.boundingBox())!;
    for (const [f0, f1] of [[0.31, 0.36], [0.2, 0.75]]) {
      await page.mouse.move(b.x + b.width * f0, b.y + b.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width * f1, b.y + b.height / 2, { steps: 6 });
      await page.mouse.up();
      await expect(page.getByTestId('fprun-chip-sel')).toBeVisible();
      const mine = await chip(page);
      const ls = [...mine.matchAll(/(\d+)(?:~(\d+))?층/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean).map(Number);
      expect(ls.length, mine).toBe(2);
      for (const l of ls) expect(l % 2, `${btn} ${mine}`).toBe(odd); // (before: the column's first layer, either parity)
      await expect.poll(() => chip(w), { timeout: 5000 }).toBe(mine); // (before: each window's own columns — or the whole bars)
    }
  }
});

test('무작위 1201 · B31: the animation holding a span — a bar chosen elsewhere outside it (④) is where it goes, nothing sent back', async ({ page, context }) => {
  // (RC8 U-7: while a span is chosen a click on the run chart outside it chooses nothing — the choice outside comes from
  // another view: ④ on another bar. The same bar before the span cannot be chosen while the span stands, and letting go of
  // the span lets the animation's go too)
  test.setTimeout(120_000);
  const pointOf = async (p: import('@playwright/test').Page) => (/(Bar\d+)[^\d]*(\d+)층/.exec(await p.getByTestId('fprun-point').innerText().catch(() => '')) ?? []).slice(1).join(':');
  const animOf = async (p: import('@playwright/test').Page) => (/^(\S+) · (\d+)층/.exec((await p.getByTestId('anim-pos').textContent()) ?? '') ?? []).slice(1).join(':');
  await page.addInitScript(() => { try { localStorage.setItem('r2r.roll.tab', 'fprun'); } catch { /* none */ } });
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('fprun-anim')).toBeVisible({ timeout: 30000 });
  const [aw] = await Promise.all([context.waitForEvent('page'), page.getByTestId('fprun-anim').click()]);
  await expect(aw.getByTestId('anim')).toHaveAttribute('data-state', 'stopped', { timeout: 30000 });
  await page.bringToFront();
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.1, b.y + b.height / 2); // (a bar outside the span to come: its uid for ④)
  await expect(page.locator('[data-testid="fprun-head"]').first()).toHaveAttribute('data-sel-uid', /\|/);
  const other = (await page.locator('[data-testid="fprun-head"]').first().getAttribute('data-sel-uid'))!;
  await page.mouse.move(b.x + b.width * 0.43, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * 0.47, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(aw.getByTestId('anim-span')).toBeVisible({ timeout: 5000 });
  const b4 = await context.newPage();
  await b4.goto(`/bar/u/${encodeURIComponent(other)}?layer=20`);
  await expect(b4.getByTestId('bar-sel-layer')).toHaveAttribute('data-layer', '20', { timeout: 30000 });
  await b4.mouse.click(5, 300);
  await b4.keyboard.press('ArrowUp'); // (④'s own choice: layer 21 of that bar)
  const want = `${other.split('|')[3]}:21`;
  await expect.poll(() => animOf(aw), { timeout: 5000 }).toBe(want); // (before: the span's first layer)
  await expect.poll(() => pointOf(page), { timeout: 5000 }).toBe(want);
  await page.waitForTimeout(800);
  expect(await pointOf(page)).toBe(want); // (before: the roll's first layer came back as the choice)
  expect(await animOf(aw)).toBe(want);
});

test('T-3e · B32: 두 칸 on a thinned chart — a click in the odd lane chooses an odd layer, in the even lane an even one; ← → keep the lane', async ({ page }) => {
  const layerNow = async () => Number(/(\d+)층/.exec(await page.getByTestId('fprun-point').innerText())?.[1]);
  await page.setViewportSize({ width: 600, height: 900 }); // (thinned: two layers a column)
  await page.goto('/roll/E2E?tab=fprun');
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-step', '2', { timeout: 30000 });
  await page.getByTestId('fprun').getByRole('button', { name: '두 칸', exact: true }).click();
  for (const [lane, odd] of [['odd', 1], ['even', 0]] as const) {
    const cv = page.locator(`[data-lane="${lane}"] [data-testid="fprun-marks"]`).first();
    await cv.scrollIntoViewIfNeeded();
    const b = (await cv.boundingBox())!;
    for (const f of [0.17, 0.33, 0.52, 0.71]) {
      await page.mouse.click(b.x + b.width * f, b.y + b.height / 2);
      await expect.poll(layerNow).toBeGreaterThan(0);
      expect((await layerNow()) % 2, `${lane} lane at ${f}`).toBe(odd); // (before: the column's first layer, either parity)
    }
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowRight']) {
      const before = await layerNow();
      await page.keyboard.press(k);
      await expect.poll(layerNow).not.toBe(before);
      expect((await layerNow()) % 2, `${lane} lane ${k}`).toBe(odd);
    }
  }
});

test('무작위 1501 · B33: 이어 보기 1~20층 holding a layer past 20 (chosen in ④) — a parity change keeps that layer, not the column\'s', async ({ page, context }) => {
  test.setTimeout(120_000);
  const pointOf = async (p: import('@playwright/test').Page) => (/(Bar\d+)[^\d]*(\d+)층/.exec(await p.getByTestId('fprun-point').innerText().catch(() => '')) ?? []).slice(1).join(':');
  await page.goto('/roll/E2E?tab=fprun');
  const cv = page.locator('[data-testid="fprun-marks"]').first();
  await expect(cv).toBeVisible({ timeout: 30000 });
  await cv.scrollIntoViewIfNeeded();
  const b = (await cv.boundingBox())!;
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height / 2);
  await expect.poll(() => pointOf(page)).not.toBe('');
  await expect(page.locator('[data-testid="fprun-head"]').first()).toHaveAttribute('data-sel-uid', /\|/);
  const uid = (await page.locator('[data-testid="fprun-head"]').first().getAttribute('data-sel-uid'))!;
  await page.getByTestId('fprun').getByRole('button', { name: 'Datum 1~20층' }).click();
  await expect(page.getByTestId('fprun')).toHaveAttribute('data-step', '1');
  const b4 = await context.newPage();
  await b4.goto(`/bar/u/${encodeURIComponent(uid)}?layer=40`);
  await expect(b4.getByTestId('bar-sel-layer')).toHaveAttribute('data-layer', '40', { timeout: 30000 });
  await b4.mouse.click(5, 300);
  await b4.keyboard.press('ArrowUp'); // (a choice made in ④: 41)
  await expect.poll(async () => b4.getByTestId('bar-sel-layer').getAttribute('data-layer')).toBe('41');
  await expect.poll(() => pointOf(page)).toMatch(/:41$/);
  await page.bringToFront();
  await page.getByTestId('fprun').getByRole('button', { name: '홀수층', exact: true }).click();
  await expect.poll(() => pointOf(page)).toMatch(/:41$/); // (before: the stitched column's layer, ≤ 20)
  await page.getByTestId('fprun').getByRole('button', { name: '짝수층', exact: true }).click();
  await expect.poll(() => pointOf(page)).toMatch(/:40$/); // (the hidden 41 → the layer below, as B23)
});

test('검토 R5-1 · R5-2: an answer the browser cannot read (NaN) is said in words — the panel and the diagnosis line, not "계산 중" for ever', async ({ page }) => {
  test.setTimeout(120_000);
  const nan = (route: import('@playwright/test').Route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"D0":{"Tx":NaN},"value":NaN}' });
  await page.route('**/api/equipments/E2E/matrix**', nan);
  await page.goto('/roll/E2E');
  await expect(page.getByTestId('load-error').first()).toContainText('서버의 답을 읽을 수 없음', { timeout: 30000 });
  await expect(page.getByTestId('load-error').first()).not.toContainText('Unexpected token');
  await expect(page.getByTestId('load-error').first()).not.toContainText('NaN');
  await page.unroute('**/api/equipments/E2E/matrix**');
  await page.route('**/api/equipments/E2E/roll-diagnosis**', nan);
  await page.goto('/roll/E2E?tab=fprun');
  const line = page.getByTestId('fprun-diag');
  await expect(line).toHaveAttribute('data-state', 'failed', { timeout: 30000 }); // (before: "진단 계산 중…" and nothing more)
  await expect(page.getByTestId('fprun-diag-err')).toContainText('서버의 답을 읽을 수 없음');
  await page.unroute('**/api/equipments/E2E/roll-diagnosis**');
  await page.getByTestId('fprun-diag-retry').click();
  await expect(page.getByTestId('fprun-diag-verdict')).toBeVisible({ timeout: 30000 });
});
