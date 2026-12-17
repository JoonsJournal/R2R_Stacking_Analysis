// U-200 (검토 S7-158a): the animation's '돌려 보기' — one camera's moves seen as if that camera were turned back. The rule is
// the FP continuous chart's very one (fpGuides.turnedSource — 90° reads (ry, −rx): X row gets −Y · Y row gets X; 270° the
// other way; 180° both negated): not written again here, so the two cannot drift apart (turnView.test checks them together).
// Shown only — data, verdicts and grades unchanged.
import { turnedSource } from './fpGuides';

export type Turn = 'off' | 'r90' | 'r180' | 'r270';
export const TURNS: Turn[] = ['off', 'r90', 'r180', 'r270'];
export const turnDeg = (t: Turn): number => (t === 'r90' ? 90 : t === 'r180' ? 180 : t === 'r270' ? 270 : 0);
export const turnOfDeg = (deg: number): Turn => (deg === 90 ? 'r90' : deg === 180 ? 'r180' : deg === 270 ? 'r270' : 'off');

/** One camera's move (DX, DY — about its own start) turned back. */
export function turnMove(m: [number, number], turn: Turn): [number, number] {
  if (turn === 'off') return m;
  const one = (axis: 'x' | 'y') => {
    const h = turnedSource(turn, axis);
    if (!h) return axis === 'x' ? m[0] : m[1];
    const src = h.from === 'own' ? (axis === 'x' ? m[0] : m[1]) : axis === 'x' ? m[1] : m[0];
    return h.sign * src;
  };
  return [one('x'), one('y')];
}

/** A frame's moves (a value per camera) with camera `c` turned back — the others as they are; a new list (the input kept). */
export function turnFrame<T extends [number, number] | null>(ms: T[], c: number, turn: Turn): T[] {
  if (turn === 'off' || c < 0) return ms;
  return ms.map((m, i) => (i === c && m ? (turnMove(m as [number, number], turn) as T) : m));
}

/** U-212 (검토 S8-19a §2-3): a frame with each camera turned back by its own angle (`degs[i]` — 0: as it is); a new list (the
 *  input kept · none turned: the same list). Each camera by the one rule (turnMove). */
export function turnFramePer<T extends [number, number] | null>(ms: T[], degs: number[]): T[] {
  if (!degs.some((g) => turnOfDeg(g) !== 'off')) return ms;
  return ms.map((m, i) => { const t = turnOfDeg(degs[i] ?? 0); return t !== 'off' && m ? (turnMove(m as [number, number], t) as T) : m; });
}
