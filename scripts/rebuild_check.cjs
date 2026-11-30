// Review S4-24: a data set made again for this version, in the 2판 frame against a real server whose data set in use
// has another engine key (a copy — the check never touches data/): the root's row says how far (stage · n / N · the time
// left · a bar) with [기다리지 않기] — no tree before it is done · the server's job list has it · the status line counts
// it and its list keeps [계산 중지…] off with why (S4-32) · [기다리지 않기] → the
// server's job goes on with nobody waiting (and cannot be stopped) · another data set answers meanwhile · [다시
// 기다리기] → followed again · done → the tree with this version's grades. Photos: dark 1920 and 1366 of the busy row.
// Exit code 0 only when every check holds.
// The other data set must be ready (opened once by this server's version) — preparations go one at a time.
// Usage: NODE_PATH=frontend/node_modules node scripts/rebuild_check.cjs <base url> <stale data set id> <other data set id> [photo dir — docs/v070_review/img]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

const [BASE, STALE, OTHER, SHOTS] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const res = [];
  const check = (name, ok, got) => res.push({ name, ok: !!ok, got });
  const errors = [];
  const t0 = Date.now();
  try {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1065 } });
    const p = await ctx.newPage();
    p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
    await p.goto(`${BASE}/?shell=v07`, { waitUntil: 'domcontentloaded' });
    const busy = p.locator('[data-testid=tree-busy]');
    await busy.waitFor({ timeout: 15000 });
    const at = (Date.now() - t0) / 1000;
    if (await p.locator('[data-testid=start]').count()) { await p.click('[data-testid=start] [data-cmd="dialog.close"]'); }
    await p.waitForFunction(() => /\d \/ \d/.test(document.querySelector('[data-testid=tree-busy]')?.textContent ?? ''), null, { timeout: 60000 });
    const say = await busy.textContent();
    check(`the root's row answers at once (${at.toFixed(1)} s) — how far: "${say}"`, at < 10 && /^이 판으로 다시 만드는 중.+ · [\d,]+ \/ [\d,]+/.test(say) && say.includes('기다리지 않기'), say);
    check('a bar of how far (progressbar 0 ~ 100)', (await busy.locator('[role=progressbar]').count()) === 1);
    check('no tree before it is done (no equipment row under the root)', (await p.locator('[role=treeitem][aria-level="2"]').count()) === 0);
    await p.waitForFunction(() => /남은 /.test(document.querySelector('[data-testid=tree-busy]')?.textContent ?? ''), null, { timeout: 60000 });
    if (SHOTS) {
      await p.mouse.move(960, 10);
      await shot(p, { path: `${SHOTS}/S4_24_d1920_rebuild.png` });
      await p.setViewportSize({ width: 1366, height: 768 }); await p.waitForTimeout(300);
      await shot(p, { path: `${SHOTS}/S4_24_d1366_rebuild.png` });
      await p.setViewportSize({ width: 1920, height: 1065 });
    }
    const jobs = await p.evaluate(async () => (await (await fetch('/api/q/jobs')).json()).jobs);
    const mine = jobs.find((j) => j.kind === 'rebuild');
    check('the server\'s job list has it (the status line reads this list) — its data set, one place waiting', mine && mine.waiters === 1 && mine.steady, jobs);
    // S4-32: the status line counts it; its list names it, [계산 중지…] off with the reason (U-46)
    await p.waitForFunction(() => /계산 [1-9]/.test(document.querySelector('[data-cmd="status.jobs"]')?.textContent ?? ''), null, { timeout: 10000 });
    const count = await p.locator('[data-cmd="status.jobs"]').textContent();
    await p.click('[data-cmd="status.jobs"]');
    const jr = p.locator('[data-testid=jobs-dialog] [data-kind=rebuild]');
    await jr.waitFor({ timeout: 5000 });
    const jname = await jr.textContent();
    const stopBtn = jr.locator('[data-cmd="jobs.stop"]');
    check(`S4-32: the status line "${count}" · its list: "${jname.slice(0, 60)}" with [계산 중지…] off and why`,
      jname.includes('데이터 세트 다시 만들기') && (await stopBtn.getAttribute('aria-disabled')) === 'true' && (await stopBtn.getAttribute('data-tip-off'))?.includes('멈출 수 없는 일'),
      { count, jname, off: await stopBtn.getAttribute('data-tip-off') });
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    // [기다리지 않기]: the work goes on with nobody waiting, and cannot be stopped
    await busy.locator('button').click(); await p.waitForTimeout(400);
    const left = await busy.textContent();
    const after = await p.evaluate(async () => (await (await fetch('/api/q/jobs')).json()).jobs.find((j) => j.kind === 'rebuild'));
    const stop = await p.evaluate(async (id) => (await fetch(`/api/q/jobs/${id}/stop`, { method: 'POST' })).status, mine.id);
    check('[기다리지 않기] — the row says so, the server\'s job goes on with nobody waiting; a stop is refused (409)',
      left.startsWith('다시 만드는 중 — 기다리지 않음일은 서버에서 계속됩니다') && left.includes('다시 기다리기') && after?.status === 'running' && after.waiters === 0 && stop === 409, { left, after, stop });
    await busy.locator('button').click();
    await p.waitForFunction(() => (document.querySelector('[data-testid=tree-busy]')?.textContent ?? '').includes('기다리지 않기') && !(document.querySelector('[data-testid=tree-busy]')?.textContent ?? '').includes('다시 기다리기'), null, { timeout: 10000 });
    check('[다시 기다리기] — followed again', true);
    // another data set answers meanwhile
    const other = await p.evaluate(async (id) => {
      const s = performance.now();
      const o = await (await fetch(`/api/q/roots/${id}/open?waiter=check`)).json();
      const t = await fetch(`/api/explorer?dataset=${id}`);
      return { o, ok: t.ok, ms: Math.round(performance.now() - s) };
    }, OTHER);
    check(`another data set (ready) answers meanwhile (${other.ms} ms)`, other.o.state === 'ready' && other.ok && other.ms < 5000, other);
    // done → the tree with this version's grades
    await p.locator('[role=treeitem][aria-level="2"]').first().waitFor({ timeout: 900000 });
    const took = (Date.now() - t0) / 1000;
    const key = await p.evaluate(async (id) => (await (await fetch('/api/datasets')).json()).find((d) => d.id === id), STALE);
    check(`done (${took.toFixed(0)} s) → the tree is read; the busy row is gone`, (await busy.count()) === 0 && (await p.locator('[role=treeitem][aria-level="2"]').count()) > 0, key);
    await p.locator('[role=treeitem][aria-level="2"]').first().locator('.core-fold').click(); await p.waitForTimeout(300);
    await p.locator('[role=treeitem][aria-level="3"]').first().locator('.core-fold').click(); await p.waitForTimeout(300);
    const marks = await p.locator('[role=treeitem][aria-level="4"] .core-row-mark').allTextContents();
    check('the rolls carry grades (this version\'s values)', marks.length > 0 && marks.some((m) => /[A-E]/.test(m)), marks.slice(0, 8));
    check('no page error', errors.length === 0, errors);
  } catch (e) { check('the script ran to the last step', false, String(e).split('\n')[0]); }
  await b.close();
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got).slice(0, 400)}`}`);
  process.exit(res.every((r) => r.ok) ? 0 : 1);
})();
