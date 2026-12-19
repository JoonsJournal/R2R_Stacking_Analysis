// rc9 '모델 맞춤 보기 (시험)' (U-215 · S8_rc9_step0_modelfit): the switch, the answer's shape (GET /eqview/modelfit — backend
// app/eqview/modelfit.py), its address and the pure layout the body draws: ① the ranking's columns and scale · the groups
// changed by a press (1 ~ 4 a group) · the first groups by the window's options · ③ the waterfall's steps from the good
// group's mean down to the low group's (their sum = the head's margin difference — the closure is a step of its own) · ② the
// back-to-back histograms on the same margin axis · the head's numbers and the reading line. Nothing is judged here.
import type { Analysis } from './server';

/** The one switch (modelfitOn): off → its open command says '시험 — 꺼짐'; nothing else changes. */
export const MODELFIT = { on: true };

export const MAX_GROUP = 4;
/** ① more equipments than this → the band scrolls sideways. */
export const BAND_MAX = 14;

export type Level = 'judge' | 'trend' | 'cannot';
export type Share = { A: number | null; B: number | null; C: number | null };
export type RankRow = { eq: string; rank: number; n_rolls: number; n_bars: number; mid: number; lo: number | null; hi: number | null;
  roll_mids: { roll: string; mid: number; n: number }[]; share: Share; bad_b: number; bad_c: number; level: Level; tag: 'base' | 'fit' | null; cam: boolean };
export type Groups = { good: string[]; low: string[]; loose: boolean; asked: boolean };
export type Side = { n: number; mean: number | null; counts: number[]; share: Share; bad_b: number | null };
export type Margins = { step: number; lo: number | null; good: Side | null; low: Side | null };
export type Factor = { key: string; name: string; group?: string; d: number; good: number; low: number; lo: number | null; hi: number | null;
  index: { col: string; good: number | null; low: number | null } | null };
/** ③ the closure told apart (REVIEW S8-24 §3 아 · S8-24b §1-1 — impact/fall closure_parts): each part's %p (low − good) and its
 *  bars (both sides). miss = (100 − Σ groups) − final margin: `capped` used > 100 · `after` uncapped, miss > 1 %p (lost after the
 *  grade was decided) · `other` uncapped, miss < −1 %p · `round` uncapped, |miss| ≤ 1 %p · `rest` factors ≠ groups. */
export type Part = { d: number; n: number; n_good: number; n_low: number };
export type PartKey = 'capped' | 'after' | 'other' | 'round';
export const PART_KEYS: readonly PartKey[] = ['capped', 'after', 'other', 'round'];
export type Parts = Record<PartKey, Part> & { rest: number };
/** ③ one side's check (impact/fall fall_groups `side` info): `off_big_pct` — the share (%) of its bars whose factors' sum differs
 *  from the margin by more than 1 %p (REVIEW S8-24a §1; null with no bar · absent from an older answer). */
export type FallSide = { n_bars: number; n_rolls: number; off_big?: number; off_big_pct?: number | null };
export type Waterfall = { why: 'no_factors' } | { why: null; total: number | null; lo: number | null; hi: number | null; closure: number | null; loud: boolean;
  off_bars: number; capped: number; n_bars: number; paired: false; top: Factor[]; less: Factor[]; factors: Factor[]; parts?: Parts | null;
  others: { n: number; d: number; keys: string[] }; good: FallSide; low: FallSide };
export type PhSide = { hit: number; seen: number; pct: number | null; size: number | null };
export type PhRow = { key: string; good: PhSide; low: PhSide; impact: Record<string, string | null> | null };
export type Answer = {
  name: { model: string; metric: string };
  head: { model: string; n_eq: number; judge: number; trend: number; cannot: number; n_rolls: number; n_bars: number; frm: string | null; to: string | null; mid: number | null; basis: string };
  rows: RankRow[]; groups: Groups | null; why: 'no_bars' | 'one_eq' | 'few' | null;
  limits: { limits: { A: number | null; B: number | null; C: number | null } | null; why: string | null };
  margins: Margins | null; waterfall: Waterfall | null; phenomena: { why: string | null; rows: PhRow[] } | null;
};
export type Ready = Extract<Waterfall, { why: null }>;

