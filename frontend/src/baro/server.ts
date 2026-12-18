import { AskError, type Answer, type Job, type Question, type Server } from '../core/results/types';
import { EQVIEW_CTX } from './ctx';
import { EQVIEW_PARTS } from './partcmpOptions';
import { unitsOfKey } from '../core/targets';
import { EQVIEW_MAP, EQVIEW_QUALITY } from './eqview/question';
import { EQVIEW_CELL } from './eqview/CellCard';
import { EQVIEW_RECORDS, EQVIEW_ROLLMARKS } from './eqview/timelineMarks';
import { EQVIEW_BEFOREAFTER, EQVIEW_CHANGES, EQVIEW_CONTROL } from './eqview/control';
import { EQVIEW_LEVELS } from './eqlevelsBody';
import { EQVIEW_PARETO } from './eqparetoBody';
import { EQVIEW_PROFILES } from './eqfactorsBody';
import { EQVIEW_CANDIDATES } from './eqcandBody';
import { EQVIEW_RELATION } from './relationBody';
import { EQVIEW_RELPOINTS } from './relationPoints';
import { EQVIEW_FLOWMANY } from './causeflowBody';
import { ASSUME_RUN } from './whatifBody';
import { EQVIEW_IMPACT } from './impactBody';
import { SIMILAR_BAR, SIMILAR_CHART, SIMILAR_NEAR, SIMILAR_ODD, SIMILAR_SHAPE3D, SIMILAR_SHAPES } from './similar';
import { MODELFIT_Q, MODELS_Q } from './modelfit';
import { noteStamp } from './dataStamp';
// The process side's reads from the server: the datasets for the explorer's roots (step 2 ①), and the result adapter
// (core/results `Server` — step 3, ARCH_04 7 "물음 → 주소"): a registered analysis turns a question into the address of
// the endpoint it is now (and, for a long one, the job that prepares it first). The answers' stamps come in headers
// (X-Anda-Data · X-Anda-Boot); the jobs list and one job's waiting places are /q/jobs (backend app/qapi.py).
export type Dataset = { id: string; name: string; n_bars: number; default?: boolean; dummyReload?: boolean; /** G9 §3: when it last changed (a workspace file compares it) */ updated?: string | null };

export async function readDatasets(): Promise<Dataset[]> {
  const r = await fetch('/api/datasets');
  if (!r.ok) throw new Error(`${r.status}`);
  const v = (await r.json()) as unknown;
  if (!Array.isArray(v)) throw new Error('not a list');
  return v.map((d) => ({ id: String(d.id), name: String(d.name), n_bars: Number(d.n_bars) || 0, default: !!d.default, dummyReload: !!d.dummy_reload, updated: typeof d.updated === 'string' ? d.updated : null }));
}

/** A registered analysis: the address of its answer (with `?dataset=` of the question's root), and for a long one the
 *  address that starts the job preparing it (`POST`, the old frames' /jobs/prepare — a 2판 place waits on it). */
export type Analysis = { url(q: Question, piece: string): string; prepare?(q: Question): string };

/** The rolls of a question's target, grouped by equipment and model — the old endpoints take one of each. */
export function rollsOf(q: Question): { eq: string; product: string; rolls: string[] } | null {
  const rs = unitsOfKey(q.target).map((u) => u.ref).filter((r) => r.kind === 'roll');
  if (!rs.length) return null;
  const [eq, product] = rs[0].id.split('|');
  return { eq, product, rolls: rs.map((r) => r.id.split('|').slice(2).join('|')) };
}

const enc = encodeURIComponent;
/** The bars left out by the analysis condition (`exclude` — none: no parameter, as the old api). */
const ex = (q: Question): string => { const e = (q.opt?.exclude as string[] | undefined) ?? []; return e.length ? `&exclude=${enc(e.join(','))}` : ''; };
/** The bar of a question's target (the first unit — a window pages one bar at a time). */
export function barOf(q: Question): string | null {
  const b = unitsOfKey(q.target).map((u) => u.ref).find((r) => r.kind === 'bar');
  return b ? b.id : null;
}
/** The model of a question's target (③'s cards — 5단계 차례 2): `EQ|P` → its equipment and model. */
export function modelOf(q: Question): { eq: string; product: string } | null {
  const m = unitsOfKey(q.target).map((u) => u.ref).find((r) => r.kind === 'product');
  if (!m) return null;
  const [eq, product] = m.id.split('|');
  return { eq, product };
}
const withDs = (u: string, root: string) => `${u}${u.includes('?') ? '&' : '?'}dataset=${enc(root)}`;

