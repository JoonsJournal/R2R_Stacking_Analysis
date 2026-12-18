// 7단계 차례 0 걸음 1 (S7_차례0_걸음0 §2 · PRECHECK_7 §5a · NOTE_1128 §2): the one table of levels — what is picked →
// its level (nine), and per analysis · per window kind whether it opens there. The ribbon · the quick menu · the search ·
// the start panel read this table (one judgement — U-142 ④). It judges the LEVEL only: a level that fits with too few
// samples opens, and the window says so (§5a rule 4 — `min` is carried for the window, never judged here).
import type { Off } from '../core/commands/types';
import { REP } from './rep';
import type { TreeView } from '../core/targets/tree';
import type { TargetRef } from '../core/targets/types';
import { t } from '../core/terms';

/** The nine levels (PRECHECK_7 §5a — the names as written there). */
export const LEVELS = ['D', 'F', 'E+', 'E1', 'P', 'EP', 'R+', 'R1', 'B'] as const;
export type Level = (typeof LEVELS)[number];
export type Analysis = 'eq' | 'cause' | 'roll' | 'bar';
/** A cell: opens · opens when its condition holds (○) · only through 넘기기 ▸ (↑) · no line (✕ — the ribbon off, why said). */
export type Cell = 'open' | 'cond' | 'up' | 'none';

/** The tree's kinds, highest first (baro/tree BARO_KINDS). */
const ORDER = ['dataset', 'eq', 'product', 'roll', 'bar'] as const;
type TopKind = (typeof ORDER)[number];
const rankOf = (kind: string): number => (ORDER as readonly string[]).indexOf(kind);

export type Counts = { eq: number; model: number; ep: number; roll: number; bar: number };
const ZERO: Counts = { eq: 0, model: 0, ep: 0, roll: 0, bar: 0 };

/** What is picked, as a level. `raised`: the pick held more than one kind and was read as its highest kind (once — never
 *  above the highest kind picked) · `to`: that kind · `mixed`: rolls of more than one equipment × model · `empty`: nothing
 *  picked (the data set in use) · `unknown`: picked ones whose place in the tree is not known yet (not counted). */
export type Picked = { level: Level; raised: boolean; to: TopKind | null; empty: boolean; mixed: boolean; n: Counts; unknown: number };

export type LevelTree = Pick<TreeView, 'parent' | 'children'>;

/** One step up: the tree's answer, else the id's own prefix (model `EQ|P` · roll `EQ|P|R` — baro/tree's ids). */
function upOne(r: TargetRef, tree: LevelTree | null): TargetRef | null {
  const p = tree?.parent(r);
  if (p) return p;
  const parts = r.id.split('|');
  if (r.kind === 'eq') return { root: r.root, kind: 'dataset', id: r.root };
  if (r.kind === 'product' && parts.length >= 2) return { root: r.root, kind: 'eq', id: parts[0] };
  if (r.kind === 'roll' && parts.length >= 3) return { root: r.root, kind: 'product', id: `${parts[0]}|${parts[1]}` };
  return null; // (a bar whose roll is not read yet)
}
function ancestor(r: TargetRef, kind: string, tree: LevelTree | null): TargetRef | null {
  let at: TargetRef | null = r;
  while (at && at.kind !== kind) at = upOne(at, tree);
  return at;
}
const distinct = (xs: (string | null)[]): number => new Set(xs.filter((x): x is string => x != null)).size;

/** The level of what is picked — the one function the ribbon · the quick menu · the search · the start panel use.
 *  `filtered`: the explorer's filter is on (the data set's row = the filtered ones — level F; its counts, when known). */
