// S7-190b ② · S7-191a §4: the field cards laid out as the plates (판 2 · 12 · 13) — one setting, a switch per card, this PC only.
// The first values are the reviewer's: a card is on at first only once its pictures are accepted · off = the old card (the floor's way back).
export type PlateCard = 'sway' | 'turn' | 'shake' | 'radius' | 'settle' | 'cause' | 'm1top' | 'm2handle' | 'diag' | 'concl' | 'first' | 'relfig' | 'barcause' | 'impact24' | 'cardcmp' | 'wi7matrix'; // (m1top · m2handle: S7-193a C — 판 8 · 7 의 빠진 패널 · cause: S7-193a B — the one-page cause analysis · 판 9)
export const PLATE_CARDS: PlateCard[] = ['sway', 'turn', 'shake', 'radius', 'settle', 'cause', 'm1top', 'm2handle', 'diag', 'concl', 'first', 'relfig', 'barcause', 'impact24', 'cardcmp', 'wi7matrix'];
export const PLATE_DEFAULT: Record<PlateCard, boolean> = { sway: true, turn: true, shake: true, radius: true, settle: true, cause: true, m1top: true, m2handle: false, diag: true, concl: true, first: true, relfig: true, barcause: true, impact24: true, cardcmp: true, wi7matrix: true }; // (검토 S8-13e §1: 판 14's pictures accepted — on at first · off = rc8's waterfall) // (S8-1 rc8: the two one pages on from the start — off = the old body · plateOff / onePagesOff keep the old form checked) // (m1top on 12/13 S7-195 §1) // (settle on 12/13 S7-194 §3 — the big copy's pictures: no overflow · no page error) // (S7-192: four accepted 12/13 08:35 · settle (S7-193a A) off until its pictures are accepted)
export const plateKey = (c: PlateCard) => `anda.baro.cardPlate.${c}`;
/** On: this PC's choice ('1' · '0'), else the first value. */
export function plateOn(c: PlateCard): boolean {
  try { const v = localStorage.getItem(plateKey(c)); if (v === '1') return true; if (v === '0') return false; } catch { /* the browser's own */ }
  return PLATE_DEFAULT[c];
}
export function setPlate(c: PlateCard, on: boolean): void {
  try { if (on === PLATE_DEFAULT[c]) localStorage.removeItem(plateKey(c)); else localStorage.setItem(plateKey(c), on ? '1' : '0'); } catch { /* the browser's own */ }
}
/** The plates' two colours (the tokens): out / turned = orange · left = blue. */
export const PLATE_OR = '#fb923c', PLATE_BL = '#60a5fa';
/** A roll's time as the plates write it: mm/dd (the roll's name when it has none). */
export const mmdd = (t0: string | null | undefined, roll: string) => (t0 && /^\d{4}-\d{2}-\d{2}/.test(t0) ? `${t0.slice(5, 7)}/${t0.slice(8, 10)}` : roll.split('@')[0]);