/** The analyses the 2판 asks now (more come with their windows). */
export const ANALYSES: Record<string, Analysis> = {
  // 7단계 차례 1: the phenomenon maps (A · B + the split) — baro/eqview/question (the one place their question is made)
  'eqview.map': EQVIEW_MAP,
  'eqview.ctx': EQVIEW_CTX, // (7-나 걸음 1 — a roll · Bar window's context, read only · baro/ctx)
  'eqview.quality': EQVIEW_QUALITY, // (7단계 차례 1 걸음 4-2 — the grid's quality colour)
  'eqview.cell': EQVIEW_CELL, // (걸음 6 — a map cell's rolls)
  'eqview.rollmarks': EQVIEW_ROLLMARKS, 'eqview.records': EQVIEW_RECORDS, // (차례 3 걸음 3 — the timeline's marks)
  'eqview.parts': EQVIEW_PARTS, // (검토 S7-59a — 성분 비교)
  'assume.run': ASSUME_RUN, // (만약 보기 걸음 3)
  'eqview.impact': EQVIEW_IMPACT, // (영향 보기 걸음 2)
  'eqview.similar.odd': SIMILAR_ODD, 'eqview.similar.bar': SIMILAR_BAR, 'eqview.similar.near': SIMILAR_NEAR, 'eqview.similar.shapes': SIMILAR_SHAPES, 'eqview.similar.chart': SIMILAR_CHART, 'eqview.base.shape': SIMILAR_SHAPE3D, // (rc9 비슷한 것 찾기 (시험) §1 · §2 · §3 · §4)
  'eqview.modelfit': MODELFIT_Q, // (rc9 모델 맞춤 보기 (시험) — U-215)
  'eqview.modelfit.models': MODELS_Q, // (REVIEW S8-24 §3 자: the model picker)
  'eqview.control': EQVIEW_CONTROL, 'eqview.changes': EQVIEW_CHANGES, 'eqview.beforeafter': EQVIEW_BEFOREAFTER, 'eqview.levels': EQVIEW_LEVELS, 'eqview.pareto': EQVIEW_PARETO, 'eqview.profiles': EQVIEW_PROFILES, 'eqview.candidates': EQVIEW_CANDIDATES, 'eqview.relation': EQVIEW_RELATION, 'eqview.relation.points': EQVIEW_RELPOINTS, 'eqview.flowmany': EQVIEW_FLOWMANY, // (걸음 5 — the control chart · the timeline's change points)
  // 7단계 차례 7 걸음 4 (R5 — 원인의 한 줄): the cause answer of a target's rolls, read only — a roll · Bar window shows its line
  // (7-나) and never starts the computation itself (its reader asks with { start: 'ask' }); the address is the old one
  'cause.line': { url: (q) => { const r = rollsOf(q); if (!r) throw new AskError('no roll', false); return `/equipments/${enc(r.eq)}/cause?rolls=${enc(r.rolls.join(','))}${ex(q)}`; } },
  // the FP run chart (step 4's first model window — its options: value · ma …)
  // (step 7: every option of the computation — the old endpoint's own names; the piece `pts:<n>` = the points a row draws)
  fprun: {
    url: (q, piece) => {
      const r = rollsOf(q)!; const o = q.opt ?? {};
      const p = new URLSearchParams({ product: r.product, rolls: r.rolls.join(',') });
      for (const k of ['value', 'ng', 'layers', 'ma', 'ma_by', 'limits', 'rows', 'part', 'dummy']) if (o[k] != null && o[k] !== '') p.set(k, String(o[k]));
      p.set('max_points', /^pts:(\d+)$/.exec(piece)?.[1] ?? '2000');
      return `/equipments/${enc(r.eq)}/fp-run?${p}`;
    },
  },
  // ④ FP 차트 (5단계 차례 1 걸음 7): the bar (its layers · cameras — in the parity shown), its FP series (the value kind),
  // its camera segments (the overlay 'segs') — the old endpoints, asked by the frame's store
  bar: { url: (q) => `/bar?${new URLSearchParams({ uid: barOf(q)!, ref: 'datum', mode: String(q.opt?.mode ?? 'all') })}` },
  fpseries: { url: (q) => `/bars/u/${enc(barOf(q)!)}/fp-series?value=${enc(String(q.opt?.value ?? 'rel'))}` },
  camsegs: { url: (q) => `/bars/u/${enc(barOf(q)!)}/segments?cams=true` },
  // (검토 S7-56b §1-1 · B10: rc8's result bundle of a bar — the trend segments the 3D's component view splits by · rc8's api.results)
  barresults: { url: (q) => `/bars/u/${enc(barOf(q)!)}/results` },
  // (rc8 판 11: the bar's context — its usual bands · stops · recurring events · flags — the conclusion page's panels)
  barctx: { url: (q) => `/bars/u/${enc(barOf(q)!)}/context` },
  // 6단계 형상 지수 (U-140 · 걸음 2): the bar's indices against its equipment x model's usual — app/barnorm
  barnorm: { url: (q) => `/bars/u/${enc(barOf(q)!)}/norm` },
  // 6단계 결론: the bar's one-line conclusion (the rule table — app/conclude.py)
  barconcl: { url: (q) => `/bars/u/${enc(barOf(q)!)}/conclusion` },
  // (the window's every bar at once — one table: the paged bars, given in the question's options)
  barsnorm: { url: (q) => `/bars/norm?uids=${enc(((q.opt?.uids as string[]) ?? []).join(','))}` },
  // ③'s cards (5단계 차례 2): the model's matrix (every roll — the cards choose theirs) · its bars (롤 요약) · the rolls' one-line
  // conclusion (롤 요약 — 1 ~ 5 rolls). The old endpoints.
  matrix: { url: (q) => { const m = modelOf(q)!; const p = new URLSearchParams({ product: m.product, metric: String(q.opt?.metric ?? 'final_grade'), col_mode: String(q.opt?.col_mode ?? 'bar') }); for (const k of ['from', 'to']) if (q.opt?.[k]) p.set(k, String(q.opt[k])); return `/equipments/${enc(m.eq)}/matrix?${p}`; } }, // (3-가 걸음 7: the group's period)
  bars: { url: (q) => { const m = modelOf(q)!; return `/equipments/${enc(m.eq)}/bars?product=${enc(m.product)}`; } },
  // 5단계 차례 4: 풀링 추세 — the model's pooled windows (index · k) and its ribbon (the bars' order and times: the period's first · last)
  pooled: { url: (q) => { const m = modelOf(q)!; return `/equipments/${enc(m.eq)}/pooled?${new URLSearchParams({ metric: String(q.opt?.metric ?? 'scale_profile'), k: String(q.opt?.k ?? 10), product: m.product })}`; } },
  ribbon: { url: (q) => { const m = modelOf(q)!; return `/equipments/${enc(m.eq)}/ribbon?metric=Tilt&product=${enc(m.product)}`; } },
  // 마진·Grade — its index against the margin for the rolls (picked · else the rolls shown) and, pressed, the rolls' what-if
  margingrade: { url: (q) => { const m = modelOf(q)!; const rs = ((q.opt?.rolls as string[]) ?? []).join(','); return `/equipments/${enc(m.eq)}/margin-grade?${new URLSearchParams({ product: m.product, metric: String(q.opt?.metric ?? 'Tilt'), ...(rs ? { rolls: rs } : {}) })}`; } },
  // 5단계 차례 5: 품질 사슬 — one roll's (the conclusion's roll first; the others with its answer's index — rc8's)
  qualitychain: { url: (q) => { const m = modelOf(q)!; return `/equipments/${enc(m.eq)}/quality-chain?${new URLSearchParams({ roll: String(q.opt?.roll ?? ''), product: m.product, ...(q.opt?.metric ? { metric: String(q.opt.metric) } : {}) })}`; } },
  // rc5 #4 ③ (S9d 걸음 0 §3-3): 겹쳐 보기 — a group's bars' layer values (rc8's /fp-layers · the rolls in the question's opt)
  fplayers: { url: (q) => { const o = (q.opt ?? {}) as { eq?: string; product?: string; rolls?: string[] }; return `/equipments/${enc(o.eq ?? '')}/fp-layers?${new URLSearchParams({ rolls: (o.rolls ?? []).join(','), product: o.product ?? '' })}`; } },
  // 5단계 차례 6: Datum 추세 — the rolls' Datum components (one question for the rolls) · two bars' camera move (when two are picked)
  datumtrend: { url: (q) => { const r = rollsOf(q)!; return `/equipments/${enc(r.eq)}/datum-trend?${new URLSearchParams({ product: r.product, rolls: r.rolls.join(',') })}`; } },
  datummap: { url: (q) => { const r = rollsOf(q)!; return `/equipments/${enc(r.eq)}/datum-map?${new URLSearchParams({ product: r.product, rolls: r.rolls.join(','), a: String(q.opt?.a ?? 0), b: String(q.opt?.b ?? 0) })}`; } },
  compareequip: { url: (q) => `/compare/equip/${enc(modelOf(q)!.eq)}?cut=C` }, // (차례 4 걸음 15: 마진's 초기 20층 예측력 — the equipment's)
  whatifrolls: { url: (q) => { const m = modelOf(q)!; return `/equipments/${enc(m.eq)}/whatif-rolls?${new URLSearchParams({ product: m.product, rolls: ((q.opt?.rolls as string[]) ?? []).join(','), cut: 'C' })}`; } },
  rollconclusion: { url: (q) => { const m = modelOf(q)!; return `/equipments/${enc(m.eq)}/roll-conclusion?product=${enc(m.product)}&rolls=${enc(((q.opt?.rolls as string[]) ?? []).join(','))}`; } },
  // a long one: the roll diagnosis — prepared roll by roll as a job, then read
  diagnosis: {
    prepare: (q) => { const r = rollsOf(q)!; return `/jobs/prepare?what=diagnosis&eq=${enc(r.eq)}&product=${enc(r.product)}&rolls=${enc(r.rolls.join(','))}${ex(q)}`; },
    url: (q) => { const r = rollsOf(q)!; return `/equipments/${enc(r.eq)}/roll-diagnosis?product=${enc(r.product)}&rolls=${enc(r.rolls.join(','))}${ex(q)}`; },
  },
  // the roll trend under the analysis condition (step 7 — the run chart's rows · the outlier bars; prepared as a job too)
  // (rc8 · S7-200 '진단의 MARGIN 점 그림': the rolls' bars as the equipment's bar results — uid → label · roll · grade · margin % …)
  eqbarres: { url: (q) => { const r = rollsOf(q)!; return `/equipments/${enc(r.eq)}/bar-results?product=${enc(r.product)}&rolls=${enc(r.rolls.join(','))}`; } },
  rolltrend: {
    prepare: (q) => { const r = rollsOf(q)!; return `/jobs/prepare?what=rolltrend&eq=${enc(r.eq)}&product=${enc(r.product)}&rolls=${enc(r.rolls.join(','))}${ex(q)}`; },
    url: (q) => { const r = rollsOf(q)!; return `/equipments/${enc(r.eq)}/roll-trend?product=${enc(r.product)}&rolls=${enc(r.rolls.join(','))}${ex(q)}`; },
  },
};

