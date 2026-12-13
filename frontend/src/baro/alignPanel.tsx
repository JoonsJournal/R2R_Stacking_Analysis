import type { ReactNode } from 'react';
// U-204 [모두 이 판에 맞추기] (걸음 0-b §9-4 · S7-182a §2): ① the check of every data set (a job — its bar) → ② the plan: per data
// set what to do (다시 만들기 · 지수만 · 없음) · its size · the time it would take (어림 until this server has done one) · room —
// lines taken out or put first, nothing starts by itself → ③ the run: one at a time · each line its own bar (step · n / N ·
// passed · left) and the whole · one that fails says why and the next goes on · [그만두기] reaches the step's own job → the report.
import { useEffect, useRef, useState } from 'react';
import { api, type AlignRow, type QJob } from '../api';
import { t } from '../core/terms';
import { C } from './dbSteps';
import { goRoot } from './datasetsPanel';

const sec = (x: number | null | undefined) => (x == null ? '—' : x >= 3600 ? t('baro.al.dur.hm', { h: Math.floor(x / 3600), m: Math.round((x % 3600) / 60) }) : x >= 60 ? t('baro.al.dur.ms', { m: Math.floor(x / 60), s: Math.round(x % 60) }) : t('baro.al.dur.s', { s: Math.max(0, Math.round(x)) })); // (the three languages — S8_9e: '16초' stayed in English · Chinese)
const STEP: Record<string, string> = { check: 'baro.al.step.check', fix: 'baro.al.step.fix', prep: 'baro.al.step.prep', done: 'baro.al.step.done' };
type Job = QJob & { rows: AlignRow[] };

function usePoll(id: string | null, done: (j: Job) => void) {
  const [j, setJ] = useState<Job | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true, h = 0;
    const ask = () => void api.alignJob(id).then((x) => { if (!live) return; setJ(x); if (['running', 'queued'].includes(x.status)) h = window.setTimeout(ask, 1000); else done(x); })
      .catch(() => { if (live) h = window.setTimeout(ask, 2000); });
    ask();
    return () => { live = false; window.clearTimeout(h); };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return j;
}

function Bar({ f, warn }: { f: number; warn?: boolean }) {
  return <div style={{ height: 8, border: `1px solid ${C.line}`, borderRadius: 4, overflow: 'hidden', minWidth: 80 }}><div style={{ width: `${Math.round(Math.max(0, Math.min(1, f)) * 100)}%`, height: '100%', background: warn ? 'var(--status-warn)' : C.accent }} /></div>;
}

