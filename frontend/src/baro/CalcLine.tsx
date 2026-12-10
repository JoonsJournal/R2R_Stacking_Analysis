// U-201 ① (검토 S7-163a §2-①): the phenomenon labels' progress over a window's body — one line and a bar instead of '14 / 23'
// alone: the window's own a / b (its target's rolls) and the data set's whole A / B, what is being done now (the job's stage ·
// '롤 파일을 만드는 중' when old roll files are made again), about how long is left, and the state — running · waiting for
// another job · stopped ([이어 하기]) · done (said for 2 s, then gone) · rolls that could not be read. Asked at most once a second
// from the one place the status line's calculation list reads (/eqview/phenom/status — one number for both).
import { useEffect, useRef, useState } from 'react';
import { t } from '../core/terms';

type Stage = { key: string; label: string; state: string };
type Snap = { job_id: string; status: string; stage: string | null; stages: Stage[]; n: number | null; total: number | null; note: string | null; queued?: boolean; eta_s: number | null };
type St = { state: 'running' | 'held' | 'done' | 'none' | 'stale'; done: number; total: number; failed: number; stale?: number; stale_s?: number | null; stamp?: string; job: Snap | null };

// (검토 S7-170 §2: [나중에] holds for this version · these settings (the stamp) in this browser session — asked again only when
//  they change or the browser is opened again; every window of the session reads the same)
const LATER = 'anda.baro.calc.later';
export const laterSaid = (root: string, stamp: string | undefined): boolean => { try { return !!stamp && sessionStorage.getItem(`${LATER}|${root}`) === stamp; } catch { return false; } };
const sayLater = (root: string, stamp: string | undefined) => { try { if (stamp) sessionStorage.setItem(`${LATER}|${root}`, stamp); } catch { /* (the window's own then) */ } };

const api = (root: string, path: string, init?: RequestInit) => fetch(`/api${path}${path.includes('?') ? '&' : '?'}dataset=${encodeURIComponent(root)}`, init);
const mins = (s: number | null | undefined) => (s == null ? null : s < 90 ? t('baro.calc.secs', { n: Math.max(1, Math.round(s)) }) : t('baro.calc.mins', { n: Math.round(s / 60) }));

