// rc9 '비슷한 것 찾기 (시험)' (S8_rc9_step0_similar): the switch, the answers' shapes, the server addresses and the pure
// layout of §1 [이상 bar] — the band (bars in order, rolls joined), the far-order rows, the head's counts. No threshold is
// fixed: rows are put in order and 2 × · 3 × are scale marks only. The body (baro/similarBody) draws.
import type { Analysis } from './server';

/** The one switch (similarOn): off → its open command says '시험 — 꺼짐'. */
export const SIMILAR = { on: true };

export const MARK2 = 2, MARK3 = 3;
/** A stop worth a dashed line (minutes — the roll files' own 'restart' gap). */
export const GAP_MIN = 30;
/** The far-order table's page (20 rows + 더 보기). */
export const FAR_PAGE = 20;

export type OddBar = { uid: string; label: string | null; order: number; s: number | null; s_ep: number | null; r: number | null; gap: number | null;
  restart: boolean; why: string | null; layers_off: boolean; status: string | null; t0?: string | null };
export type OddRoll = { roll: string; t0: string | null; n: number; bars: OddBar[] };
export type OddAnswer = { state: 'ready'; eq: string; model: string; signals: number[]; n_rolls_all: number; rolls: OddRoll[]; n_bars: number; n_scored: number;
  over2: number; over3: number; over2_ep: number; over3_ep: number; restart2: number; cut: { n_rolls: number; n_bars: number } | null }
  | { state: 'missing'; n_rolls: number; est_s: number | null; on: boolean };
export type BarShape = { state: 'ready'; uid: string; roll: string; n: number; signals: number[]; x: (number[] | null)[]; P_roll?: (number[] | null)[]; band?: (number[] | null)[][] }
  | { state: 'missing' | 'none' };

export type ScoreKey = 's' | 's_ep';

const enc = (o: Record<string, string>) => new URLSearchParams(o).toString();
export const SIMILAR_ODD: Analysis = {
  url: (q) => `/eqview/similar/odd?${enc({ eq: String(q.cond?.eq ?? ''), model: String(q.cond?.model ?? ''), rolls: ((q.cond?.rolls as string[]) ?? []).join(','),
    cams: String(q.cond?.cams ?? '1111'), axes: String(q.cond?.axes ?? 'xy') })}`,
};
export const SIMILAR_BAR: Analysis = {
  url: (q) => `/eqview/similar/bar?${enc({ eq: String(q.cond?.eq ?? ''), model: String(q.cond?.model ?? ''), roll: String(q.cond?.roll ?? ''), uid: String(q.cond?.uid ?? ''),
    cams: String(q.cond?.cams ?? '1111'), axes: String(q.cond?.axes ?? 'xy') })}`,
};

export type NearRow = { eq: string; model: string; times: number | null; d: number; r: number | null; size: number | null; n_rolls: number | null; agree: number | null };
export type NearAnswer = { state: 'ready'; signals: number[]; cross: boolean; me: { eq: string; model: string; why: string | null; n_rolls?: number; n_bars?: number; agree?: number | null; floor?: number | null };
  near: NearRow[]; left: { eq: string; model: string; why: string; n_rolls: number | null; agree: number | null }[]; missing: { eq: string; model: string }[] }
  | { state: 'missing'; n_rolls: number; est_s: number | null; on: boolean };
export const SIMILAR_NEAR: Analysis = {
  url: (q) => `/eqview/similar/near?${enc({ eq: String(q.cond?.eq ?? ''), model: String(q.cond?.model ?? ''), cams: String(q.cond?.cams ?? '1111'), axes: String(q.cond?.axes ?? 'xy'), cross: q.cond?.cross ? '1' : '0' })}`,
};

/** [찾기]'s bottom line: the nearest (the answer's order — small times first) and how many other models of the same equipment. */
export function nearLine(d: Extract<NearAnswer, { state: 'ready' }>): { first: NearRow | null; sameEq: number } {
  return { first: d.near.find((x) => x.times != null) ?? null, sameEq: d.near.filter((x) => x.eq === d.me.eq && x.model !== d.me.model).length };
}

