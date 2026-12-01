// 7단계 차례 5 걸음 4 (S7_차례5_걸음4_걸음0_넓은레벨 · 검토 S7-54 §3): 원인 흐름 — the wide level's Sankey: the target's equipment ×
// models (the busiest 12 by name · the rest folded) → the phenomenon types (L1 marks — map A's counts) → the side of each EP's
// cause verdict. Counts only (outside the 원인 분석 window: no probability — rule 144). The third column is made only when
// asked ([판정의 쪽까지 계산] — one job · stoppable · the EPs of 3 rolls or more · the EPs done so far drawn, the head says how many).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useResult, type Question } from '../core/results';
import { color, theme } from '../core/style/theme';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { FlowSvg } from '../views/cause/SankeyTab';
import { PaintProvider, type Paint } from '../lib/chartPaint';
import type { Analysis } from './server';

export type FlowMany = { nodes: { id: string; col: number; n?: number; folded?: number }[]; links: { from: string; to: string; value: number }[]; words: Record<string, string>;
  n_rolls: number; n_read: number; enough: boolean; eps_total: number; eps_done: number; eps_short: number; job: { status: string } | null;
  hidden?: { none: number; unread: number; eps: number } }; // (검토 S7-55 §1-1: what is folded away unless shown)
const enc = (o: Record<string, string>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v)).toString();
export const EQVIEW_FLOWMANY: Analysis = { url: (q) => `/eqview/flowmany?${enc({ eqs: Array.isArray(q.cond?.eqs) ? (q.cond!.eqs as string[]).join(',') : '', all: q.cond?.all ? '1' : '' })}` };

/** The head's words on the third column (pure). */
export function thirdWords(d: Pick<FlowMany, 'eps_total' | 'eps_done' | 'eps_short'>, running: boolean): string {
  if (!d.eps_total) return t('baro.causeflow.third.none', { s: d.eps_short });
  if (d.eps_done >= d.eps_total) return t('baro.causeflow.third.all', { b: d.eps_total, s: d.eps_short });
  return t(running ? 'baro.causeflow.third.running' : 'baro.causeflow.third.some', { a: d.eps_done, b: d.eps_total, s: d.eps_short });
}

export function CauseflowBody({ resolved, win, report }: BodyProps) {
  const th = theme();
  const col = (n: string) => color(n, th);
  const root = resolved.units[0]?.ref.root ?? '';
  const whole = resolved.units.every((u) => u.from.some((f) => f.kind === 'dataset'));
  const eqs = whole ? [] : resolved.units.map((u) => u.ref.id);
  const paint = useMemo<Paint>(() => ({ color: (n) => color(n), size: (role) => (role === 'tick' ? 12 : 14), family: "Pretendard, 'Malgun Gothic', sans-serif", look: 'new' }), [th]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tick, setTick] = useState(0);
  const [all, setAll] = useState(false); // (S7-55 §1-1: '찾은 유형 없음' · '아직 읽지 않음' folded at first — [보이기] draws them)
  const q = useMemo<Question | null>(() => (root ? { what: 'eqview.flowmany', root, target: resolved.key, cond: { ...(eqs.length ? { eqs } : {}), ...(all ? { all: 1 } : {}), tick } } : null), [root, resolved.key, eqs.join(','), tick, all]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.data ?? null) as FlowMany | null;
  const running = !!d?.job && (d.job.status === 'running' || d.job.status === 'queued');
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.max(560, el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  useEffect(() => { if (!running) return undefined; const id = window.setInterval(() => setTick((x) => x + 1), 2000); return () => window.clearInterval(id); }, [running]); // (the EPs done so far — asked again while the job runs)
  useEffect(() => { report?.({ line: d ? thirdWords(d, running) : null }); }, [d?.eps_done, d?.eps_total, running]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => { void fetch(`/api/eqview/flowmany/verdicts?${enc({ eqs: eqs.join(','), dataset: root })}`, { method: 'POST' }).then(() => setTick((x) => x + 1)).catch(() => {}); };
  if (!d) return <div className="small muted" data-testid="causeflow-body" style={{ padding: 12 }}>{t('baro.causeflow.loading')}</div>;
  const soft = col('text-3');
  const word = (id: string) => (id === 'ep:…other' ? t('baro.causeflow.other', { n: d.nodes.find((x) => x.id === id)?.folded ?? 0 }) : id.startsWith('ep:') ? id.slice(3).replace('|', ' · ') : d.words[id] ?? id);
  return (
    <div ref={box} className="small" data-testid="causeflow-body" data-done={d.eps_done} data-total={d.eps_total} data-running={running ? 1 : 0} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 10 }}>
      <div className="row" style={{ gap: 10, alignItems: 'center', marginBottom: 4 }}>
        <span data-testid="causeflow-third" style={{ color: col('text-2'), fontWeight: d.eps_done < d.eps_total ? 700 : 400 }}>{thirdWords(d, running)}</span>
        {d.eps_total > 0 && d.eps_done < d.eps_total && !running && <button type="button" className="core-btn t-body" data-testid="causeflow-go" onClick={start}>{t('baro.causeflow.go', { n: d.eps_total - d.eps_done })}</button>}
      </div>
      <div style={{ color: soft, marginBottom: 4 }}>{t('baro.causeflow.head', { n: d.n_rolls, r: d.n_read })}</div>
      <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 4 }}>
        {d.hidden && <span data-testid="causeflow-hidden" style={{ color: col('text-2') }}>{t('baro.causeflow.hidden', { a: d.hidden.none, b: d.hidden.unread, e: d.hidden.eps })}</span>}
        {(d.hidden || all) && <button type="button" className="core-btn t-body" data-testid="causeflow-all" onClick={() => setAll((x) => !x)}>{t(all ? 'baro.causeflow.fold' : 'baro.causeflow.show')}</button>}
      </div>
      {!d.enough ? <div data-testid="causeflow-short" style={{ padding: 14, border: `1px dashed ${soft}` }}><b>{t('baro.causeflow.short', { n: d.n_read })}</b></div>
        : !d.links.length ? <div data-testid="causeflow-nothing" style={{ padding: 14, color: soft }}>{t('baro.causeflow.nothing')}</div>
        : <PaintProvider value={paint}><FlowSvg d={d} width={w} word={word} can={() => false} onNode={() => {}} /></PaintProvider>}
      <div style={{ color: soft, marginTop: 4 }}>{t('baro.causeflow.legend')}</div>
    </div>
  );
}