type OldJob = { job_id: string | null; status: string; queued?: boolean; ahead?: number | null; stages?: { key: string; label: string; state?: 'done' | 'running' | 'waiting'; n?: number | null; total?: number | null }[]; fraction?: number | null; elapsed_s?: number | null; stage?: string; n?: number; total?: number; eta_s?: number | null; error?: string | null; ready?: boolean };
type NewJob = { id: string; status: Job['status']; ahead?: number | null; stage?: string | null; n?: number; total?: number; etaS?: number | null; waiters?: number; stages?: Job['stages']; fraction?: number | null; elapsedS?: number | null; error?: string | null; kind?: string; root?: string | null; steady?: boolean; why?: string | null };

const fromNew = (j: NewJob): Job => ({ id: j.id, status: j.status, ...(j.ahead != null ? { ahead: j.ahead } : {}), ...(j.stage ? { stage: j.stage } : {}),
  n: j.n, total: j.total, ...(j.etaS != null ? { etaS: j.etaS } : {}), waiters: j.waiters, ...(j.error ? { error: j.error } : {}),
  ...(j.kind ? { kind: j.kind } : {}), ...(j.root ? { root: j.root } : {}), ...(j.steady ? { steady: true } : {}), ...(j.why ? { why: j.why } : {}),
  ...(j.stages?.length ? { stages: j.stages } : {}), ...(j.fraction != null ? { fraction: j.fraction } : {}), ...(j.elapsedS != null ? { elapsedS: j.elapsedS } : {}) }); // (F4)
