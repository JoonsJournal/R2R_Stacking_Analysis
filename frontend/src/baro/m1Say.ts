// rc10 판 8 §2-2 (U-187 · 걸음 0 §5): '현장이 읽는 한 줄' — the M1 one-bar view's last line, read from the answers already on the screen
// only (bar-m1's now · after · the matrix's twist_pct): no new calculation. The grade's change first when it changes · the margin's
// two end values · the twist index's level word and its numbers · the roll band = the matrix [비틀림]'s orange cells (the gauge's top
// two fifths) in the span's rolls, now → assumed · always ending with '판정이 아니라 가정'.
import { gaugeOf, levelOf } from '../lib/glyphs';

export const TWIST = 'twist_um_per_100';
type Side = { grade: string | null; margin: number | null; shape?: Record<string, number | null> | null; pct?: Record<string, number> | null } | undefined;

export type SayFacts = {
  gradeMoved: boolean; g0: string; g1: string; m0: number | null; m1: number | null;
  ix: { key: string; lv0: 1 | 2 | 3; lv1: 1 | 2 | 3; v0: number | null; v1: number | null } | null;
  band: { n: number; m: number; rolls: string } | null;
};

/** The orange cells of the matrix [비틀림] (twistInk: gauge ≥ 4) among `uids`, now · assumed. */
export function orangeCount(uids: string[], pct: Record<string, [number | null, number | null]> | null | undefined): { n: number; m: number } | null {
  if (!pct) return null;
  let n = 0, m = 0, seen = 0;
  for (const u of uids) {
    const p = pct[u]; if (!p) continue;
    seen++;
    if ((gaugeOf(p[0]) ?? 0) >= 4) n++;
    if ((gaugeOf(p[1]) ?? 0) >= 4) m++;
  }
  return seen ? { n, m } : null;
}

/** The span's rolls as the matrix names them (R01 … by the order of `allRolls`) — a run 'R01 ~ R03', else listed. */
export function rollNames(span: string[], allRolls: string[]): string {
  const ix = [...new Set(span.map((r) => allRolls.indexOf(r)).filter((i) => i >= 0))].sort((a, b) => a - b);
  const nm = (i: number) => `R${String(i + 1).padStart(2, '0')}`;
  if (!ix.length) return '';
  if (ix.length > 2 && ix[ix.length - 1] - ix[0] === ix.length - 1) return `${nm(ix[0])} ~ ${nm(ix[ix.length - 1])}`;
  return ix.map(nm).join(' · ');
}

export function sayFacts(now: Side, after: Side, band: { n: number; m: number } | null, rolls: string): SayFacts {
  const g0 = now?.grade ?? '—', g1 = after?.grade ?? '—';
  const v0 = now?.shape?.[TWIST] ?? null, v1 = after?.shape?.[TWIST] ?? null;
  const ix = v0 == null && v1 == null ? null : { key: TWIST, lv0: levelOf(now?.pct?.[TWIST]), lv1: levelOf(after?.pct?.[TWIST]), v0, v1 };
  return { gradeMoved: g0 !== g1, g0, g1, m0: now?.margin ?? null, m1: after?.margin ?? null, ix, band: band ? { ...band, rolls } : null };
}

const f = (v: number | null, k: number) => (v == null ? '—' : (Math.abs(v) < 0.5 * 10 ** -k ? 0 : v).toFixed(k));

/** The line's pieces in order (`strong` = drawn bold): if · grade · margin · index · band · check · '판정이 아니라 가정' last. */
export function sayParts(x: SayFacts, cam: string, turn: number, w: (k: string, v?: Record<string, string | number>) => string, ixWord: (k: string) => string): { k: string; text: string; strong?: boolean }[] {
  const out: { k: string; text: string; strong?: boolean }[] = [{ k: 'if', text: w('baro.wi.m1bar.say.if', { cam, deg: turn }), strong: true }];
  out.push(x.gradeMoved ? { k: 'grade', text: w('baro.wi.m1bar.say.gradeMoved', { g0: x.g0, g1: x.g1 }), strong: true } : { k: 'grade', text: w('baro.wi.m1bar.say.gradeSame', { g: x.g0 }) });
  out.push({ k: 'margin', text: w('baro.wi.m1bar.say.margin', { m0: f(x.m0, 1), m1: f(x.m1, 1) }) });
  if (x.ix) out.push({ k: 'ix', text: w('baro.wi.m1bar.say.ix', { ix: ixWord(x.ix.key), lv0: w(`baro.wi.m1bar.lv${x.ix.lv0}`), lv1: w(`baro.wi.m1bar.lv${x.ix.lv1}`), v0: f(x.ix.v0, 2), v1: f(x.ix.v1, 2) }) });
  if (x.band && x.band.rolls) out.push({ k: 'band', text: w(x.band.n > 0 && x.band.m === 0 ? 'baro.wi.m1bar.say.bandGone' : 'baro.wi.m1bar.say.band', { rolls: x.band.rolls, n: x.band.n, m: x.band.m }) });
  out.push({ k: 'check', text: w('baro.wi.m1bar.say.check') });
  out.push({ k: 'end', text: w('baro.wi.m1bar.say.end'), strong: true });
  return out;
}

/** The separator before each piece: ' — ' after the 'if' · ' · ' between the facts · ' — ' before '판정이 아니라 가정'. */
export const sayGlue = (k: string, i: number) => (i === 0 ? '' : k === 'grade' || k === 'end' ? ' — ' : ' · ');
export const sayText = (parts: { k: string; text: string }[]) => parts.map((p, i) => sayGlue(p.k, i) + p.text).join('');