export function levelOf(hits: TargetRef[], tree: LevelTree | null = null, o: { filtered?: boolean | Partial<Counts> } = {}): Picked {
  const known = hits.filter((h) => rankOf(h.kind) >= 0);
  const wholeN: Counts = typeof o.filtered === 'object' ? { ...ZERO, ...o.filtered } : ZERO;
  // (S7-12 §3 물음 4 — U-143: filtered down to one equipment → read as E1 · one equipment × one model → EP; what is picked
  //  stays, the filter is the target's range)
  const whole: Level = !o.filtered ? 'D' : wholeN.eq === 1 ? (wholeN.ep === 1 ? 'EP' : 'E1') : 'F';
  if (!known.length) return { level: whole, raised: false, to: null, empty: true, mixed: false, n: wholeN, unknown: 0 };
  const top = ORDER[known.reduce((m, h) => Math.min(m, rankOf(h.kind)), ORDER.length - 1)];
  // (a mixed pick only: each one read as the highest kind picked — a bar → its roll · a roll → its model; once, no higher)
  const raised = known.some((h) => h.kind !== top);
  const at = new Map<string, TargetRef>();
  let unknown = 0;
  for (const h of known) {
    const a = ancestor(h, top, tree);
    if (a) at.set(`${a.root}/${a.id}`, a); else unknown++;
  }
  const refs = [...at.values()];
  const to = raised ? top : null;
  if (top === 'dataset') return { level: whole, raised, to, empty: false, mixed: false, n: wholeN, unknown };
  // the equipment · the model (its name — the same model on two equipments is one) · the equipment × model of each
  const ups = refs.map((r) => { const p = ancestor(r, 'product', tree), e = ancestor(p ?? r, 'eq', tree); return { ep: p?.id ?? null, eq: e?.id ?? null, model: p ? p.id.split('|').slice(1).join('|') : null }; });
  const n: Counts = { eq: distinct(ups.map((u) => u.eq)), model: distinct(ups.map((u) => u.model)), ep: distinct(ups.map((u) => u.ep)),
    roll: known.filter((h) => h.kind === 'roll').length, bar: known.filter((h) => h.kind === 'bar').length };
  if (top === 'eq') { // (an equipment's models: the tree's — 0 while not read)
    const models = refs.flatMap((r) => tree?.children(r, {}) ?? []);
    n.eq = refs.length; n.ep = models.length; n.model = distinct(models.map((m) => m.id.split('|').slice(1).join('|')));
    return { level: refs.length === 1 ? 'E1' : 'E+', raised, to, empty: false, mixed: false, n, unknown };
  }
  if (top === 'product') return { level: refs.length === 1 ? 'EP' : 'P', raised, to, empty: false, mixed: false, n, unknown };
  if (top === 'roll') { n.roll = refs.length; return { level: refs.length === 1 ? 'R1' : 'R+', raised, to, empty: false, mixed: n.ep > 1, n, unknown }; }
  return { level: 'B', raised, to, empty: false, mixed: false, n: { ...n, roll: distinct(refs.map((r) => upOne(r, tree)?.id ?? null)), bar: refs.length }, unknown };
}

/** The menu head's one line for a raised pick ("섞여 롤로 봄") — null when the pick was of one kind. */
export const raisedLine = (p: Picked): string | null => (p.raised && p.to ? t('baro.level.raised', { to: t(`baro.level.as.${p.to}`) }) : null);

// ── why it is off: "what to pick" — one frame for every analysis (§5a rule 2) ────────────────────────────────────────
export type Obj = 'eq' | 'model' | 'ep' | 'roll' | 'bar';
/** `pick` "…을 고르세요" · `pickOne` "…을 하나 고르세요" · `pickMin` "…을 n 개 이상 고르세요" · `narrow` "…을 하나로 좁히세요". */
export type Why = { how: 'pick' | 'pickOne' | 'pickMin' | 'narrow'; what: Obj; n?: number };
export const whyOff = (w: Why): Off => ({ term: `baro.level.why.${w.how}`, slots: { what: t(`baro.level.obj.${w.what}`), ...(w.n != null ? { n: w.n } : {}) } });
export const WHY_UP: Off = 'baro.level.why.up';
/** Side by side: at most this many parts (the board's four slots). */
export const SIDE_MAX = 4;
// (S7-59 §2 ②: the user does not know '묶음' — the count of equipment × model and the way: U-166 ①'s words)
const whyGroups = (n: number): Off => ({ term: 'baro.level.why.groups', slots: { n, max: SIDE_MAX } });