const fromOld = (j: OldJob): Job => ({ id: j.job_id ?? '', status: j.queued ? 'queued' : (j.status as Job['status']), ...(j.ahead != null ? { ahead: j.ahead } : {}),
  ...(j.stage ? { stage: j.stages?.find((s) => s.key === j.stage)?.label ?? j.stage } : {}), n: j.n, total: j.total, ...(j.eta_s != null ? { etaS: j.eta_s } : {}),
  ...(j.error ? { error: j.error } : {}),
  ...(j.stages?.length ? { stages: j.stages.map((s) => ({ label: s.label, state: s.state ?? 'waiting', n: s.n, total: s.total })) } : {}),
  ...(j.fraction != null ? { fraction: j.fraction } : {}), ...(j.elapsed_s != null ? { elapsedS: j.elapsed_s } : {}) }); // (F4)

/** The real server (ARCH_04 6.5): 5xx · the network = asked once more by the store; 404 of a job = gone. */
/** The address to leave a job by (a page that goes — `sendBeacon` takes an address, S4-33). */
export const leaveUrl = (base: string, id: string, waiter: string): string => `${base}/q/jobs/${enc(id)}/leave?waiter=${enc(waiter)}`;

/** S4-24 · S4-31: a root opened — ready now, or the job that makes it again (the one adapter knows the /q addresses). */
export type RootOpen = { state: 'ready' } | { state: 'rebuilding'; job: Job };
export type BaroServer = Server & { openRoot(root: string, waiter: string): Promise<RootOpen> };