export function AlignPanel({ close }: { close: () => void }) {
  const [planId, setPlanId] = useState<string | null>(null), [runId, setRunId] = useState<string | null>(null);
  const [held, setHeld] = useState(false);
  const barMax = useRef<{ id: string | null; f: number }>({ id: null, f: 0 }); // (the whole bar never goes back during one run)
  const [plan, setPlan] = useState<AlignRow[] | null>(null), [skip, setSkip] = useState<Set<string>>(new Set()), [err, setErr] = useState<string | null>(null);
  useEffect(() => { void api.alignPlan().then((r) => setPlanId(r.job_id)).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e))); }, []);
  const pj = usePoll(planId, (x) => setPlan(x.rows));
  const rj = usePoll(runId, () => {});
  const todo = (plan ?? []).filter((r) => !(r.todo === 'none' && r.ready));
  const can = (r: AlignRow) => r.room !== false && r.mem_ok !== false && r.todo !== 'reload';
  const short = (plan ?? []).filter((r) => r.room === false || r.mem_ok === false); // (disk · memory only — a 'reload' line says its own why)
  const go = todo.filter((r) => !skip.has(r.id) && can(r));
  const total = go.reduce((a, r) => a + (r.eta_s ?? 0), 0);
  const head = (title: string, sub = '') => <div className="row" style={{ padding: '4px 0 12px', gap: 12, alignItems: 'baseline', borderBottom: `1px solid ${C.line}` }}><b style={{ fontSize: 18 }}>{title}</b><span className="small" style={{ color: C.sub }}>{sub}</span></div>;
  if (err) return <div className="small" style={{ color: 'var(--status-warn)' }}>{err}</div>;
  if (runId) {
    const rows = rj?.rows ?? [];
    // (S7-191 ④ -3: the whole bar by time — each row weighs its estimate (or what it has taken, when more) · a finished row counts
    //  whole · the running one its passed share, at most 95 % · never back during the run (the next row's estimate may grow))
    const wOf = (r: AlignRow) => (r.state === 'done' || r.state === 'partial' || r.state === 'failed' || r.state === 'stopped' ? (r.elapsed_s ?? r.eta_s ?? 0) : Math.max(r.eta_s ?? 0, r.elapsed_s ?? 0));
    const pOf = (r: AlignRow) => (r.state === 'done' || r.state === 'partial' || r.state === 'failed' || r.state === 'stopped' ? 1 : r.state === 'running' ? Math.min(0.95, (r.elapsed_s ?? 0) / Math.max(1e-9, wOf(r))) : 0);
    const wAll = rows.reduce((a, r) => a + wOf(r), 0), fNow = wAll > 0 ? rows.reduce((a, r) => a + wOf(r) * pOf(r), 0) / wAll : 0;
    if (barMax.current.id !== runId) barMax.current = { id: runId, f: 0 };
    barMax.current.f = Math.max(barMax.current.f, fNow);
    const fAll = rj && rj.status !== 'running' ? 1 : barMax.current.f;
    const reported = rj && rj.status !== 'running' && rows.some((r) => r.state === 'done' || r.state === 'partial'); // (S7-191 ④ -2: a data set in the report is not again a line below)
    const lineRows = reported ? rows.filter((r) => r.state !== 'done' && r.state !== 'partial') : rows;
    const done = rows.filter((r) => r.state === 'done').length, left = rows.filter((r) => r.state === 'waiting' || r.state === 'running').reduce((a, r) => a + Math.max(0, (r.eta_s ?? 0) - (r.state === 'running' ? (r.elapsed_s ?? 0) : 0)), 0);
    return (
      <div className="baro-old baro-modal" data-own-head="" data-testid="align-run" data-status={rj?.status ?? 'running'} style={{ width: 'min(1000px, 88cqw)' }}>
        {head(rj && rj.status !== 'running' ? t('baro.al.ended') : t('baro.al.running', { n: done, of: rows.length }), rj?.status === 'running' ? t('baro.al.leftAll', { d: sec(left) }) : '')}
        <div style={{ margin: '10px 0' }} data-testid="align-all-bar" data-f={fAll.toFixed(3)}><Bar f={fAll} /></div> {/* (not the running step's n / total — full after a one-step part) */}
        {rj && rj.status !== 'running' && rows.some((r) => r.state === 'done' || r.state === 'partial') ? <ReportTable rows={rows} close={close} /> : null}
        <table className="small" style={{ width: '100%', borderCollapse: 'collapse', display: lineRows.length ? undefined : 'none' }}><tbody>
          {lineRows.map((r) => (
            <tr key={r.id} data-testid="align-line" data-state={r.state} style={{ borderTop: `1px solid ${C.line}` }}>
              <td style={{ padding: '6px 8px 6px 0' }}>{r.state === 'done' ? '✓' : r.state === 'failed' ? '✕' : r.state === 'partial' ? '△' : r.state === 'running' ? '▸' : '·'} {r.name ?? r.id}</td>
              <td style={{ width: 220 }}>{r.state === 'running' ? <Bar f={r.total ? (r.n ?? 0) / r.total : 0} /> : null}</td>
              <td style={{ color: C.sub }}>{r.state === 'running' ? `${t(STEP[r.step ?? 'check'] ?? 'baro.al.step.check')}${r.total ? ` ${r.n ?? 0} / ${r.total}` : ''}${r.note ? ` · ${r.note}` : ''}` : r.state === 'failed' ? <span style={{ color: 'var(--status-warn)' }}>{r.error}</span> : r.state === 'done' ? report(r) : r.state === 'partial' ? <span data-testid="align-partial" style={{ color: 'var(--status-warn)' }}>{r.note === 'prep' ? t('baro.al.partPrep') : t('baro.al.partLeft', { why: (r.error || '').split(' · ').filter(Boolean).map((w) => t(`baro.al.why.${w}`)).join(' · ') || '—' })}</span> : r.state === 'held' ? t('baro.al.held') : t('baro.al.waiting')}</td>
              <td style={{ textAlign: 'right', color: C.sub, whiteSpace: 'nowrap' }}>{r.state === 'running' || r.state === 'done' || r.state === 'partial' ? t('baro.al.passed', { d: sec(r.elapsed_s) }) : ''}{r.state !== 'done' && r.state !== 'partial' && r.eta_s != null ? `${r.state === 'running' ? ' · ' : ''}${t('baro.al.left', { d: sec(Math.max(0, r.eta_s - (r.state === 'running' ? r.elapsed_s ?? 0 : 0))) })}${r.corrected ? ` (${t('baro.al.corrected')})` : ''}` : ''}</td>
            </tr>))}
        </tbody></table>
        <div className="row" style={{ borderTop: `1px solid ${C.line}`, marginTop: 12, paddingTop: 12, gap: 8, justifyContent: 'flex-end' }}>
          {rj?.status === 'running' && <button type="button" className="core-btn t-body" data-testid="align-hold" disabled={held} title={t('baro.al.holdTip')} onClick={() => { setHeld(true); void fetch(`/api/align/job/${encodeURIComponent(runId)}/hold`, { method: 'POST' }); }}>{held ? t('baro.al.holding') : t('baro.al.hold')}</button>}
          {rj?.status === 'running' && <button type="button" className="core-btn t-body" data-testid="align-stop" title={t('baro.al.stopTip')} onClick={() => void fetch(`/api/q/jobs/${encodeURIComponent(runId)}/stop`, { method: 'POST' })}>{t('baro.al.stopAll')}</button>}
          {rj && rj.status !== 'running' && rows.some((r) => r.state === 'failed') && <button type="button" className="core-btn t-body" data-testid="align-again" onClick={() => void api.alignRun(rows.filter((r) => r.state === 'failed').map((r) => r.id)).then((x) => setRunId(x.job_id))}>{t('baro.al.again')}</button>}
          <button type="button" className="core-btn t-body" onClick={close}>{rj?.status === 'running' ? t('baro.dbs.bg') : t('baro.setp.close')}</button>
        </div>
      </div>);
  }
  return (
    <div className="baro-old baro-modal" data-own-head="" data-testid="align-plan" style={{ width: 'min(1000px, 88cqw)' }}>
      {head(t('baro.al.title'), plan ? t('baro.al.planSub', { n: todo.length, of: plan.length }) : t('baro.al.checking'))}
      {!plan && <div style={{ margin: '12px 0' }} data-testid="align-checking"><Bar f={pj?.fraction ?? 0} /><div className="small" style={{ color: C.sub, marginTop: 4 }}>{t('baro.al.checkLine', { n: pj?.n ?? 0, of: pj?.total ?? 0, d: sec(pj?.elapsedS) })}</div></div>}
      {plan && <table className="small" style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8 }}>
        <thead><tr style={{ color: C.sub, textAlign: 'left' }}><th style={{ fontWeight: 400, padding: '4px 8px 4px 0' }}>{t('baro.al.col.name')}</th><th style={{ fontWeight: 400 }}>{t('baro.al.col.todo')}</th><th style={{ fontWeight: 400, textAlign: 'right' }}>{t('baro.al.col.size')}</th><th style={{ fontWeight: 400, textAlign: 'right' }}>{t('baro.al.col.eta')}</th></tr></thead><tbody>
        {plan.map((r) => {
          const need = !(r.todo === 'none' && r.ready);
          return (
            <tr key={r.id} data-testid="align-plan-line" data-todo={r.todo} style={{ borderTop: `1px solid ${C.line}`, color: need ? undefined : C.sub }}>
              <td style={{ padding: '6px 8px 6px 0' }}>{need && can(r) && <input type="checkbox" checked={!skip.has(r.id)} onChange={() => setSkip((x) => { const y = new Set(x); if (y.has(r.id)) y.delete(r.id); else y.add(r.id); return y; })} />} {r.name ?? r.id}</td>
              <td>{need ? t(`baro.al.todo.${r.todo}`) : t('baro.al.ready')}{(r.roll_fixes ?? 0) > 0 && r.todo === 'rebuild' ? <span data-testid="align-roll-fixes" style={{ color: C.sub, marginLeft: 6 }}>· {t('baro.al.rollFixes', { n: r.roll_fixes ?? 0 })}</span> : null}{r.why?.length ? <span style={{ color: C.sub }}>{r.why.map((w) => <span key={w} title={t(`baro.al.whyTip.${w}`)} style={{ borderBottom: `1px dotted ${C.sub}`, marginLeft: 6 }}>· {t(`baro.al.why.${w}`)}</span>)}</span> : null}</td>
              <td style={{ textAlign: 'right', color: C.sub }}>{(r.rows ?? 0) > 0 ? `${t('baro.al.size.rows', { n: (r.rows ?? 0).toLocaleString() })} · ` : ''}{t('baro.al.size.bars', { n: (r.valid ?? r.bars ?? 0).toLocaleString() })}{(r.ng ?? 0) > 0 ? ` · ${t('baro.al.size.ng', { n: (r.ng ?? 0).toLocaleString() })}` : ''}</td>
              <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} title={need ? t('baro.al.prepTip') : undefined}>{need ? (r.todo === 'reload' ? <button type="button" className="core-btn t-body" data-testid="align-reload" title={t('baro.al.reloadTip')} onClick={() => { document.querySelector<HTMLButtonElement>('.core-dialog [data-cmd="dialog.close"]')?.click(); window.setTimeout(() => document.querySelector<HTMLButtonElement>('.core-ribbon [data-cmd="baro.data.db"]')?.click(), 0); }}>{t('baro.al.reload')}</button> : r.room === false ? <span style={{ color: 'var(--status-warn)' }}>{t('baro.al.noRoom')}</span> : r.mem_ok === false ? <span style={{ color: 'var(--status-warn)' }} data-testid="align-no-mem">{t('baro.al.noMem', { n: r.mem_need_gb ?? 0 })}</span> : `${sec(r.eta_s)}${r.basis === '어림' ? ` (${t('baro.al.guess')})` : ''}`) : '—'}</td>
            </tr>);
        })}
      </tbody></table>}
      <div className="row" style={{ borderTop: `1px solid ${C.line}`, marginTop: 12, paddingTop: 12, gap: 8, alignItems: 'center' }}>
        {plan && <span className="small" style={{ color: C.sub, flex: 1 }}>{t('baro.al.total', { n: go.length, d: sec(total) })} · <span data-testid="align-room" style={{ color: short.length ? 'var(--status-warn)' : undefined }}>{short.length ? t('baro.al.roomShort', { n: short.length }) : t('baro.al.roomOk')}</span></span>}
        <button type="button" className="core-btn t-body" onClick={close}>{t('baro.dbc.cancel')}</button>
        <button type="button" className="core-btn t-body on" data-testid="align-start" disabled={!plan || !go.length} onClick={() => void api.alignRun(go.map((r) => r.id)).then((x) => setRunId(x.job_id)).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)))}>{t('baro.al.start')}</button>
      </div>
    </div>);
}