export type Metric = 'mid' | 'b' | 'c';
const enc = (o: Record<string, string>) => new URLSearchParams(o).toString();
export const MODELFIT_Q: Analysis = {
  url: (q) => `/eqview/modelfit?${enc({ model: String(q.cond?.model ?? ''), eqs: ((q.cond?.eqs as string[]) ?? []).join(','), good: ((q.cond?.good as string[]) ?? []).join(','),
    low: ((q.cond?.low as string[]) ?? []).join(','), metric: String(q.cond?.metric ?? 'mid'),
    ...(q.cond?.frm ? { from: String(q.cond.frm) } : {}), ...(q.cond?.to ? { to: String(q.cond.to) } : {}) })}`,
};

// ── the model picker (REVIEW S8-24 §3 자 — GET /eqview/modelfit/models) ──────────────────────────────────────────────────

/** `judge_cam` (REVIEW S8-24b §2 ③): the comparable ones that are camera-marked (in `judge`) — absent from an older answer.
 *  `bad_b` (REVIEW S8-25 §3 나): the share (%) of the model's bars (all its equipments) graded B or worse — the answer's bad_b
 *  reading; null with no bar · absent from an older answer. */
export type ModelRow = { model: string; n_eq: number; judge: number; judge_cam?: number; trend: number; cannot: number; n_bars: number; spread: number | null; bad_b?: number | null; eqs: string[] };
export type ModelsAnswer = { rows: ModelRow[] };
export const MODELS_Q: Analysis = {
  url: (q) => `/eqview/modelfit/models?${enc({ eqs: ((q.cond?.eqs as string[]) ?? []).join(','), ...(q.cond?.frm ? { from: String(q.cond.frm) } : {}), ...(q.cond?.to ? { to: String(q.cond.to) } : {}) })}`,
};
/** The picker's order: comparable most first · then trend only · then equipments · then the name (the server's, kept here). */
export function sortModels(rows: ModelRow[]): ModelRow[] {
  return [...rows].sort((a, b) => b.judge - a.judge || b.trend - a.trend || b.n_eq - a.n_eq || (a.model < b.model ? -1 : a.model > b.model ? 1 : 0));
}
/** The picker's '견줄 수 있음' head tooltip (REVIEW S8-24b §2 ③): '(카메라 의심 n 포함)' — n summed over the rows shown; '' when the
 *  answer does not say (an older answer). Nothing picked: the kind says `bodyWhenEmpty` (core/windows/kind) — the body gets no unit
 *  and draws the picker (S8-24b §2 ①: no stand-in unit). */
export function camIn(rows: ModelRow[]): number | null {
  if (!rows.length || rows.some((r) => r.judge_cam == null)) return null;
  return rows.reduce((a, r) => a + (r.judge_cam ?? 0), 0);
}
/** The picker's state (REVIEW S8-25 §2 ⑤): no data set at all (no root from the units nor the explorer) → 'noset' (one line
 *  '데이터 세트를 먼저 여세요' — never an empty table or an endless wait) · the answer not here → 'wait' · no model → 'none'. */
export type PickState = 'noset' | 'wait' | 'none' | 'rows';
export const pickState = (root: string, d: ModelsAnswer | null): PickState => (!root ? 'noset' : !d ? 'wait' : !d.rows?.length ? 'none' : 'rows');
/** The picker's 'top − bottom' bar (REVIEW S8-25 §3 나): each row's spread as a share (0 ~ 1) of the largest spread among the
 *  rows shown — null for a row without one (under two comparable); 0 when every spread is 0. */
export function spreadFracs(rows: ModelRow[]): (number | null)[] {
  const top = rows.reduce((a, r) => (r.spread != null && Number.isFinite(r.spread) && r.spread > a ? r.spread : a), 0);
  return rows.map((r) => (r.spread == null || !Number.isFinite(r.spread) ? null : top > 0 ? Math.max(0, r.spread) / top : 0));
}

// ── the groups kept with the window ('MODEL:EQ1,EQ2' — a group of another model is not used) ─────────────────────────────

export const groupsKey = (model: string, eqs: string[]) => (eqs.length ? `${model}:${eqs.join(',')}` : '');
export function groupsOf(v: unknown, model: string): string[] {
  const s = typeof v === 'string' ? v : '';
  const i = s.indexOf(':');
  return i > 0 && s.slice(0, i) === model ? s.slice(i + 1).split(',').filter(Boolean) : [];
}