/** The cameras' key ('1111' — FP1 ~ FP4) with one turned; never all off (the last one stays on). */
export function toggleCam(cams: string, i: number): string {
  const a = (cams.length === 4 ? cams : '1111').split('');
  a[i] = a[i] === '1' ? '0' : '1';
  return a.includes('1') ? a.join('') : cams;
}

/** The signal's name (0 ~ 7 — FP1 X … FP4 X · FP1 Y … FP4 Y: the roll file's order). */
export const signalName = (s: number) => `FP${(s % 4) + 1} ${s < 4 ? 'X' : 'Y'}`;

export type BandDot = { i: number; uid: string; roll: string; order: number; s: number | null; kind: 'dot' | 'short' | 'none'; restart: boolean; layersOff: boolean; over: boolean; label: string };
export type Band = { dots: BandDot[]; rolls: { at: number; roll: string }[]; gaps: { at: number; min: number }[]; top: number; n: number };

/** ① the band: bars in order, the rolls joined (a roll's first bar = its boundary) · the stops of GAP_MIN minutes or more ·
 *  the bars ended short (no score — the ✕ row) · the top of the scale (at least 3, so the 1 · 2 · 3 marks show). */
export function bandOf(d: Extract<OddAnswer, { state: 'ready' }>, key: ScoreKey): Band {
  const dots: BandDot[] = [], rolls: Band['rolls'] = [], gaps: Band['gaps'] = [];
  let i = 0, top = MARK3;
  for (const r of d.rolls) {
    rolls.push({ at: i, roll: r.roll });
    for (const b of r.bars) {
      const s = b[key];
      if (b.gap != null && b.gap >= GAP_MIN && i > 0) gaps.push({ at: i, min: Math.round(b.gap) });
      const short = b.why === '층 수 부족';
      dots.push({ i, uid: b.uid, roll: r.roll, order: b.order, s, kind: short ? 'short' : s == null ? 'none' : 'dot', restart: b.restart, layersOff: b.layers_off,
        over: s != null && s >= MARK2, label: b.label || b.uid });
      if (s != null && s > top) top = s;
      i++;
    }
  }
  return { dots, rolls, gaps, top, n: i };
}

export type FarRow = OddBar & { roll: string; score: number };
/** ② the far order: the scored bars, the largest first (ties: the later roll · bar first — what came last is looked at). */
export function farRows(d: Extract<OddAnswer, { state: 'ready' }>, key: ScoreKey): FarRow[] {
  const out: FarRow[] = [];
  d.rolls.forEach((r) => r.bars.forEach((b) => { const s = b[key]; if (s != null) out.push({ ...b, roll: r.roll, score: s }); }));
  const at = new Map(d.rolls.map((r, k) => [r.roll, k]));
  return out.sort((a, b) => b.score - a.score || (at.get(b.roll) ?? 0) - (at.get(a.roll) ?? 0) || b.order - a.order);
}

/** The head's numbers: bars · the scored (m — the share's denominator: a bar ended short has no score) · over 2 × (its share
 *  of the scored) · over 3 × · of those over 2 ×, after a stop (restarted). */
export function headOf(d: Extract<OddAnswer, { state: 'ready' }>, key: ScoreKey): { n: number; m: number; a: number; p: number; b: number; c: number } {
  let a = 0, b = 0, c = 0, m = 0;
  for (const r of d.rolls) for (const x of r.bars) {
    const s = x[key];
    if (s == null) continue;
    m++;
    if (s >= MARK2) { a++; if (x.restart) c++; }
    if (s >= MARK3) b++;
  }
  return { n: d.n_bars, m, a, p: m ? Math.round((1000 * a) / m) / 10 : 0, b, c };
}

/** The rolls the [이상 bar] tab narrows to: the picked rolls (marks) · only bars picked → the rolls it had (a bar pressed in
 *  the band does not undo the narrowing) · nothing → all. */