function report(r: AlignRow): string {
  const b0 = r.before?.bars, b1 = r.after?.bars, d = r.before?.dup;
  const parts = [] as string[];
  if (d && (d.dup_a || d.dup_b)) parts.push(t('baro.al.rep.dup', { n: ((d.dup_a ?? 0) + (d.dup_b ?? 0)).toLocaleString(), a: (d.dup_a ?? 0).toLocaleString(), b: (d.dup_b ?? 0).toLocaleString() }));
  if (b0 && b1) parts.push(t('baro.al.rep.bars', { a: b0.valid.toLocaleString(), b: b1.valid.toLocaleString(), x: b0.ng.toLocaleString(), y: b1.ng.toLocaleString() }));
  if (b0?.ng_rolls != null && b1?.ng_rolls != null) parts.push(t('baro.al.rep.ngRolls', { a: b0.ng_rolls, b: b1.ng_rolls }));
  if (r.prep_rolls) parts.push(t('baro.al.rep.prep', { n: r.prep_rolls }));
  if (r.eta0 != null && r.elapsed_s != null) parts.push(t('baro.al.rep.time', { e: sec(r.eta0), a: sec(r.elapsed_s) }));
  return parts.join(' · ') || t('baro.al.rep.none');
}

const ab = (a: number | undefined, b: number | undefined) => (a == null || b == null ? '—' : `${a.toLocaleString()} → ${b.toLocaleString()}`);
/** rc8 (NOTE_1211 §3 #17): before → after as a pair of bars under the numbers — before grey · after the accent (orange when it grew
 *  where less is better) · scaled to the column's largest line. */
