// rc8 S8-2a 판 11 (switch '결론 한 장' — off at first): the conclusion window as one page — the roll's first bar (the big copy:
// first equipment · first model · first roll) → the head · the grade chain band (a cell a layer) · the three panels · the chain ·
// the foot · then PageDown until a bar whose grade changes (the head 'A → B' · the band's line) · [자세히 ▸] → the old list ·
// page errors 0 · pictures (OUT: S8_g11_{first,change}_{dark_1920,light_1366}).
// Usage: node scripts/g11_check.cjs <base> [outDir]
const { chromium } = require('playwright');
const { shot } = require('./shot_guard.cjs');
const { rollToBars } = require('./lib/pickBars.cjs');
const BASE = process.argv[2], OUT = process.argv[3];
const res = [], errors = [];
const check = (name, ok, detail) => { res.push({ name, ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' — ' + JSON.stringify(detail).slice(0, 400)}`); };
async function open(b, th, vw) {
  const p = await (await b.newContext({ viewport: { width: vw, height: 1200 }, colorScheme: th })).newPage();
  p.on('pageerror', (x) => errors.push(String(x).slice(0, 200)));
  await p.addInitScript(() => { try { localStorage.setItem('anda.baro.cardPlate.concl', '1'); } catch { /* */ } });
  await p.goto(`${BASE}/?shell=v07&unfinished=1`, { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  if (await p.locator('[data-testid=start]').count()) await p.click('[data-testid=start] [data-cmd="dialog.close"]');
  if (th === 'light') { await p.locator('[data-cmd=theme]').first().click(); await p.waitForTimeout(500); }
  const row = (l, n) => p.locator(`[role=treeitem][aria-level="${l}"]`).nth(n);
  await row(2, 0).locator('.core-fold').click(); await p.waitForTimeout(500); await row(3, 0).locator('.core-fold').click(); await p.waitForTimeout(500);
  await row(4, 0).click(); await p.waitForTimeout(300); await rollToBars(p);
  await p.click('.core-ribbon-tabs [data-tab="tab.bar"]'); await p.click('.core-ribbon [data-cmd="open.barconcl"]');
  return p;
}
const facts = (c) => c.evaluate((el) => ({ uid: el.dataset.uid, grade: el.querySelector('[data-testid=g11-grade]')?.textContent ?? '', cells: Number(el.querySelector('[data-testid=g11-band-svg]')?.getAttribute('data-n') ?? 0),
  panels: ['g11-usual-p', 'g11-used', 'g11-place', 'g11-chain', 'g11-foot'].map((t) => el.querySelectorAll(`[data-testid=${t}]`).length).join(''), roll: el.querySelector('[data-testid=g11-roll]')?.getAttribute('data-n') ?? null }));
(async () => {
  const b = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const [th, vw] of [['dark', 1920], ['light', 1366]]) {
      const p = await open(b, th, vw); const c = p.getByTestId('g11').first(); await c.waitFor({ timeout: 120000 });
      await p.waitForFunction(() => !!document.querySelector('[data-testid=g11-band-svg], [data-testid=g11-band-none]') && !!document.querySelector('[data-testid=g11-roll], [data-testid=g11-place] .muted'), null, { timeout: 180000 }); await p.waitForTimeout(1500);
      const sayText = await p.locator('#say-line, [data-testid=say-line]').first().innerText().catch(() => '');
      if (sayText) console.log(`  (the frame's message line before the picture: "${sayText.replace(/\s+/g, ' ').slice(0, 60)}" — waited for it to go)`);
      await p.waitForFunction(() => !document.querySelector('[data-testid=say-line]'), null, { timeout: 15000 }).catch(() => {});
      const f0 = await facts(c);
      { const over = await c.evaluate((el) => { const r = el.getBoundingClientRect(), out = []; for (const x of [r.left + 300, r.left + 500, r.left + 700]) { const e = document.elementFromPoint(x, r.top + 3); if (e && !el.contains(e)) out.push(`${e.tagName.toLowerCase()}${e.getAttribute('data-testid') ? '#' + e.getAttribute('data-testid') : ''}.${String(e.className).slice(0, 40)}`); } return out; });
        check(`S8-4 C-6: nothing of another part over the head's top edge (${over.join(' | ') || 'none'})`, over.length === 0, { over }); }
      const none0 = await c.getByTestId('g11-band-none').count();
      check(`${th} ${vw}: first bar ${f0.uid?.split('|')[3]} · grade "${f0.grade}" · band cells ${f0.cells}${none0 ? ' (no grade — said)' : ''} · panels ${f0.panels} · roll dots ${f0.roll}`, (f0.cells > 0 || (none0 === 1 && /등급 없음/.test(f0.grade))) && f0.panels === '11111', f0);
      if (OUT) { await p.setViewportSize({ width: vw, height: 2000 }); await p.waitForTimeout(1000); await shot(c, { path: `${OUT}/S8_g11_first_${th}_${vw}.png` }); await p.setViewportSize({ width: vw, height: 1200 }); }
      let fc = null;
      for (let i = 0; i < 44 && !fc; i++) { await p.getByTestId('barconcl-body').first().click({ position: { x: 5, y: 5 } }).catch(() => {}); await p.keyboard.press('PageDown'); await p.waitForTimeout(1500);
        const f = await facts(p.getByTestId('g11').first()).catch(() => null); if (f && /→/.test(f.grade)) fc = f; }
      check(`${th} ${vw}: a bar whose grade changes — ${fc ? `${fc.uid?.split('|')[3]} "${fc.grade}" · line ${await p.getByTestId('g11-band-change').count()}` : 'none in this roll'}`, !fc || (await p.getByTestId('g11-band-change').count()) === 1, fc);
      if (fc) { // (검토 S8-9a Q-4: the chain's ③ ④ ⑤ as pictures — ③ bars · ④ the band's ○ before · ● after · ⑤ two boxes · words in a cell ≤ 2 lines)
        await p.getByTestId('chain-step-grade').first().waitFor({ timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
        const q4 = await p.getByTestId('g11-chain').first().evaluate((el) => ({ bars: el.querySelectorAll('[data-testid=chain-factor-bar]').length, before: el.querySelectorAll('[data-testid=chain-margin-before]').length, after: el.querySelectorAll('[data-testid=chain-margin-after]').length,
          boxes: el.querySelectorAll('[data-testid=chain-grade-from], [data-testid=chain-grade-to]').length, chips: el.querySelectorAll('[data-testid=chain-cam]').length,
          words: ['shape', 'margin', 'grade'].map((k) => [...(el.querySelector(`[data-testid=chain-step-${k}]`)?.children ?? [])].filter((c) => c.tagName !== 'SUMMARY' && /\S/.test(c.textContent ?? '') && !c.querySelector('svg, [data-testid=chain-factor-bar], [data-testid=chain-grade-to]') && c.tagName === 'DIV').length) }));
        check(`${th} ${vw}: Q-4 사슬 — ③ 막대 ${q4.bars} · ④ 띠 ○ ${q4.before} ● ${q4.after} · ⑤ 상자 ${q4.boxes} · ① FP 칩 ${q4.chips} · 칸의 글 줄 ${q4.words.join(' / ')}`, q4.bars >= 1 && q4.before === 1 && q4.after === 1 && q4.boxes === 2 && q4.chips === 0 && q4.words.every((n) => n <= 2), q4);
      }
      if (fc && OUT) { await p.waitForTimeout(1500); await p.setViewportSize({ width: vw, height: 2000 }); await p.waitForTimeout(1000); await shot(p.getByTestId('g11').first(), { path: `${OUT}/S8_g11_change_${th}_${vw}.png` }); await p.setViewportSize({ width: vw, height: 1200 }); }
      if (th === 'dark') { await p.getByTestId('g11-old').click(); await p.waitForTimeout(800); check(`[자세히 ▸] → the old list (${await p.getByTestId('barconcl-list').count()})`, (await p.getByTestId('barconcl-list').count()) === 1, {}); }
      await p.context().close();
    }
  } catch (e) { check('the run', false, { stopped: String(e).split('\n')[0] }); }
  console.log(`page errors: ${errors.length}${errors.length ? ' — ' + errors.join(' | ') : ''}`);
  await b.close();
  process.exit(res.length >= 4 && res.every((r) => r.ok) && !errors.length ? 0 : 1);
})();
