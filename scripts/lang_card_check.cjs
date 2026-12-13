// U-184 (검토 S7-94c · 94d): the language switch and the field's word file — 보기 › English · 中文 · 한국어 (the page opened again ·
// the choice kept after a reload) · the field cards in that language (a key not given there: Korean) · the field's terms.json laid
// over (the server's config folder — a scratch one for this check) · pictures per language and width (VIEW). The x16 scratch: SCX16 · SCX17.
// Usage: [VIEW=1366x768] [FIELD='Check on site'] node scripts/lang_card_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { plateOff } = require('./lib/plateOff.cjs');
const W = require('./lib/win.cjs');
const { shot } = require('./shot_guard.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const [VW, VH] = (process.env.VIEW || '1920x1065').split('x').map(Number), FIELD = process.env.FIELD || 'Check on site';
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail)}`); };
// (rc7 ②: the scene copy's SCX16 is FP3 turned 180° — the turn card's head in each language (words: 검토 S7-153a terms_work))
// (12/13: the words as the term table of U-199 (12/12) has them — the reviewer's en · zh-CN table)
const WANT = { en: { flip: 'SCX16 · FP3 · installed turned 180°', shake: 'SCX17 · FP3 large jitter in 1 / 3 rolls', check: FIELD },
  'zh-CN': { flip: 'SCX16 · FP3 · 安装旋转了 180°', shake: 'SCX17 · FP3 在 1 / 3 个卷中抖动大', check: '需确认' }, ko: { flip: 'SCX16 · FP3 · 180° 돌아가 설치', shake: 'SCX17 · FP3 롤 1 / 3 에서 흔들림 큼', check: '확인 필요' } };
const CMD = { en: 'baro.lang.en', 'zh-CN': 'baro.lang.zh', ko: 'baro.lang.ko' };
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  require('./lib/onePagesOff.cjs').oldPagesFor(b); // (S8-1: this check reads the old body — the one pages off)
  const p = await (await b.newContext({ viewport: { width: VW, height: VH } })).newPage(); await plateOff(p); // (the old card's lines)
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  const open = async (eq) => {
    await W.closeAll(p);
    await p.locator('input.core-input').first().fill(eq); // (the explorer's filter — by its place: its words follow the language since U-199) await p.waitForTimeout(800);
    await p.locator('[role=treeitem][aria-level="2"]').first().click(); await p.waitForTimeout(400);
    await p.click('.core-ribbon-tabs [data-tab="tab.cause"]'); await p.waitForTimeout(200); await p.locator('.core-ribbon [data-cmd="open.causean"]').first().click();
    await p.getByTestId('cause-tab-camera').first().waitFor({ timeout: 120000 }); await p.getByTestId('cause-tab-camera').first().click(); await p.waitForTimeout(2500);
  };
  try {
    await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1200);
    if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
    for (const l of ['en', 'zh-CN', 'ko']) {
      await p.click('.core-ribbon-tabs [data-tab="tab.view"]'); await p.waitForTimeout(200);
      await Promise.all([p.waitForEvent('load'), p.locator(`.core-ribbon [data-cmd="${CMD[l]}"]`).first().click()]); await p.waitForTimeout(1500);
      if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
      await open('SCX16');
      const flip = (await p.getByTestId('cause-card-turn-title').first().innerText().catch(() => '')).trim(), chk = (await p.getByTestId('cause-card-check').first().innerText().catch(() => '')).trim();
      const kept = await p.evaluate(() => { try { return localStorage.getItem('core.lang'); } catch { return null; } });
      if (OUT) { await p.getByTestId('cause-card-turn').first().scrollIntoViewIfNeeded(); await p.locator('[data-testid=say-line]').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {}); await shot(p.getByTestId('cause-card-turn').first(), { path: `${OUT}/U184_card_flip_${l}_d${VW}.png` }); }
      await open('SCX17');
      const shake = (await p.getByTestId('cause-card-shake-title').first().innerText().catch(() => '')).trim();
      if (OUT) { await p.getByTestId('cause-card-shake').first().scrollIntoViewIfNeeded(); await shot(p.getByTestId('cause-card-shake').first(), { path: `${OUT}/U184_card_shake_${l}_d${VW}.png` }); }
      check(`${l}: "${flip}" · "${chk}" · "${shake}" · kept ${kept}`, flip === WANT[l].flip && chk === WANT[l].check && shake === WANT[l].shake && kept === l, { flip, chk, shake, kept });
    }
  } catch (e) { errors.push(`the script stopped: ${String(e).split('\n').slice(0, 3).join(' | ')}`); }
  await b.close();
  console.log(`page errors: ${errors.length}`); errors.slice(0, 3).forEach((e) => console.log('  ' + e));
  process.exit(res.length === 3 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