// ── the four analyses × the level (NOTE_1128 §2 — its nine rows; 'R+x' = rolls of mixed equipment × model) ────────────
export type LevelRow = Level | 'R+x';
const four = (eq: Cell, cause: Cell, roll: Cell, bar: Cell): Record<Analysis, Cell> => ({ eq, cause, roll, bar });
export const ANALYSIS: Record<LevelRow, Record<Analysis, Cell>> = {
  D: four('open', 'none', 'none', 'none'),
  F: four('open', 'open', 'cond', 'none'),
  'E+': four('open', 'open', 'cond', 'none'), // (롤 분석: the roll matrix only)
  E1: four('open', 'open', 'open', 'none'),
  P: four('open', 'open', 'cond', 'none'), // (models: the roll matrix + side by side)
  EP: four('up', 'open', 'open', 'none'),
  'R+': four('up', 'open', 'open', 'none'),
  'R+x': four('open', 'open', 'cond', 'none'),
  R1: four('up', 'open', 'open', 'none'),
  // (U-153 · review S7-6b §3: up is *read* by itself — a bar's roll is one, so the 롤 분석 windows open from bars and draw their
  //  rolls, the pick as it is; going *down* is many, so it changes the pick: only through 넘기기. 검토 S7-138: up any number of
  //  levels — above a bar is always one (its roll · model · equipment): 설비 · 원인 분석 from a bar read its equipment ↑.)
  B: four('up', 'up', 'open', 'open'),
};
export const rowOf = (p: Picked): LevelRow => (p.level === 'R+' && p.mixed ? 'R+x' : p.level);
const ANALYSIS_WHY: Record<Analysis, Why> = { eq: { how: 'pick', what: 'eq' }, cause: { how: 'pick', what: 'model' }, roll: { how: 'pick', what: 'model' }, bar: { how: 'pick', what: 'bar' } };

/** What the table says of a line: opens · only through 넘기기 ▸ · no line — and why it is off (the ribbon's words).
 *  `side`: it opens side by side, that many parts. */
export type Seen = { cell: 'open' | 'up' | 'none'; why: Off | null; side?: number };
const seen = (cell: Seen['cell'], why: Off | null = null): Seen => ({ cell, why });

/** An analysis at a level (`cond` — some of its windows open there: the analysis itself is open). */
// (rc6 걸음 3: the 성분 바탕 on — the Bar 분석 tab opens where a Bar window does: a roll · a group, a few of them)
const BAR_ON: Record<LevelRow, Cell> = { D: 'none', F: 'cond', 'E+': 'cond', E1: 'cond', P: 'cond', EP: 'open', 'R+': 'cond', 'R+x': 'cond', R1: 'open', B: 'open' };
export function analysisCell(a: Analysis, p: Picked, on: boolean = REP.on): Seen {
  const c = a === 'bar' && on ? BAR_ON[rowOf(p)] : ANALYSIS[rowOf(p)][a];
  return c === 'up' ? seen('up', WHY_UP) : c === 'none' ? seen('none', whyOff(ANALYSIS_WHY[a])) : seen('open');
}

