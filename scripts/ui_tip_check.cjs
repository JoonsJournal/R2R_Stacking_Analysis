// The frame's tooltip on the mock-up (docs/v070/ui/UI_06 8장): headless Chrome. Exit code 0 only when every check
// holds. Usage: NODE_PATH=frontend/node_modules node scripts/ui_tip_check.cjs <mock url> [shot dir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs'); // (S7-50 §3: no kept-out data set name in a picture)

(async () => {
  const url = process.argv[2];
  const shots = process.argv[3];
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  const p = await (await b.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  await p.goto(url, { waitUntil: 'networkidle' }); // the mock-up: core's frame with the invented process (core/testkit/app)
  await p.waitForTimeout(600);
  const results = [];
  const check = (name, ok, got) => results.push({ name, ok: !!ok, got });
  const tipText = () => p.evaluate(() => document.querySelector('.core-tip')?.innerText ?? null);
  const off = p.locator('.core-rbtn[data-cmd="open.scatter"]'); // a kind off with its reason (U-46)
  const fit = p.locator('.core-rbtn[data-cmd="cmd.detail"]'); // a frame command with a shortcut (on the 보기 tab)

  // 1. no browser title anywhere in the frame
  check('no title attribute in the frame', (await p.evaluate(() => document.querySelectorAll('.core-title [title], .core-ribbon [title], .core-win [title], .core-status [title]').length)) === 0);
  // 2. the off button is reachable: aria-disabled, not disabled, in the focus order
  check('off button: aria-disabled, not disabled', await off.evaluate((e) => e.getAttribute('aria-disabled') === 'true' && !e.hasAttribute('disabled')));
  // 3. hover: nothing at 0.3 s, the tooltip at 0.6 s with the reason
  await off.hover();
  await p.waitForTimeout(300);
  check('not yet at 0.3 s', (await tipText()) === null);
  await p.waitForTimeout(350);
  const t1 = await tipText();
  check('at 0.65 s: name · reason · meaning', t1 && t1.includes('흩어 봄') && t1.includes('상자 2개 이상 선택 — 지금 1개') && t1.includes('두 축'), t1);
  if (shots) await shot(p, { path: `${shots}/S3_8_tip_off.png`, clip: { x: 0, y: 30, width: 520, height: 200 } });
  // 4. a tooltip with a reason stays past 5 s
  await p.waitForTimeout(5200);
  check('with a reason: still there after 5 s', (await tipText()) !== null);
  // 5. pressing the off button does nothing (no window opens)
  const before = await p.evaluate(() => document.querySelectorAll('.core-win:not(.core-win-empty)').length);
  await off.click({ force: true }); // (Playwright reads aria-disabled as not enabled — the press is made anyway)
  check('off button press does nothing', (await p.evaluate(() => document.querySelectorAll('.core-win:not(.core-win-empty)').length)) === before);
  // 6. any key closes it (and the page still gets the key)
  await p.mouse.move(700, 600);
  await p.click('.core-ribbon-tabs [role=tab] >> text=보기'); await p.waitForTimeout(300);
  await fit.hover();
  await p.waitForTimeout(650);
  const t2 = await tipText();
  check('shortcut in the name line', t2 && t2.includes('상세 창') && t2.includes('(Ctrl + .)'), t2);
  await p.keyboard.press('Shift');
  await p.waitForTimeout(50);
  check('a key closes it', (await tipText()) === null);
  // 7. without a reason it goes after 5 s
  await p.mouse.move(700, 600);
  await fit.hover();
  await p.waitForTimeout(650 + 5100);
  check('without a reason: gone after 5 s', (await tipText()) === null);
  // 8. the keyboard: Tab onto the off button shows the reason
  await p.mouse.move(700, 600);
  await p.evaluate(() => (document.activeElement)?.blur?.());
  await p.click('.core-ribbon-tabs [role=tab] >> text=홈'); await p.waitForTimeout(300);
  await p.locator('.core-rbtn[data-cmd="open.table"]').focus();
  await p.keyboard.press('Tab');
  await p.waitForTimeout(650);
  const t3 = await tipText();
  check('focus by keyboard shows the reason', t3 && t3.includes('지금 1개'), { focused: await p.evaluate(() => document.activeElement?.getAttribute('data-cmd')), t3 });
  await b.close();
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.ok ? '' : ` — ${JSON.stringify(r.got)}`}`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