function Pair({ a, b, max, lessBetter = false, kind }: { a?: number; b?: number; max: number; lessBetter?: boolean; kind: string }) {
  if (a == null || b == null || max <= 0) return null;
  const W = 96, w = (v: number) => Math.max(v > 0 ? 2 : 0, (v / max) * W), worse = lessBetter ? b > a : b < a;
  return (
    <svg width={W} height={12} style={{ display: 'block', marginLeft: 'auto', marginTop: 2 }} data-testid="align-pair" data-kind={kind} data-a={a} data-b={b} aria-hidden="true">
      <rect x={W - w(a)} y={0} width={w(a)} height={4} rx={1} fill="rgba(154,160,166,0.55)" />
      <rect x={W - w(b)} y={7} width={w(b)} height={4} rx={1} fill={worse ? 'var(--status-warn)' : C.accent} />
    </svg>);
}

/** S7-185 §2-1: the report as a table — a data set a line · the NG that went down stands out · the sum below · [열기] goes to it. */
function ReportTable({ rows, close }: { rows: AlignRow[]; close: () => void }) {
  const done = rows.filter((r) => r.state === 'done' || r.state === 'partial');
  const n = (f: (r: AlignRow) => number | undefined) => done.reduce((a, r) => a + (f(r) ?? 0), 0);
  const cell = { padding: '6px 10px', textAlign: 'right' as const, whiteSpace: 'nowrap' as const };
  const mx = (f: (r: AlignRow) => (number | undefined)[]) => done.reduce((m, r) => f(r).reduce((k: number, v) => Math.max(k, v ?? 0), m), 0);
  const maxV = mx((r) => [r.before?.bars?.valid, r.after?.bars?.valid]), maxG = mx((r) => [r.before?.bars?.ng, r.after?.bars?.ng]), maxR = mx((r) => [r.before?.bars?.ng_rolls, r.after?.bars?.ng_rolls]);
  const line = (key: string, name: ReactNode, r: { a?: number; b?: number; v0?: number; v1?: number; g0?: number; g1?: number; r0?: number; r1?: number; prep?: number; t?: number; e?: number | null }, id?: string) => (
    <tr key={key} data-testid={id ? 'align-report-line' : 'align-report-sum'} style={{ borderTop: `1px solid ${C.line}`, fontWeight: id ? undefined : 600 }}>
      <td style={{ padding: '6px 10px 6px 0' }}>{name}</td>
      <td style={cell}>{(r.a ?? 0) + (r.b ?? 0) > 0 ? `${((r.a ?? 0) + (r.b ?? 0)).toLocaleString()} (${(r.a ?? 0).toLocaleString()} · ${(r.b ?? 0).toLocaleString()})` : '0'}</td>
      <td style={cell}>{ab(r.v0, r.v1)}{id && <Pair a={r.v0} b={r.v1} max={maxV} kind="valid" />}</td>
      <td style={{ ...cell, fontWeight: r.g0 != null && r.g1 != null && r.g1 < r.g0 ? 700 : undefined, color: r.g0 != null && r.g1 != null && r.g1 < r.g0 ? C.accent : undefined }}>{ab(r.g0, r.g1)}{id && <Pair a={r.g0} b={r.g1} max={maxG} lessBetter kind="ng" />}</td>
      <td style={cell}>{ab(r.r0, r.r1)}{id && <Pair a={r.r0} b={r.r1} max={maxR} lessBetter kind="ngRolls" />}</td>
      <td style={cell}>{r.prep ?? 0}</td>
      <td style={cell}>{sec(r.t)}{r.e != null ? ` (${sec(r.e)})` : ''}</td>
      <td style={{ ...cell, paddingRight: 0 }}>{id ? <button type="button" className="core-btn t-body" data-testid="align-open" onClick={() => { goRoot(id); close(); }}>{t('baro.dsp.open')}</button> : null}</td>
    </tr>);
  const of = (r: AlignRow) => ({ a: r.before?.dup?.dup_a, b: r.before?.dup?.dup_b, v0: r.before?.bars?.valid, v1: r.after?.bars?.valid, g0: r.before?.bars?.ng, g1: r.after?.bars?.ng,
    r0: r.before?.bars?.ng_rolls, r1: r.after?.bars?.ng_rolls, prep: r.prep_rolls, t: r.elapsed_s, e: r.eta0 });
  const sum = { a: n((r) => r.before?.dup?.dup_a), b: n((r) => r.before?.dup?.dup_b), v0: n((r) => r.before?.bars?.valid), v1: n((r) => r.after?.bars?.valid), g0: n((r) => r.before?.bars?.ng),
    g1: n((r) => r.after?.bars?.ng), r0: n((r) => r.before?.bars?.ng_rolls), r1: n((r) => r.after?.bars?.ng_rolls), prep: n((r) => r.prep_rolls), t: n((r) => r.elapsed_s), e: n((r) => r.eta0 ?? undefined) };
  return (
    <table className="small" data-testid="align-report" style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 8 }}>
      <thead><tr style={{ color: C.sub }}>{['name', 'dup', 'valid', 'ng', 'ngRolls', 'prep', 'time', ''].map((k, i) => <th key={k || i} style={{ fontWeight: 400, padding: '4px 10px', textAlign: i ? 'right' : 'left', paddingLeft: i ? 10 : 0, whiteSpace: 'nowrap' }}>{k ? t(`baro.al.rcol.${k}`) : ''}</th>)}</tr></thead>
      <tbody>
        {done.map((r) => line(r.id, <>{r.state === 'partial' ? '△ ' : ''}{`${r.name ?? r.id}${r.no_equipment_rows ? ` · ${t('baro.al.noEquip', { n: r.no_equipment_rows.toLocaleString() })}` : ''}`}
          {r.state === 'partial' && <div data-testid="align-partial" className="small" style={{ color: 'var(--status-warn)' }}>{r.note === 'prep' ? t('baro.al.partPrep') : t('baro.al.partLeft', { why: (r.error || '').split(' · ').filter(Boolean).map((w) => t(`baro.al.why.${w}`)).join(' · ') || '—' })}</div>}</>, of(r), r.id))}
        {done.length > 1 ? line('sum', t('baro.al.rcol.sum', { n: done.length }), sum) : null}
      </tbody>
    </table>);
}