// ── the conditions of ○ ───────────────────────────────────────────────────────────────────────────────────────────
type Cond = 'oneEp' | 'eqOneModel' | 'oneModel' | 'sameEp' | 'sameEq' | 'eq2model2' | 'side' | 'sameEpOrSide' | 'nRule' | 'upTo6' | 'cmp6' | 'stats6' | 'over4' | 'rollN' | 'models4';
const PARTS_EPS = 6, PARTS_ROLLS = 20;
const CMP_EPS = 6, CMP_ROLLS = 5; // (rc5 #4 — 프로파일 비교: groups · rolls a group · 검토 S7-81 Q1) // (검토 S7-59a §2 — 성분 비교: equipment × model 1 ~ 6 · rolls up to 20 on one sheet)
const side = (p: Picked): Seen => (p.n.ep >= 2 && p.n.ep <= SIDE_MAX ? { cell: 'open', why: null, side: p.n.ep } : seen('none', p.n.ep > SIDE_MAX ? whyGroups(p.n.ep) : whyOff({ how: 'pick', what: 'model' })));
const COND: Record<Cond, (p: Picked) => Seen> = {
  oneEp: (p) => (p.n.ep === 1 ? seen('open') : seen('none', whyOff({ how: 'narrow', what: 'ep' }))),
  eqOneModel: (p) => (p.n.ep === 1 ? seen('open') : seen('none', whyOff({ how: 'pick', what: 'model' }))), // (an equipment: its one model — else "제품 모델을 고르세요")
  oneModel: (p) => (p.n.model === 1 ? seen('open') : seen('none', whyOff({ how: 'narrow', what: 'model' }))),
  sameEp: (p) => (p.n.ep === 1 ? seen('open') : seen('none', whyOff({ how: 'narrow', what: 'ep' }))),
  sameEq: (p) => (p.n.eq === 1 ? seen('open') : seen('none', whyOff({ how: 'pickOne', what: 'eq' }))),
  eq2model2: (p) => (p.n.eq >= 2 && p.n.model >= 2 ? seen('open') : seen('none', 'baro.level.note.s7.B')),
  side,
  sameEpOrSide: (p) => (p.n.ep === 1 ? seen('open') : side(p)),
  // (검토 S7-57d · U-166: one rule for a one-group roll window — the groups (equipment × model) in what is picked: 1 → opens ·
  //  2 ~ SIDE_MAX → split, a window each · more → off (why) · not counted yet → '제품 모델을 고르세요')
  nRule: (p) => (p.n.ep === 1 ? seen('open') : side(p)),
  // (rc5 #4 · 검토 S7-81 Q2: 프로파일 비교 — groups 1 ~ 6 · rolls up to six five's: opening past it is off, said)
  cmp6: (p) => (p.n.ep >= 1 && p.n.ep <= CMP_EPS && p.n.roll <= CMP_EPS * CMP_ROLLS ? seen('open') : seen('none', { term: 'baro.level.why.sheet', slots: { n: p.n.ep, m: CMP_EPS } })),
  stats6: (p) => (p.n.ep >= 1 && p.n.ep <= CMP_EPS ? seen('open') : seen('none', { term: 'baro.level.why.sheet', slots: { n: p.n.ep, m: CMP_EPS } })), // (롤 비교 — models up to six)
  over4: (p) => (p.n.ep >= 1 && p.n.ep <= 4 && p.n.roll <= 40 ? seen('open') : seen('none', { term: 'baro.level.why.sheet', slots: { n: p.n.ep, m: 4 } })), // (겹쳐 보기 — four groups · ten rolls each: 검토 S7-81 Q1 · 12/3 잼)
  upTo6: (p) => (p.n.ep >= 1 && p.n.ep <= PARTS_EPS && p.n.roll <= PARTS_ROLLS ? seen('open') : seen('none', { term: 'baro.level.why.parts', slots: { n: p.n.ep, r: p.n.roll } })),
  // (rc6 걸음 3 · 걸음 0 §4-1: rolls picked for a Bar window — 1 → its representative · 2 ~ 4 → a window each · 5 and more off, said)
  // (rc9 모델 맞춤 보기 (U-215 §1): product models 1 → opens · 2 ~ 4 → paged (the kind's max 1 · over 'page') · 5 and more off ·
  //  none counted yet → '제품 모델을 하나 고르세요')
  models4: (p) => (p.n.model >= 1 && p.n.model <= SIDE_MAX ? seen('open') : seen('none', p.n.model > SIDE_MAX ? { term: 'baro.level.why.models4', slots: { n: p.n.model, max: SIDE_MAX } } : whyOff({ how: 'pickOne', what: 'model' }))),
  rollN: (p) => (p.n.roll <= 1 ? seen('open') : p.n.roll <= SIDE_MAX ? { cell: 'open', why: null, side: p.n.roll } : seen('none', { term: 'baro.level.why.rolls4', slots: { n: p.n.roll, max: SIDE_MAX } })),
};

