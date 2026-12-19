// 7단계 차례 1 걸음 5 (S7_차례1_걸음0 §5-5 · U-156 · S7-19 물음 ⑤): the split's words as the grid shows them — pure. A row's
// word (its equipment), a column's (its model): a short mark for the strip, a tone, and the tooltip's lines — the word, its
// '때' and '다음' as the design's table says them, the effect with its interval. The head's count (U-125): how many rows ·
// columns can be told apart. Nothing is reckoned here (backend eqview/split).
import { t } from '../../core/terms';

export type RowWord = { word: string; why?: string; more?: number; effect?: number; lo?: number; hi?: number; q?: number; sig?: boolean };
export type ColWord = { word: string; effect?: number; lo?: number; hi?: number; q?: number; sig?: boolean };
export type Split = { rows: Record<string, RowWord>; cols: Record<string, ColWord>; groups: number; n_boot?: number };
export type Tone = 'strong' | 'mid' | 'muted';

const ROW_TONE: Record<string, Tone> = { eq_only: 'strong', both: 'strong', model_only: 'mid', unclear: 'muted', trend: 'muted', cannot: 'muted' };
const pp = (v: number | undefined) => (v == null ? '–' : `${v >= 0 ? '+' : ''}${Math.round(v * 1000) / 10} %p`);

/** A row's strip: the short word and its tone (null: no word — not in the answer). */
export function rowMark(w: RowWord | undefined): { text: string; tone: Tone } | null {
  return w ? { text: t(`baro.split.row.${w.word}.short`), tone: ROW_TONE[w.word] ?? 'muted' } : null;
}
export function colMark(w: ColWord | undefined): { text: string; tone: Tone } | null {
  return w ? { text: t(`baro.split.col.${w.word}.short`), tone: w.word === 'any_eq' ? 'strong' : 'muted' } : null;
}

const ROW_WORDS = new Set(['both', 'cannot', 'eq_only', 'model_only', 'trend', 'unclear']);
const WHY_WORDS = new Set(['not_joined', 'one_model_read', 'one_model']);
/** A row's word for a detail line (rc9 S8-27d ②: the picked item said the server's keys — 'cannot — one_model_read'): the words of the
 *  terms · an unknown key is '—' (a key is never shown). */
export function rowSay(w: RowWord | null | undefined): string {
  if (!w) return '—';
  const word = ROW_WORDS.has(w.word) ? t(`baro.split.row.${w.word}`) : '—';
  return w.why && WHY_WORDS.has(w.why) ? `${word} — ${t(`baro.split.why.${w.why}`)}` : word;
}

/** A row's tooltip: the word · when it is said · what to do next · the equipment's effect (a 'cannot' says why and how many more). */
export function rowTip(eq: string, w: RowWord | undefined): string[] {
  if (!w) return [eq];
  const head = `${eq} · ${t(`baro.split.row.${w.word}`)}`;
  if (w.word === 'cannot') return [head, t(`baro.split.why.${w.why ?? 'not_joined'}`), ...(w.more ? [t('baro.split.more', { n: w.more })] : [])];
  return [head, t(`baro.split.row.${w.word}.when`), t(`baro.split.row.${w.word}.next`),
    ...(w.effect != null ? [t('baro.split.effect', { v: pp(w.effect), lo: pp(w.lo), hi: pp(w.hi) })] : [])];
}
export function colTip(model: string, w: ColWord | undefined): string[] {
  if (!w) return [model];
  return [`${model} · ${t(`baro.split.col.${w.word}`)}`, ...(w.word === 'cannot' ? [] : [t(`baro.split.col.${w.word}.when`)]),
    ...(w.effect != null ? [t('baro.split.effect', { v: pp(w.effect), lo: pp(w.lo), hi: pp(w.hi) })] : [])];
}

/** The head's count (U-125): rows · columns that can be told apart (not 'cannot') of all. */
export function canCount(s: Split): { eq: [number, number]; model: [number, number] } {
  const r = Object.values(s.rows), c = Object.values(s.cols);
  return { eq: [r.filter((x) => x.word !== 'cannot').length, r.length], model: [c.filter((x) => x.word !== 'cannot').length, c.length] };
}

/** '[가를 수 있는 것만]': the rows · columns kept. */
export function canKeep(s: Split): { rows: Set<string>; cols: Set<string> } {
  return { rows: new Set(Object.keys(s.rows).filter((k) => s.rows[k].word !== 'cannot')), cols: new Set(Object.keys(s.cols).filter((k) => s.cols[k].word !== 'cannot')) };
}

/** The split's head line (검토 S7-40a §2): nothing told apart → why (the equipment and the models overlap) and what helps
 *  (a longer period — about two weeks); under 5 % of the equipment told apart → the counts with the same words; else the
 *  counts. 5 % is a display choice. */
export function splitLine(split: Pick<Split, 'groups'> | null | undefined, cc: { eq: [number, number]; model: [number, number] } | null): string | null {
  if (!split || !cc) return null;
  if (split.groups === 0 || cc.eq[0] === 0) return t('baro.split.none');
  const sl = { a: cc.eq[0], b: cc.eq[1], c: cc.model[0], d: cc.model[1] };
  return cc.eq[0] * 20 < cc.eq[1] ? t('baro.split.few', sl) : t('baro.split.line', sl);
}

/** Too little told apart to lean on (S7-40a §2 ②): nothing, or under 5 % of the equipment — the map offers 설비 순위 instead. */
export function splitWeak(split: Pick<Split, 'groups'> | null | undefined, cc: { eq: [number, number] } | null): boolean {
  return !!split && !!cc && (split.groups === 0 || cc.eq[0] === 0 || cc.eq[0] * 20 < cc.eq[1]);
}