export function narrowRolls(marks: { kind: string; id: string }[], prev: string[]): string[] {
  const rs = marks.filter((m) => m.kind === 'roll').map((m) => m.id.split('|').slice(2).join('|'));
  if (rs.length) return rs;
  return marks.length && marks.every((m) => m.kind === 'bar') ? prev : [];
}

// ---- §2 [찾기] — the common shapes drawn (left top) ----------------------------------------------------------------------

export type ShapeRows = (number[] | null)[];
export type ShapesAnswer = { state: 'ready'; eq: string; model: string; signals: number[];
  me: { P_ep: ShapeRows; band?: ShapeRows[]; n_rolls: number | null; n_bars: number | null; agree: number | null };
  others: { eq: string; model: string; P_ep: ShapeRows }[]; missing: { eq: string; model: string }[] }
  | { state: 'missing'; n_rolls: number; est_s: number | null; on: boolean }
  | { state: 'none'; why: string | null };
export const SIMILAR_SHAPES: Analysis = {
  url: (q) => `/eqview/similar/shapes?${enc({ eq: String(q.cond?.eq ?? ''), model: String(q.cond?.model ?? ''), others: ((q.cond?.others as string[]) ?? []).join(','),
    cams: String(q.cond?.cams ?? '1111'), axes: String(q.cond?.axes ?? 'xy') })}`,
};

/** The neighbours drawn over the common shape (blue) — at most three. */
export const NEAR_MAX = 3;
/** The overlay at first (S8-21 ⑤-b): the nearest by 꼴 거리 — the answer's order (rows with a number first) — up to `max`;
 *  rows without a number ('—') are not taken. */
export function nearFirst(rows: { eq: string; model: string; times: number | null }[], max = NEAR_MAX): string[] {
  return rows.filter((x) => x.times != null).slice(0, max).map((x) => `${x.eq}|${x.model}`);
}
/** A table row pressed: its group in or out of the overlay ('eq|model'); a fourth pushes the oldest out. */
export function toggleNear(list: string[], key: string, max = NEAR_MAX): string[] {
  if (list.includes(key)) return list.filter((x) => x !== key);
  const out = list.concat([key]);
  return out.length > max ? out.slice(out.length - max) : out;
}

// ---- §3 [모양의 관리도] ----------------------------------------------------------------------------------------------------

export type ChartRoll = { roll: string; t0: string | null; n: number | null; n_use: number | null; d: number | null; q: number | null; times: number | null;
  out: boolean; since: number | null; since_at?: string };
export type ChartEpoch = { at: string; source: 'epoch' | 'record'; how: string; memo?: string };
export type ChartAnswer = { state: 'ready'; eq: string; model: string; signals: number[]; rolls: ChartRoll[]; mid: number | null; limit: number | null; limit_um: number | null;
  few: boolean; why: string | null; /** why 'few': the rolls with a shape (under two — no chart) */ n_shaped?: number; epochs: ChartEpoch[]; n_out: number; last_out: string | null; shift: { at: string; n: number }[] }
  | { state: 'missing'; n_rolls: number; est_s: number | null; on: boolean };
export const SIMILAR_CHART: Analysis = {
  url: (q) => `/eqview/similar/chart?${enc({ eq: String(q.cond?.eq ?? ''), model: String(q.cond?.model ?? ''), cams: String(q.cond?.cams ?? '1111'), axes: String(q.cond?.axes ?? 'xy') })}`,
};

/** An ISO time as milliseconds (local — only compared with each other); '…T08' is read as '…T08:00'. NaN: none. */
export function whenMs(s: string | null | undefined): number {
  if (!s) return NaN;
  let v = String(s).trim().replace(' ', 'T').replace(/Z$/, '');
  if (/T\d{2}$/.test(v)) v += ':00';
  return Date.parse(v);
}
/** 'mm/dd' of an ISO time ('' when none). */
export const mmdd = (s: string | null | undefined) => (s && s.length >= 10 ? `${s.slice(5, 7)}/${s.slice(8, 10)}` : '');

export type EpochSpot = ChartEpoch & { pos: number };
/** Where each boundary falls among the rolls (time order · equal spacing): between the last roll started before it and the
 *  first from it (pos = k − 0.5). Before the first roll or after the last: not drawn. */