// ── row = kind (§5a rule 1) ───────────────────────────────────────────────────────────────────────────────────────
export type Min = { n: number; of: Obj | 'point' };
export type KindRow = {
  id: string; of: Analysis; cells: Record<Level, Cell>; cond?: Partial<Record<Level, Cond>>;
  /** Off (✕): what to pick. */
  why: Why;
  /** The fewest it reads (the window says "판단 불가 · 얼마나 더" below it — never judged here). */
  min?: Min[];
  /** One point's level · the words when it cannot (term keys — §5a's last columns). */
  point?: string; note?: string;
  /** A 7단계 analysis whose window is not there yet — its place only. */
  slot?: true;
};

const MARK: Record<string, Cell> = { '●': 'open', '○': 'cond', '↑': 'up', '✕': 'none' };
/** A row as it is written in the table: nine marks in the levels' order — D F E+ E1 P EP R+ R1 B. */
export function cells(marks: string): Record<Level, Cell> {
  const m = [...marks.replace(/\s/g, '')];
  if (m.length !== LEVELS.length || m.some((x) => !MARK[x])) throw new Error(`levels: ${marks}`);
  return Object.fromEntries(LEVELS.map((l, i) => [l, MARK[m[i]]])) as Record<Level, Cell>;
}

const s7 = (id: string, of: Analysis, marks: string, why: Why, more: Partial<KindRow> = {}): KindRow =>
  ({ id: `s7.${id}`, of, cells: cells(marks), why, point: `baro.level.point.s7.${id}`, slot: true, ...more });