export type Want = { size: number; trend: boolean; cam: boolean };
export const WANT0: Want = { size: 2, trend: false, cam: false };
/** The first groups by the window's options (the server's rule — REVIEW S8-24 §3 사, with the size · trend · camera set here):
 *  the comparable ones (with the trend ones when asked) without the camera-marked ones (unless asked) — `size` each when the
 *  pool holds 2 × size, else as many as half the pool holds (two or three → one each); a pool under two → the trend ones
 *  join (the same rule over them). Still under two: null. `loose` = a trend one is in a group. `rows` in ranking order. */
export function firstGroups(rows: RankRow[], w: Want): { good: string[]; low: string[]; loose: boolean } | null {
  const k = Math.max(1, Math.min(MAX_GROUP, Math.round(w.size) || 2));
  const tries: Level[][] = w.trend ? [['judge', 'trend']] : [['judge'], ['judge', 'trend']];
  const lv = new Map(rows.map((r) => [r.eq, r.level]));
  for (const levels of tries) {
    const pool = rows.filter((r) => levels.includes(r.level) && (w.cam || !r.cam)).map((r) => r.eq);
    const n = Math.min(k, Math.floor(pool.length / 2));
    if (n >= 1) { const good = pool.slice(0, n), low = pool.slice(pool.length - n); return { good, low, loose: [...good, ...low].some((e) => lv.get(e) === 'trend') }; }
  }
  return null;
}
/** The groups' members of the trend level (the chip '경향 포함' sits by the group that has one). */
export const trendIn = (rows: RankRow[], eqs: string[]) => eqs.some((e) => rows.find((r) => r.eq === e)?.level === 'trend');
/** [대표 bar 3D 나란히] (REVIEW S8-24 §2): each group's first equipment that has a representative bar — null for a group with none. */
export function repPair(g: { good: string[]; low: string[] }, has: (eq: string) => boolean): [string | null, string | null] {
  return [g.good.find(has) ?? null, g.low.find(has) ?? null];
}
export const isWant0 = (w: Want) => w.size === WANT0.size && w.trend === WANT0.trend && w.cam === WANT0.cam;

export type Move = 'good' | 'low' | 'none';
/** A press's popover: where the equipment can go — each group holds 1 ~ 4 (a move that would empty a group or fill one past
 *  four is off, why given as a term key). */
export function moveOff(g: { good: string[]; low: string[] }, eq: string, to: Move): string | null {
  const inG = g.good.includes(eq), inL = g.low.includes(eq);
  if (to === 'good') return inG ? 'baro.mf.move.already' : g.good.length >= MAX_GROUP ? 'baro.mf.move.full' : inL && g.low.length <= 1 ? 'baro.mf.move.empty' : null;
  if (to === 'low') return inL ? 'baro.mf.move.already' : g.low.length >= MAX_GROUP ? 'baro.mf.move.full' : inG && g.good.length <= 1 ? 'baro.mf.move.empty' : null;
  if (!inG && !inL) return 'baro.mf.move.out';
  return (inG ? g.good : g.low).length <= 1 ? 'baro.mf.move.empty' : null;
}
/** The groups after the move (unchanged when it is off). With no groups yet (too few equipments) a press starts them: the
 *  first equipment pressed into a group makes that group of one (the other stays empty — the window draws ① until both have one;
 *  a group of one cannot be emptied, only moved). */
export function moveEq(g: { good: string[]; low: string[] }, eq: string, to: Move): { good: string[]; low: string[] } {
  if (moveOff(g, eq, to)) return g;
  const good = g.good.filter((e) => e !== eq), low = g.low.filter((e) => e !== eq);
  if (to === 'good' && good.length < MAX_GROUP) good.push(eq);
  if (to === 'low' && low.length < MAX_GROUP) low.push(eq);
  return { good, low };
}

// ── ① the ranking band ──────────────────────────────────────────────────────────────────────────────────────────────────

