// 7-나 걸음 1 (S7_rc6_걸음0_7나 §1 · 공통 §1): useCtx(level, target) — a roll · Bar window's context, the seven names the equipment
// and cause steps already made (ctx.eq · model · roll · bar · span · band · action), read by name through ONE question
// (`eqview.ctx` — app/ctx: read only; the cause answer only if already made, never started — U-166 ④). The answer's stamp
// follows the cause ledger, so a new cause verdict makes every open window ask again (동기화 라 — the results store's
// settings stamps). Each slot: ready · missing (with what makes it: [원인 분석 ▸] · [계산]) · none · later (its rc6 step).
// No core here beyond the results store's hook (core 0).
import { useMemo } from 'react';
import { useResult, type Question } from '../core/results';
import type { Analysis } from './server';

export const CTX_NAMES = ['eq', 'model', 'roll', 'bar', 'span', 'band', 'action'] as const;
export type CtxName = (typeof CTX_NAMES)[number];
export type CtxState = 'ready' | 'missing' | 'none' | 'later' | 'loading';
export type CtxSlot = { state: CtxState; data?: unknown; why?: string; act?: 'cause' | 'l1' };
export type Ctx = Record<CtxName, CtxSlot>;
/** The window's level and what it holds (the target's units, flattened). */
export type CtxLevel = 'roll' | 'bar';
export type CtxTarget = { root: string; key: string; eq?: string | null; product?: string | null; rolls?: string[]; bar?: string | null };

const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
export const EQVIEW_CTX: Analysis = {
  url: (q) => { const c = (q.cond ?? {}) as { eq?: string; product?: string; rolls?: string[]; bar?: string };
    return `/eqview/ctx?${enc({ eq: c.eq ?? '', product: c.product ?? '', rolls: (c.rolls ?? []).join(','), bar: c.bar ?? '' })}`; },
};

/** The one question of a window's context (null: nothing to ask — no equipment). A Bar window asks with its bar; a roll window without. */
export function ctxQuestion(level: CtxLevel, t: CtxTarget | null): Question | null {
  if (!t?.eq || !t.root) return null;
  const cond: Record<string, unknown> = { eq: t.eq, ...(t.product ? { product: t.product } : {}), ...(t.rolls?.length ? { rolls: [...t.rolls] } : {}), ...(level === 'bar' && t.bar ? { bar: t.bar } : {}) };
  return { what: 'eqview.ctx', root: t.root, target: t.key, cond };
}

const LOADING: CtxSlot = { state: 'loading' };
/** The answer → the seven slots (pure). No answer yet: every slot 'loading'; a slot the answer lacks: 'later'. */
export function ctxOf(answer: unknown | null | undefined): Ctx {
  const a = (answer ?? null) as Partial<Record<CtxName, CtxSlot>> | null;
  return Object.fromEntries(CTX_NAMES.map((k) => [k, a ? (a[k] ?? { state: 'later' }) : LOADING])) as Ctx;
}

/** No equipment in the target: every slot 'none'. */
export const NO_EQ: Ctx = Object.fromEntries(CTX_NAMES.map((k) => [k, { state: 'none', why: '설비 없음' }])) as Ctx;

/** The words of a missing slot's way to make it (the screen's button). */
export const ACT_WORD: Record<NonNullable<CtxSlot['act']>, string> = { cause: '원인 분석 ▸', l1: '계산' };

/** useCtx(level, target) — the window's context (공통 §1). One question per window; the store dedupes the same target. */
export function useCtx(win: string, level: CtxLevel, t: CtxTarget | null): Ctx {
  const q = useMemo(() => ctxQuestion(level, t), [level, t?.root, t?.key, t?.eq, t?.product, (t?.rolls ?? []).join(','), t?.bar]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(`${win}~ctx`, q, 'sum');
  return useMemo(() => (q ? ctxOf(r.cell?.state === 'ready' || r.cell?.state === 'stale' ? r.cell.data : null) : NO_EQ), [q, r.cell]);
}