/** 7단계's twelve (PRECHECK_7 §5a — A ~ K · I′), as places until their windows come. D and F share the table's column. */
//                                   D F E+ E1 P EP R+ R1 B
export const STAGE7: KindRow[] = [
  s7('A', 'eq', '● ● ● ✕ ● ✕ ✕ ✕ ✕', { how: 'pickMin', what: 'eq', n: 2 }, { min: [{ n: 2, of: 'eq' }], note: 'baro.level.note.s7.A' }),
  s7('B', 'eq', '● ● ○ ✕ ○ ✕ ✕ ✕ ✕', { how: 'pickMin', what: 'eq', n: 2 }, { min: [{ n: 2, of: 'eq' }, { n: 2, of: 'model' }], cond: { 'E+': 'eq2model2', P: 'eq2model2' }, note: 'baro.level.note.s7.B' }),
  s7('C', 'eq', '● ● ● ● ● ● ● ✕ ✕', { how: 'pickMin', what: 'roll', n: 3 }, { min: [{ n: 3, of: 'roll' }], note: 'baro.level.note.s7.C' }),
  s7('D', 'eq', '● ● ● ✕ ● ✕ ✕ ✕ ✕', { how: 'pickMin', what: 'eq', n: 3 }, { min: [{ n: 3, of: 'eq' }], note: 'baro.level.note.s7.D' }),
  s7('E', 'eq', '● ● ● ● ● ● ● ● ✕', { how: 'pick', what: 'roll' }, { note: 'baro.level.note.s7.E' }),
  s7('F', 'eq', '● ● ● ✕ ● ✕ ✕ ✕ ✕', { how: 'pickMin', what: 'eq', n: 2 }, { min: [{ n: 2, of: 'eq' }], note: 'baro.level.note.s7.F' }),
  s7('G', 'eq', '✕ ✕ ✕ ● ✕ ● ○ ✕ ✕', { how: 'pickOne', what: 'eq' }, { min: [{ n: 8, of: 'roll' }], cond: { 'R+': 'sameEq' } }),
  s7('H', 'eq', '✕ ✕ ✕ ● ✕ ● ✕ ✕ ✕', { how: 'pickOne', what: 'eq' }, { min: [{ n: 3, of: 'roll' }], note: 'baro.level.note.s7.H' }),
  // (I at R+: "●(같은 EP)" — the level R+ may be mixed, so its words in brackets are read as the condition)
  // (U-178 · 검토 S7-87d §2-3: the unit is the equipment — one model is no longer asked; several equipments paged · a bar: 넘기기)
  s7('I', 'cause', '✕ ● ● ● ● ● ● ● ↑', { how: 'pick', what: 'eq' }),
  s7('I2', 'cause', '● ● ● ● ● ● ● ✕ ✕', { how: 'pickMin', what: 'roll', n: 5 }, { min: [{ n: 5, of: 'roll' }] }),
  s7('J', 'eq', '● ● ● ✕ ● ✕ ✕ ✕ ✕', { how: 'pickMin', what: 'eq', n: 2 }, { min: [{ n: 2, of: 'eq' }], note: 'baro.level.note.s7.J' }),
  // (K at B: "여럿 — 점 = bar"; one bar is one point — too few, said in the window: rule 4)
  s7('K', 'cause', '● ● ● ● ● ● ● ● ●', { how: 'pick', what: 'roll' }, { min: [{ n: 8, of: 'point' }] }),
  // (차례 7 걸음 4 — S7_차례7_걸음0 §2: 맥락 얹기 — a roll's · a bar's context (R1 ~ R5); a place for 7-나's '맥락 얹기 ▾' — no window yet)
  s7('R', 'roll', '✕ ✕ ✕ ✕ ✕ ✕ ● ● ●', { how: 'pick', what: 'roll' }),
];

/** A 롤 분석 kind's row (NOTE_1128 §2 · 걸음 0 §2's two small rules): the roll matrix takes many on one sheet; the others one
 *  equipment × model — an equipment with one model · else side by side (up to four parts). */
export const rollRow = (id: string, whole: boolean): KindRow => (whole
  ? { id, of: 'roll', cells: cells('✕ ● ● ● ● ● ● ● ●'), why: { how: 'pick', what: 'model' } }
  : { id, of: 'roll', cells: cells('✕ ○ ○ ○ ○ ● ○ ● ●'), why: { how: 'pick', what: 'model' }, cond: { F: 'nRule', 'E+': 'nRule', E1: 'nRule', P: 'nRule', 'R+': 'sameEpOrSide' } }); // (S7-57d: F · E+ · E1 · P by n)
/** 성분 비교's row (검토 S7-59a §2): nothing picked — off ('설비나 모델을 고르세요') · groups 1 ~ 6 and rolls up to 20 — one sheet, never split. */
export const partsRow = (id: string): KindRow => ({ id, of: 'eq', cells: cells('✕ ○ ○ ○ ○ ● ○ ● ✕'), why: { how: 'pick', what: 'model' },
  cond: { F: 'upTo6', 'E+': 'upTo6', E1: 'upTo6', P: 'upTo6', 'R+': 'upTo6' } });
/** rc5 #4 (검토 S7-81 §3 ②): 프로파일 비교's row — nothing picked off · groups up to six (opening past it off · said) · a bar goes
 *  up to its roll (U-153). */
export const groupsRow = (id: string, c: Cond = 'cmp6'): KindRow => ({ id, of: 'roll', cells: cells('✕ ○ ○ ○ ○ ● ○ ● ●'), why: { how: 'pick', what: 'model' },
  cond: { F: c, 'E+': c, E1: c, P: c, 'R+': c } });
