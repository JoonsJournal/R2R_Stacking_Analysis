// U-185: one chart's controls in a check — the zoom key + wheel over its plot narrows `data-range` · Home brings it back.
// zoomCheck(page, box locator) → { r0, r1, r2, note, after, ok } — and while zoomed the corner's '범위 밖 n 개' (검토 S7-119) · gone after Home
async function zoomCheck(p, ob, pic, noteSel = '[data-testid=zoom-out-note]') { // noteSel: where the chart says it (relation: its title — 검토 S7-120 §1) // pic: '<dir>/<name>' → <name>_zoom0.png · _zoom1.png (shot_guard)
  const { shot } = require('../shot_guard.cjs');
  await ob.scrollIntoViewIfNeeded().catch(() => {});
  if (pic) await shot(ob, { path: `${pic}_zoom0.png` });
  const r0 = await ob.getAttribute('data-range'), bb = await ob.boundingBox();
  await p.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.4); const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(400);
  if (pic) await shot(ob, { path: `${pic}_zoom1.png` });
  const said = async () => (await ob.locator(noteSel).allTextContents().catch(() => [])).join(' ');
  const r1 = await ob.getAttribute('data-range'), note = await said();
  await p.keyboard.press('Home'); await p.waitForTimeout(400); const r2 = await ob.getAttribute('data-range'), after = /범위 밖/.test(await said()) ? 1 : 0;
  // (검토 S7-119: zoomed → '범위 밖 n 개' in the corner · Home → gone)
  return { r0, r1, r2, note, after, ok: !!r0 && r1 !== r0 && r2 === r0 && /범위 밖 \d+ 개/.test(note) && !/가장자리/.test(note) && after === 0 };
}
module.exports = { zoomCheck };