export function realServer(o: { base?: string; analyses?: Record<string, Analysis>; fetch?: typeof fetch } = {}): BaroServer {
  const base = o.base ?? '/api';
  const an = o.analyses ?? ANALYSES;
  const f = o.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const call = async (url: string, init?: RequestInit): Promise<Response> => {
    let r: Response;
    try { r = await f(base + url, init); } catch (e) { throw new AskError(e instanceof Error ? e.message : String(e), true); }
    if (r.status === 404 && url.startsWith('/q/jobs/')) throw new AskError('no such job', false, true);
    if (!r.ok) {
      // (a refusal says why — the server's `detail` (e.g. 409 '…층이 너무 적어 형상 지수를 계산할 수 없음 — 다른 bar 를 고르세요',
      // the bar's state, rc8 B21): the window says that, not '409 /bar' — the night scenario walk of 11/28 found the 2판 Bar
      // windows saying only the code. A server error · no detail: the code and the path as before)
      let detail: unknown = null;
      if (r.status < 500) { try { detail = ((await r.clone().json()) as { detail?: unknown })?.detail; } catch { detail = null; } }
      throw new AskError(typeof detail === 'string' && detail ? detail : `${r.status} ${url.split('?')[0]}`, r.status >= 500);
    }
    return r;
  };
  return {
    async ask(q, piece, waiter) {
      const a = an[q.what];
      if (!a) throw new AskError(`no analysis ${q.what}`, false);
      if (a.prepare) {
        const j = (await (await call(`${withDs(a.prepare(q), q.root)}&waiter=${enc(waiter)}`, { method: 'POST' })).json()) as OldJob;
        if (!(j.ready || j.status === 'done')) return { kind: 'job', job: fromOld(j) };
      }
      const r = await call(withDs(a.url(q, piece), q.root));
      const ans: Answer = { kind: 'data', qid: '', stamp: { data: { [q.root]: r.headers.get('X-Anda-Data') ?? '' }, boot: r.headers.get('X-Anda-Boot') ?? '' }, data: await r.json() };
      noteStamp(q.root, r.headers.get('X-Anda-Data')); // (검토 S7-98 라: the app's own kept answers compare with it)
      return ans;
    },
    async job(id, waiter) { return fromNew((await (await call(`/q/jobs/${enc(id)}?waiter=${enc(waiter)}`)).json()) as NewJob); },
    async jobs() {
      const l = (await (await call('/q/jobs')).json()) as { jobs: NewJob[]; stamp: { data: Record<string, string>; set?: Record<string, string>; boot: string } };
      for (const [root, s] of Object.entries(l.stamp?.data ?? {})) noteStamp(root, s);
      return { jobs: l.jobs.map(fromNew), stamp: l.stamp };
    },
    async leave(id, waiter) { await call(`/q/jobs/${enc(id)}/leave?waiter=${enc(waiter)}`, { method: 'POST' }); },
    beacon(id, waiter) { if (typeof navigator !== 'undefined' && navigator.sendBeacon) navigator.sendBeacon(`${leaveUrl(base, id, waiter)}&grace=true`); },
    async stop(id) { await call(`/q/jobs/${enc(id)}/stop`, { method: 'POST' }); },
    async openRoot(root, waiter) {
      const a = (await (await call(`/q/roots/${enc(root)}/open?waiter=${enc(waiter)}`)).json()) as { state: string; job?: NewJob };
      return a.state === 'rebuilding' && a.job ? { state: 'rebuilding', job: fromNew(a.job) } : { state: 'ready' };
    },
  };
}