/** 만약 보기's row (검토 S7-150 ②): the result's key is an equipment × model and its rolls — opens at EP · rolls of one EP · a
 *  roll · a bar (read up); an equipment, several, a model across equipment: no line, the ribbon off with '제품 모델을 고르세요'.
 *  Never split while it is '시험' (the equipment as a whole — rc7). */
export const whatifRow = (id: string): KindRow => ({ id, of: 'roll', cells: cells('✕ ✕ ✕ ✕ ✕ ● ○ ● ●'), why: { how: 'pick', what: 'model' }, cond: { 'R+': 'sameEp' } });
/** 모델 맞춤 보기's row (rc9 · U-215 §1): the pick read as its product models — one opens, two ~ four paged, five and more off;
 *  nothing picked · the data set: off ('제품 모델을 하나 고르세요' — the window is one model's). A roll · a bar read up to its model. */
export const modelRow = (id: string): KindRow => ({ id, of: 'eq', cells: cells('✕ ✕ ○ ○ ○ ● ○ ● ●'), why: { how: 'pickOne', what: 'model' },
  cond: { 'E+': 'models4', E1: 'models4', P: 'models4', 'R+': 'models4' } });
/** A Bar 분석 kind's row: a bar picked, nothing else (걸음 0 §4 · §10 물음 1 — no way down from a roll). */
// (rc6 걸음 3 · 걸음 0 §4-1: with the 성분 바탕 on, a Bar window opens above a bar too — on the representative bar (the app's fill ·
//  물음 ④): a roll or an equipment × model ●, rolls 2 ~ 4 · groups 2 ~ 4 a window each, more off. Off: a bar only, as before.)
export const barRow = (id: string, on: boolean = REP.on): KindRow => (on
  ? { id, of: 'bar', cells: cells('✕ ○ ○ ○ ○ ● ○ ● ●'), cond: { F: 'nRule', 'E+': 'nRule', E1: 'nRule', P: 'nRule', 'R+': 'rollN' }, why: { how: 'pick', what: 'bar' } }
  : { id, of: 'bar', cells: cells('✕ ✕ ✕ ✕ ✕ ✕ ✕ ✕ ●'), why: { how: 'pick', what: 'bar' } });

const UNIT: Record<string, Analysis> = { 'baro-unit-roll': 'roll', 'baro-unit-bar': 'bar' };
/** The rows of the window kinds there are (by their unit — never counted by hand): the kind whose `takes` draws many models
 *  whole on one sheet is the 롤 분석's "many on one sheet" row. */
export function kindRows(kinds: { id: string; unit?: string; takes: { unit: string; way: string; max?: number } }[]): KindRow[] {
  return kinds.flatMap((k) => {
    const s7 = KIND_LEVEL[k.id] ? STAGE7.find((r) => r.id === KIND_LEVEL[k.id]) : undefined;
    if (s7) return [{ ...s7, id: k.id }]; // (7단계: the kind's own row of the stage's table)
    if (k.id === 'modelfit') return [modelRow(k.id)]; // (rc9 U-215: one product model)
    if (k.id === 'whatif' || k.id === 'impact') return [whatifRow(k.id)]; // (검토 S7-150 ② · 영향 보기 — the same row)
    if (k.id === 'partcmp') return [partsRow(k.id)]; // (S7-59a: many groups on one sheet)
    if (k.id === 'rollcmp') return [groupsRow(k.id)]; // (rc5 #4: groups on one sheet — U-164 (가))
    if (k.id === 'rolloverlay') return [groupsRow(k.id, 'over4')]; // (rc5 #4 ③)
    if (k.id === 'rollstats') return [groupsRow(k.id, 'stats6')]; // (rc5 #4 ②: models up to six — a block each)
    if (KIND_LEVEL[k.id] === 'eq') return [analysisRow(k.id, 'eq')]; // (차례 3: the timeline — 설비 분석's own column, as its old row read)
    const of = k.unit ? UNIT[k.unit] : undefined;
    return of === 'bar' ? [barRow(k.id)] : of === 'roll' ? [rollRow(k.id, k.takes.unit === 'product' && k.takes.way === 'one' && (k.takes.max ?? 1) > 1)] : []; });
}