export type Col = { row: RankRow; x: number; side: 'good' | 'low' | null };
export type BandLayout = { cols: Col[]; cannot: RankRow[]; w: number; scroll: boolean; y0: number; y1: number; boxes: { side: 'good' | 'low'; x0: number; x1: number }[]; cannotX: number };
/** ① a column's width (REVIEW S8-24 §3 가): the window's width spread over the columns (the folded box one of them) — 84 ~ 150 px;
 *  past 150 the band does not stretch further, under 84 it scrolls sideways. */
export const COL_MIN = 84, COL_MAX = 150;
export const bandCol = (n: number, avail: number, left: number) => Math.max(COL_MIN, Math.min(COL_MAX, Math.floor((avail - left - 8) / Math.max(1, n))));
/** The columns (ranked, the ones that cannot be told apart folded at the end unless `open`) · the scale (every roll's middle ·
 *  interval · the model's middle, padded, at least 4 %p) · the group boxes (a run of neighbouring columns of one group each). */
export function bandLayout(rows: RankRow[], groups: { good: string[]; low: string[] } | null, o: { colW: number; left: number; modelMid: number | null; open?: boolean; width?: number }): BandLayout {
  const shown = rows.filter((r) => r.level !== 'cannot' || o.open), cannot = o.open ? [] : rows.filter((r) => r.level === 'cannot');
  const side = (eq: string) => (groups?.good.includes(eq) ? 'good' : groups?.low.includes(eq) ? 'low' : null);
  const cols = shown.map((row, i) => ({ row, x: o.left + (i + 0.5) * o.colW, side: side(row.eq) }) as Col);
  let lo = Infinity, hi = -Infinity;
  const take = (v: number | null | undefined) => { if (v != null && Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } };
  for (const r of rows) { take(r.mid); take(r.lo); take(r.hi); r.roll_mids.forEach((m) => take(m.mid)); }
  take(o.modelMid);
  if (!Number.isFinite(lo)) { lo = 0; hi = 100; }
  const pad = Math.max(0.5, (hi - lo) * 0.08);
  let y0 = Math.floor(lo - pad), y1 = Math.ceil(hi + pad);
  if (y1 - y0 < 4) { const m = (y0 + y1) / 2; y0 = Math.floor(m - 2); y1 = y0 + 4; }
  const boxes: BandLayout['boxes'] = [];
  cols.forEach((c, i) => {
    if (!c.side) return;
    const last = boxes[boxes.length - 1];
    if (last && last.side === c.side && i > 0 && cols[i - 1].side === c.side) last.x1 = c.x + o.colW / 2;
    else boxes.push({ side: c.side, x0: c.x - o.colW / 2, x1: c.x + o.colW / 2 });
  });
  const n = cols.length + (cannot.length ? 1 : 0), need = o.left + n * o.colW, w = Math.max(need, o.width ?? 0);
  // (the folded box at the band's right end — 판 15 — when the band is wider than its columns)
  const cannotX = w - o.colW / 2;
  return { cols, cannot, w, scroll: rows.length > BAND_MAX || need > (o.width ?? Infinity), y0, y1, boxes, cannotX };
}

// ── ③ the waterfall (good mean → low mean) ─────────────────────────────────────────────────────────────────────────────

export type Step = { key: string; name: string; en: string | null; d: number; from: number; to: number; n: number; kind: 'factor' | 'others' | 'less' | 'lessOthers' | 'after' | 'closure' };
/** '경사 (Tilt)' → ['경사', 'Tilt'] (the server's names carry the English in brackets). */
export function splitName(s: string): [string, string | null] {
  const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(s);
  return m ? [m[1], m[2]] : [s, null];
}
/** ③ at most this many steps (REVIEW S8-24 §3 나). */
export const MAX_STEPS = 9;
const TOP_MORE = 5, TOP_LESS = 2;
/** The steps (REVIEW S8-24 §3 나): the five largest factors used more by the low group (the margin goes down by d) · '그 밖 n'
 *  (the rest summed) · the two largest used less (d < 0 — the margin goes up) · '그 밖 덜 씀' (the rest of those summed) · the
 *  closure (total − Σ d: what the factors do not account for — its own step, so the steps always end at the low group's mean).
 *  Never more than MAX_STEPS: when all five kinds are there, the fifth 'more' factor joins '그 밖' (nothing is dropped — the sum
 *  stays the margin difference). A 'rest' of exactly one known factor is shown by its name. from → to in margin %.
 *  REVIEW S8-24b §1-2: the factor steps close the two groups' difference at the grade layer (100 − Σ — always closed); the
 *  closure's 'after' part (the margin lost after the grade was decided — low − good) is then a named step of its own
 *  ('등급이 정해진 뒤 더 잃음') when |after| ≥ AFTER_MIN, and the grey step keeps the rest (capped · other · round · rest =
 *  closure − after); under AFTER_MIN the closure stays one grey step as before. The named step counts toward MAX_STEPS. */