export function epochSpots(rolls: ChartRoll[], epochs: ChartEpoch[]): EpochSpot[] {
  const ts = rolls.map((r) => whenMs(r.t0));
  const out: EpochSpot[] = [];
  for (const e of epochs) {
    const a = whenMs(e.at);
    if (Number.isNaN(a)) continue;
    const k = ts.findIndex((x) => !Number.isNaN(x) && x >= a);
    if (k > 0) out.push({ ...e, pos: k - 0.5 });
  }
  return out;
}

/** The scale's top: the largest times, the limit, at least 2 (so the middle line 1 sits inside). */
export function chartTop(d: Extract<ChartAnswer, { state: 'ready' }>): number {
  const m = d.rolls.reduce((a, r) => (r.times != null && r.times > a ? r.times : a), 2);
  return Math.max(m, d.limit ?? 0) * 1.08;
}

/** The reading line (not a verdict): the rolls outside · the latest one's mm/dd · a boundary followed at once by rolls outside. */
export function chartRead(d: Extract<ChartAnswer, { state: 'ready' }>): { n: number; last: string; shift: { at: string; n: number } | null } {
  return { n: d.n_out, last: mmdd(d.last_out), shift: d.shift.length ? d.shift[d.shift.length - 1] : null };
}

// ---- §4 공통 모양 3D — the common shape stacked as one bar of 40 cells ------------------------------------------------------

/** [40][4][2] µm: per cell the four cameras' (dx, dy) — the cameras in the signals' order (FP1 ~ FP4 = TL · BL · TR · BR). */
export type Corners = [number, number][][];
export type Shape3DAnswer = { state: 'ready'; eq: string; model: string; bins: number; cams: string[]; corners: Corners; band?: Corners[]; n_layers: number | null;
  n_bars: number | null; n_rolls: number | null; uid: string | null; roll?: Corners | null; roll_name?: string; roll_n?: number | null; roll_why?: string }
  | { state: 'missing'; n_rolls: number; est_s: number | null; on: boolean }
  | { state: 'none'; why: string | null };
export const SIMILAR_SHAPE3D: Analysis = {
  url: (q) => `/eqview/base/shape?${enc({ eq: String(q.cond?.eq ?? ''), model: String(q.cond?.model ?? ''), roll: String(q.cond?.roll ?? '') })}`,
};

/** The 3D's corner columns (l1 ~ l4 = TL · TR · BR · BL — lib/geometry) from the answer's cameras (TL · BL · TR · BR). */
const CAM_OF: Record<string, string> = { l1: 'TL', l2: 'TR', l3: 'BR', l4: 'BL' };

/** A fake bar's layers: one layer per cell (layer_idx 1 ~ 40), d = the cell's corners; the other series empty (zeros · no
 *  suspect corner) — what Bar3D draws from. Cameras named otherwise than the four corners: null. */
export function shapeLayers(corners: Corners, cams: string[] = ['TL', 'BL', 'TR', 'BR']) {
  const n = corners.length, z = () => corners.map(() => 0);
  const d: Record<string, number[]> = {};
  for (const [col, name] of Object.entries(CAM_OF)) {
    const c = cams.indexOf(name);
    if (c < 0) return null;
    d[`${col}_x`] = corners.map((row) => row[c]?.[0] ?? NaN);
    d[`${col}_y`] = corners.map((row) => row[c]?.[1] ?? NaN);
  }
  return { layer_idx: corners.map((_, k) => k + 1), d, tx: z(), ty: z(), rot: z(), shear: z(), dx: z(), dy: z(), residual: z(), outlier_corner: corners.map(() => -1),
    grade: null, odd: null, n };
}

/** The height: 40 cells drawn as the middle layer count when the layer thickness is known (zScale = n ÷ 40); unknown → 1
 *  (the display's usual height, as any bar without it). */
export function shapeZ(nLayers: number | null, bins: number, thicknessUm: number | null | undefined): number {
  return thicknessUm != null && nLayers != null && nLayers > 0 && bins > 0 ? nLayers / bins : 1;
}