/** 7단계 차례 1 걸음 3-3: a 7단계 window kind → its row of STAGE7 (§7c — the map A: equipment 2 or more). */
export const KIND_LEVEL: Record<string, string> = { eqmap: 's7.A', eqmapb: 's7.A', eqcompare: 's7.A', eqtimeline: 'eq', eqsummary: 'eq', eqcontrol: 'eq', eqrank: 'eq', eqlevels: 'eq', eqpareto: 'eq', eqfactors: 'eq', eqcand: 's7.J', relation: 'eq', causeflow: 'eq', causean: 's7.I' }; // (relation — 차례 6 rc4 의 한눈표: 설비 분석의 줄 · s7.K 는 점 그림의 창(rc5)이 받음) // (걸음 4-2: the grid opens at s7.A — S7-19 읽기 2 · 차례 3: the timeline at 설비 분석's column)

/** A kind read at one analysis's column of the four (NOTE_1128 §2): its cells as that analysis's — ↑ stays ↑ (넘기기 is the way). */
export function analysisRow(id: string, of: Analysis & Obj): KindRow {
  const cells = Object.fromEntries(LEVELS.map((l) => [l, ANALYSIS[l][of]])) as Record<Level, Cell>;
  return { id, of, cells, why: { how: 'pick', what: of } };
}

/** A kind's line at what is picked. */
export function cellOf(row: KindRow, p: Picked): Seen {
  const c = row.cells[p.level];
  if (c === 'open') return seen('open');
  if (c === 'up') return seen('up', WHY_UP);
  if (c === 'none') return seen('none', whyOff(row.why));
  const cond = row.cond?.[p.level];
  return cond ? COND[cond](p) : seen('open');
}

/** What the table says to a kind's open line (걸음 2-1 — the frame's `gate`): ✕ and ↑ are off with their words and left out
 *  of a quick menu (↑: its 넘기기 line is the way); ● — and ○ when its condition holds — nothing (the kind's own resolve
 *  decides, as before). Nothing picked: nothing (a window opens and says what to pick, as before). */
export function kindGate(row: KindRow | undefined, p: Picked, parts?: () => TargetRef[][]): { off: Off | null; hide: boolean; side?: TargetRef[][] } | null {
  if (!row || p.empty) return null;
  const s = cellOf(row, p);
  // (S7-57d: the table says 'side' — the groups themselves (baro/splitParts) for the frame to open; it opens, it does not judge)
  if (s.cell === 'open' && s.side && parts) { const g = parts(); return g.length >= 2 ? { off: null, hide: false, side: g } : null; }
  return s.cell === 'open' ? null : { off: s.why, hide: true, ...(s.cell === 'up' ? { up: true } : {}) }; // (up: the kind reads a level up — an open window follows; ✕ alone holds it — 12/6 lead_level · menu_level)
}

// ── the lines that go to the old frame (baro/ribbon ROWS — `old`) ─────────────────────────────────────────────────
/** An old-frame line's level: the analysis it is (`pass`: a 넘기기 line — it is the way up, so ↑ is on too). None: any level. */
export type OldLevel = { of: Analysis; pass?: true };
/** Off or not (null) — nothing picked: on, as before (the data set in use; the start panel's five — 걸음 0 §10 물음 4). */
export function oldRowOff(l: OldLevel | undefined, p: Picked): Off | null {
  if (!l || p.empty) return null;
  const s = analysisCell(l.of, p);
  return s.cell === 'open' || (l.pass && s.cell === 'up') ? null : s.why;
}