export function waterfallSteps(w: Ready, goodMean: number): Step[] {
  const byKey = new Map(w.factors.map((f) => [f.key, f]));
  const top = [...w.top].sort((a, b) => b.d - a.d).slice(0, TOP_MORE);
  const restKeys = w.top.length > TOP_MORE ? [...w.top].sort((a, b) => b.d - a.d).slice(TOP_MORE).map((f) => f.key) : [];
  const more = { n: w.others.n + restKeys.length, d: w.others.d + restKeys.reduce((a, k) => a + (byKey.get(k)?.d ?? 0), 0), keys: [...w.others.keys, ...restKeys] };
  const lessAll = [...w.less].sort((a, b) => a.d - b.d);
  const less = lessAll.slice(0, TOP_LESS), lessRest = lessAll.slice(TOP_LESS);
  const lr = { n: lessRest.length, d: lessRest.reduce((a, f) => a + f.d, 0), keys: lessRest.map((f) => f.key) };
  const after = afterStep(w);
  const grey = w.closure == null ? null : after != null ? r4(w.closure - after) : w.closure;
  const hasClosure = grey != null && grey !== 0;
  const count = () => top.length + (more.n > 0 && more.d !== 0 ? 1 : 0) + less.length + (lr.n > 0 && lr.d !== 0 ? 1 : 0) + (after != null ? 1 : 0) + (hasClosure ? 1 : 0);
  while (count() > MAX_STEPS && top.length > 1) { const f = top.pop()!; more.n += 1; more.d += f.d; more.keys.unshift(f.key); }
  const out: Step[] = [];
  let at = goodMean;
  const add = (key: string, name: string, d: number, kind: Step['kind'], n = 1) => { const [a, en] = splitName(name); out.push({ key, name: a, en, d, from: at, to: at - d, n, kind }); at -= d; };
  for (const f of top) add(f.key, f.name, f.d, 'factor');
  if (more.n > 0 && more.d !== 0) {
    const one = more.n === 1 ? byKey.get(more.keys[0]) : undefined;
    if (one) add(one.key, one.name, more.d, 'factor'); else add('others', '', more.d, 'others', more.n);
  }
  for (const f of less) add(f.key, f.name, f.d, 'less');
  if (lr.n > 0 && lr.d !== 0) { if (lr.n === 1) add(lessRest[0].key, lessRest[0].name, lr.d, 'less'); else add('others_less', '', lr.d, 'lessOthers', lr.n); }
  if (after != null) add('after', '', after, 'after');
  if (hasClosure) add('closure', '', grey!, 'closure');
  return out;
}
/** ③ the 'after' part is a named step from this many %p (REVIEW S8-24b §1-2); under it, it stays in the grey step. */
export const AFTER_MIN = 0.3;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
/** The 'after' part drawn as its own step — its d (low − good: positive = the low group lost more after its grade) — or null (no
 *  closure · no parts or an older answer without the key · |d| under AFTER_MIN). */
export function afterStep(w: { closure: number | null; parts?: Parts | null }): number | null {
  const d = w.parts?.after?.d;
  return w.closure != null && d != null && Math.abs(d) >= AFTER_MIN ? d : null;
}
/** The grey step's tooltip (REVIEW S8-24 §3 아 · S8-24b §1-1): '어긋남 c %p = 100 을 넘게 쓴 bar n 개 d · 등급이 정해진 뒤 더 잃은 bar
 *  n 개 d · 그 밖 … n 개 d · 반올림 d' — the server's parts (they add up to the closure; a part with no bar left out · a 'rest' past
 *  0.005 said last). `split` (the grey step when the 'after' part is a step of its own — afterStep): c = closure − after and the
 *  'after' part left out. Without `split` (the head's mark): the whole closure, every part. Signed as the step's own label (the
 *  margin's change: − closure), so the tooltip and the bar read the same number. */