/** The line — shown while the window's own rolls are not all labelled, or the job runs · is held; 2 s '다 됨' after. */
export function CalcLine({ root, own, testid = 'calc-line' }: { root: string | null; own?: { done: number; total: number } | null; testid?: string }) {
  const [st, setSt] = useState<St | null>(null);
  const [doneAt, setDoneAt] = useState<number | null>(null);
  const [laterN, setLater] = useState(0); // (U-201 ③-3 · S7-170: [나중에] — kept per stamp in the session · this re-draws)
  const was = useRef(false);
  const want = !!own && own.total > 0 && own.done < own.total;
  useEffect(() => {
    if (!root) return;
    let live = true, timer = 0;
    const ask = async () => {
      try {
        const r = await api(root, '/eqview/phenom/status');
        if (live && r.ok) {
          const s = (await r.json()) as St;
          setSt(s);
          if (s.state === 'running') was.current = true;
          else if (was.current) { was.current = false; setDoneAt(Date.now()); }
        }
      } catch { /* the next second asks again */ }
      if (live) timer = window.setTimeout(ask, 1000); // (at most once a second)
    };
    void ask();
    return () => { live = false; window.clearTimeout(timer); };
  }, [root]);
  useEffect(() => { if (doneAt == null) return; const h = window.setTimeout(() => setDoneAt(null), 2000); return () => window.clearTimeout(h); }, [doneAt]);
  if (!root || !st) return null;
  if (st.state === 'stale' && !laterSaid(root, st.stamp) && laterN >= 0) return ( // (U-201 ③-3: asked before the stale families are made again — the map shows the old values)
    <div className="small" data-testid={testid} data-state="stale" data-stale={st.stale ?? 0} style={{ padding: '4px 6px', margin: '0 0 6px', borderBottom: '1px solid var(--line, rgba(127,127,127,0.25))' }}>
      <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <span data-testid={`${testid}-stale`}>{t('baro.calc.stale', { n: (st.stale ?? 0).toLocaleString(), m: mins(st.stale_s) ?? '—' })}</span>
        <button type="button" className="core-btn t-body" data-testid={`${testid}-now-go`} onClick={() => { void api(root, '/eqview/phenom/start', { method: 'POST' }); }}>{t('baro.calc.nowGo')}</button>
        <button type="button" className="core-btn t-body" data-testid={`${testid}-later`} onClick={() => { sayLater(root, st.stamp); setLater((n) => n + 1); }}>{t('baro.calc.later')}</button>
      </div>
    </div>);
  const running = st.state === 'running', held = st.state === 'held', justDone = doneAt != null && !running;
  if (!want && !running && !held && !justDone) return null;
  const j = st.job, a = own ?? { done: st.done, total: st.total };
  const frac = a.total > 0 ? Math.min(1, a.done / a.total) : 0;
  const stage = j?.stages.find((s) => s.key === j.stage) ?? null;
  const word = justDone ? t('baro.calc.done') : held ? t('baro.calc.held') : j?.queued ? t('baro.calc.queued') : running ? t('baro.calc.running') : t('baro.calc.waiting');
  const remaking = j?.stage === 'files';
  const pct = Math.floor(frac * 100);
  // (검토 S7-172 §1 ①: seen at a glance — the % and the window's rolls a / b big first (the head's '계산 a / b' is the same a / b),
  //  the bar across the body in the accent colour, the words at the body's size)
  return (
    <div data-testid={testid} data-state={justDone ? 'done' : held ? 'held' : j?.queued ? 'queued' : running ? 'running' : 'waiting'}
      data-own={`${a.done}/${a.total}`} data-all={`${st.done}/${st.total}`} style={{ padding: '6px 8px', margin: '0 0 6px', borderBottom: '1px solid var(--stroke-2)', color: 'var(--text-1)' }}>
      <div className="row" style={{ gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b data-testid={`${testid}-pct`} style={{ fontSize: 18 }}>{pct} %</b>
        <span data-testid={`${testid}-text`} style={{ fontSize: 14 }}>{t('baro.calc.line', { a: a.done.toLocaleString(), b: a.total.toLocaleString(), A: st.done.toLocaleString(), B: st.total.toLocaleString() })}
          {running && j?.eta_s != null ? t('baro.calc.left', { m: mins(j.eta_s) ?? '' }) : ''} · <b>{word}</b></span>
        {running && j && <button type="button" className="core-btn t-body" data-testid={`${testid}-stop`} onClick={() => { void api(root, `/q/jobs/${encodeURIComponent(j.job_id)}/stop`, { method: 'POST' }); }}>{t('baro.calc.stop')}</button>}
        {held && <button type="button" className="core-btn t-body" data-testid={`${testid}-go`} onClick={() => { void api(root, '/eqview/phenom/start', { method: 'POST' }); }}>{t('baro.calc.go')}</button>}
      </div>
      <div aria-hidden style={{ margin: '6px 0 4px', minWidth: 400, height: 10, borderRadius: 5, background: 'var(--stroke-2)', overflow: 'hidden' }}>
        <div data-testid={`${testid}-bar`} style={{ width: `${pct}%`, height: '100%', background: held ? 'var(--status-warn)' : 'var(--accent, #1e88e5)' }} />
      </div>
      {running && stage && <div data-testid={`${testid}-now`} style={{ fontSize: 13, color: 'var(--text-2)' }}>{t('baro.calc.now', { what: stage.label })}{remaking ? t('baro.calc.remake') : ''}{j?.n != null && j.total ? ` · ${j.n} / ${j.total}` : ''}
        {j?.stage === 'prep' && j.note ? <span data-testid={`${testid}-workers`}> · {j.note}</span> : null}</div>}{/* (U-201 ⑥: '일꾼 n(메모리)' — the job's note in its prep stage) */}
      {st.failed > 0 && <div data-testid={`${testid}-failed`} style={{ fontSize: 13, color: 'var(--text-2)' }}>{t('baro.calc.failed', { n: st.failed })}</div>}
    </div>);
}
