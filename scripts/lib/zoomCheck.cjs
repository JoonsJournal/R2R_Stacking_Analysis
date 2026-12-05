// U-185: one chart's controls in a check — the zoom key + wheel over its plot narrows `data-range` · Home brings it back.
// zoomCheck(page, box locator) → { r0, r1, r2, note, after, ok } — and while zoomed the corner's '범위 밖 n 개' (검토 S7-119) · gone after Home
async function zoomCheck(p, ob, pic) { // pic: '<dir>/<name>' → <name>_zoom0.png · _zoom1.png (shot_guard)
  const { shot } = require('../shot_guard.cjs');
  await ob.scrollIntoViewIfNeeded().catch(() => {});
  if (pic) await shot(ob, { path: `${pic}_zoom0.png` });
  const r0 = await ob.getAttribute('data-range'), bb = await ob.boundingBox();
  await p.mouse.move(bb.x + bb.width * 0.6, bb.y + bb.height * 0.4); const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
  await p.keyboard.down(MOD); await p.mouse.wheel(0, -300); await p.keyboard.up(MOD); await p.waitForTimeout(400);
  if (pic) await shot(ob, { path: `${pic}_zoom1.png` });
  const r1 = await ob.getAttribute('data-range'), note = (await ob.getByTestId('zoom-out-note').first().textContent().catch(() => null)) ?? null;
  await p.keyboard.press('Home'); await p.waitForTimeout(400); const r2 = await ob.getAttribute('data-range'), after = await ob.getByTestId('zoom-out-note').count();
  // (검토 S7-119: zoomed → '범위 밖 n 개' in the corner · Home → gone)
  return { r0, r1, r2, note, after, ok: !!r0 && r1 !== r0 && r2 === r0 && /^범위 밖 \d+ 개/.test(note ?? '') && after === 0 };
}
module.exports = { zoomCheck };