type Tr = (k: string, s?: Record<string, string | number>) => string;
type Sides = { good?: { off_big_pct?: number | null }; low?: { off_big_pct?: number | null } };
const signed = (v: number) => { const x = Math.round(-v * 100) / 100; return `${x > 0 ? '+' : ''}${(x === 0 ? 0 : x).toFixed(2)}`; };
export function closureTip(w: { closure: number | null; parts?: Parts | null } & Sides, tr: Tr, split = false): string {
  if (w.closure == null) return '';
  const p = w.parts;
  const share = bigShareLine(w, tr); // (REVIEW S8-24a §1: each side's share of bars off by more than 1 %p — a line of its own)
  const tail = share ? `\n${share}` : '';
  const after = split ? afterStep(w) : null;
  const c = after != null ? r4(w.closure - after) : w.closure;
  if (!p) return tr('baro.mf.closureTip0', { c: signed(c) }) + tail;
  const bits = PART_KEYS.filter((k) => (k === 'round' ? !!p.round : !(k === 'after' && after != null) && (p[k]?.n ?? 0) > 0))
    .map((k) => tr(`baro.mf.part.${k}`, { n: p[k].n, d: signed(p[k].d) }));
  if (Math.abs(p.rest) > 0.005) bits.push(tr('baro.mf.part.rest', { d: signed(p.rest) }));
  return tr('baro.mf.closureTip', { c: signed(c), parts: bits.join(' · ') }) + tail;
}
/** The named step's tooltip (REVIEW S8-24b §1-2): '등급이 정해진 뒤 더 잃음 d %p — …' with its bars on each side; '' when the
 *  step is not drawn. */
export function afterTip(w: { closure: number | null; parts?: Parts | null }, tr: Tr): string {
  const a = afterStep(w), p = w.parts?.after;
  if (a == null || !p) return '';
  return tr('baro.mf.afterTip', { d: signed(a), n: p.n, a: p.n_good, b: p.n_low });
}
/** REVIEW S8-24a §1: '요인의 합이 마진과 1 %p 넘게 다른 bar — 좋은 a % · 낮은 b %' (the server's per-side share) — '' when
 *  either side has none (an older answer · a side with no bar). */
export function bigShareLine(w: Sides, tr: Tr): string {
  const a = w.good?.off_big_pct, b = w.low?.off_big_pct;
  if (a == null || b == null) return '';
  return tr('baro.mf.bigShare', { a: pct1(a), b: pct1(b) });
}
/** ③ the closure over this many %p is said (the server's LOUD — app/eqview/modelfit.py). */
export const LOUD = 0.5;
/** The head's grey mark beside '마진 차' (REVIEW S8-24a §1 · S8-24b §1-3): '등급 뒤 더 잃음 x %p' (the 'after' part, signed — low −
 *  good) when |after| > LOUD; then '어긋남 y %p' (|what is left of the closure| — the whole closure when the 'after' mark is not
 *  shown) when that is > LOUD; both joined by ' · '; else ''. An answer without parts: '어긋남 |closure|' past LOUD as before. */
export function headMiss(a: Pick<Answer, 'waterfall'>, tr: Tr): string {
  const w = a.waterfall && a.waterfall.why === null ? a.waterfall : null;
  if (!w || w.closure == null) return '';
  const c = w.closure, af = w.parts?.after?.d;
  const bits: string[] = [];
  let rest = c;
  if (af != null && Math.abs(af) > LOUD) { bits.push(tr('baro.mf.num.after', { x: pp(af) })); rest = r4(c - af); }
  if (Math.abs(rest) > LOUD) bits.push(tr('baro.mf.num.miss', { x: pp(Math.abs(rest)) }));
  return bits.join(' · ');
}

// ── ④ the phenomena rows ───────────────────────────────────────────────────────────────────────────────────────────────

/** REVIEW S8-24a §2: a row stays strong only when the low group's hit-roll share is higher than the good group's (a side not
 *  seen counts as 0) — else it is drawn faint and says '낮은 무리에 더 많지 않음' (the dumbbell alone must not read 'because of'). */
export const phStrong = (r: { good: { pct: number | null }; low: { pct: number | null } }): boolean => (r.low.pct ?? 0) > (r.good.pct ?? 0);
/** REVIEW S8-25 §3 나: no row strong (every one '낮은 무리에 더 많지 않음') → ④ says it once at the top ('이 두 무리 사이에 더 많이
 *  나온 현상 없음') and the rows are only faint (not each said). False with no row. */
export const phNoneStrong = (rows: { good: { pct: number | null }; low: { pct: number | null } }[]): boolean => rows.length > 0 && rows.every((r) => !phStrong(r));
/** Σ d of the steps (= total when the closure is a step). */
export const stepsSum = (s: Step[]) => s.reduce((a, x) => a + x.d, 0);

// ── ② the histograms on the shared axis ────────────────────────────────────────────────────────────────────────────────

/** The shared margin axis of ③ and ②: the two means, the steps' ends and the bulk of both histograms (their 2 ~ 98 % — far
 *  tails are counted beside it, not drawn), padded; at least 4 %p. */
export function sharedAxis(m: Margins, steps: Step[]): { y0: number; y1: number } {
  const vals: number[] = [];
  for (const s of steps) vals.push(s.from, s.to);
  for (const side of [m.good, m.low]) if (side?.mean != null) vals.push(side.mean);
  if (m.lo != null) {
    const n = (m.good?.counts.length ?? m.low?.counts.length ?? 0);
    const tot = [...Array(n).keys()].map((i) => (m.good?.counts[i] ?? 0) + (m.low?.counts[i] ?? 0));
    const all = tot.reduce((a, b) => a + b, 0);
    if (all > 0) {
      let c = 0, a = -1, b = -1;
      tot.forEach((v, i) => { const was = c; c += v; if (a < 0 && c / all > 0.02) a = i; if (b < 0 && was / all < 0.98 && c / all >= 0.98) b = i; });
      if (a >= 0) vals.push(m.lo + a * m.step);
      if (b >= 0) vals.push(m.lo + (b + 1) * m.step);
    }
  }
  if (!vals.length) return { y0: 0, y1: 100 };
  let lo = vals.reduce((a, b) => (b < a ? b : a), Infinity), hi = vals.reduce((a, b) => (b > a ? b : a), -Infinity);
  const pad = Math.max(0.3, (hi - lo) * 0.06);
  lo -= pad; hi += pad;
  if (hi - lo < 4) { const c = (hi + lo) / 2; lo = c - 2; hi = c + 2; }
  return { y0: Math.floor(lo * 2) / 2, y1: Math.ceil(hi * 2) / 2 };
}
/** One side's bars on the axis: each bin's [from, to] margin and its width share of the side's largest bin (0 ~ 1) — the
 *  bins outside [y0, y1] are counted apart (below · above). */
export function histBars(side: Side | null, lo: number | null, step: number, y0: number, y1: number): { bars: { a: number; b: number; w: number; n: number }[]; below: number; above: number } {
  if (!side || lo == null) return { bars: [], below: 0, above: 0 };
  const top = side.counts.reduce((a, b) => (b > a ? b : a), 0);
  let below = 0, above = 0;
  const bars: { a: number; b: number; w: number; n: number }[] = [];
  side.counts.forEach((n, i) => {
    const a = lo + i * step, b = a + step;
    if (!n) return;
    if (b <= y0) { below += n; return; }
    if (a >= y1) { above += n; return; }
    bars.push({ a: Math.max(a, y0), b: Math.min(b, y1), w: top ? n / top : 0, n });
  });
  return { bars, below, above };
}

// ── the head's numbers · the reading line ────────────────────────────────────────────────────────────────────────────

export type Head = { diff: number | null; badGood: number | null; badLow: number | null; top2: string[] };
/** The four numbers (§3-3): the margin difference (good − low %p — the waterfall's total) · B or worse a → b % · the two
 *  largest factors (the fourth — explained by phenomena — is 0.7.1's). */
export function headNums(a: Answer): Head {
  const w = a.waterfall && a.waterfall.why === null ? a.waterfall : null;
  const g = a.margins?.good, l = a.margins?.low;
  const diff = w?.total ?? (g?.mean != null && l?.mean != null ? Math.round((g.mean - l.mean) * 1e4) / 1e4 : null);
  return { diff, badGood: g?.bad_b ?? null, badLow: l?.bad_b ?? null, top2: (w?.top ?? []).slice(0, 2).map((f) => splitName(f.name)[0]) };
}

/** ④ the impact marks (REVIEW S8-24 §3 라): the low group's equipments all in one state → that one mark (eq null) · else one
 *  per equipment, named. null — the phenomenon has none in 영향 보기. */
export function impactMarks(imp: Record<string, string | null> | null): { eq: string | null; s: string | null }[] | null {
  if (!imp) return null;
  const e = Object.entries(imp);
  if (!e.length) return null;
  return e.every(([, s]) => s === e[0][1]) ? [{ eq: null, s: e[0][1] }] : e.map(([eq, s]) => ({ eq, s }));
}

/** ④ size unit per phenomenon (eqview/measure._read): settle · radius · sway = µm · cam_noise = × (its ratio) · others none. */
export const sizeUnit = (k: string): string => (k === 'settle' || k === 'radius' || k === 'sway' ? ' µm' : k === 'cam_noise' ? ' ×' : '');
export const pct1 = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 10) / 10}`);
export const pp = (v: number | null | undefined, sign = false) => (v == null ? '—' : `${sign && v > 0 ? '+' : ''}${(Math.round(v * 100) / 100).toFixed(2)}`);
/** 'YYYY-MM-DD…' → 'MM/DD'. */
export const mmdd = (s: string | null | undefined) => (s && s.length >= 10 ? `${s.slice(5, 7)}/${s.slice(8, 10)}` : '');

/** 검토 S8-27c ③: a step's English name '(…)' in its slot — one line when it fits (≈ 0.6 em a letter), else two lines broken at the
 *  space or hyphen nearest its middle (the hyphen kept on the first line): '(Rotation jitter)' → '(Rotation' · 'jitter)' — two long
 *  names next to each other ran together. A name with no place to break stays one line. */
export function enLines(en: string, room: number, px: number): string[] {
  const s = `(${en})`;
  if (s.length * px * 0.6 <= room) return [s];
  let at = -1;
  for (let i = 1; i < s.length - 1; i++) if ((s[i] === ' ' || s[i] === '-') && (at < 0 || Math.abs(i - s.length / 2) < Math.abs(at - s.length / 2))) at = i;
  if (at < 0) return [s];
  return s[at] === '-' ? [s.slice(0, at + 1), s.slice(at + 1)] : [s.slice(0, at), s.slice(at + 1)];
}

/** 검토 S8-27c ④ · rc10_todo 3b M4 (사양 §4 '① 설비 올림'): what ② ③ draw faintly for the equipment under the pointer — its whole
 *  spread, not the middle line only: the band lo ~ hi (its interval, as ①'s whisker) and each roll's middle (①'s small dots) — the
 *  answer's own numbers (no new calculation). A band missing an end → null; rolls without a number left out. */
export function hoverMarks(r: Pick<RankRow, 'mid' | 'lo' | 'hi' | 'roll_mids'>): { mid: number; band: [number, number] | null; rolls: number[] } {
  const band: [number, number] | null = r.lo != null && r.hi != null && Number.isFinite(r.lo) && Number.isFinite(r.hi) ? [Math.min(r.lo, r.hi), Math.max(r.lo, r.hi)] : null;
  return { mid: r.mid, band, rolls: (r.roll_mids ?? []).map((x) => x.mid).filter((v) => v != null && Number.isFinite(v)) };
}

/** 검토 S8-27c ④ · rc10_todo 3b M4 (사양 §3-1 '무리의 칸은 양 끝에 붙어 늘 보임'): ① scrolled sideways — each group box wholly
 *  outside the shown part [view, view + width] pinned to the side it went out of (left · right); a box partly shown is not pinned. */
export function pinBoxes(boxes: { side: 'good' | 'low'; x0: number; x1: number }[], view: number, width: number): { i: number; side: 'good' | 'low'; at: 'left' | 'right' }[] {
  const out: { i: number; side: 'good' | 'low'; at: 'left' | 'right' }[] = [];
  boxes.forEach((b, i) => { if (b.x1 <= view) out.push({ i, side: b.side, at: 'left' }); else if (b.x0 >= view + width) out.push({ i, side: b.side, at: 'right' }); });
  return out;
}
