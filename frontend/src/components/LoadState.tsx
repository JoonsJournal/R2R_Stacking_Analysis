// Loading / failure of one data request (PLAN P5 · RC7 1-1): no fixed time limit — the step's name at once, after 3 s
// "계산 중 (n초)" with [취소] (it ends at once: "취소했습니다" and [다시 시도], 검토 R5-3), after a minute [계속 기다리기 | 취소]; a failure
// shows status, request path, request ID and [다시 시도].
import { useEffect, useState, type ReactNode } from 'react';
import { cancelAll, type JobSnap } from '../api';
import { useAppNav } from '../lib/nav';

const WAIT_SHOW_S = 3;
const WAIT_ASK_S = 60;

/** RC8 묶음 C (RC8_REVIEW 1.5): a server job's stages — done ✓ · now (n / total) · to come, a bar, the time gone and left. */
export function JobProgress({ job, compact }: { job: JobSnap; compact?: boolean }) {
  const st = job.stages ?? [];
  const left = job.eta_s != null ? (job.eta_s >= 60 ? `약 ${Math.round(job.eta_s / 60)}분` : `약 ${Math.max(1, Math.round(job.eta_s))}초`) : null;
  return (
    <span className={compact ? 'small' : ''} data-testid="job-progress" data-stage={job.stage} data-n={job.n} data-total={job.total}>
      {st.map((x, i) => (
        <span key={x.key} className={x.state === 'waiting' ? 'muted' : ''} data-state={x.state}>
          {i > 0 ? ' → ' : ''}{x.state === 'done' ? '✓ ' : ''}{x.label}{x.state === 'running' && x.total ? ` ${x.n ?? 0} / ${x.total}` : ''}
        </span>))}
      <span className="job-bar" style={{ display: 'inline-block', width: 120, height: 6, margin: '0 8px', verticalAlign: 'middle', background: 'var(--line, #ddd)', borderRadius: 3 }}>
        <span style={{ display: 'block', height: '100%', width: `${Math.round((job.fraction ?? 0) * 100)}%`, background: 'var(--accent, #2b6cb0)', borderRadius: 3 }} /></span>
      <span className="muted">{Math.round(job.elapsed_s ?? 0)}초{left ? ` · 남은 ${left}` : ''}{job.note ? ` · ${job.note.split('@')[0]}` : ''}</span>
    </span>);
}

/** RC8 F · I6 · I15 (U-26: no dead end in a demonstration): where to go when trying again gives the same answer. */
export interface Way { label: string; to: string; testid?: string }
const STANDING: Way[] = [{ label: '설비 고르기', to: '/equipment', testid: 'way-equipment' }, { label: '데이터 화면', to: '/data', testid: 'way-data' }];

export function LoadState({ err, label = '불러오는 중…', onRetry, compact, job, ways }: {
  err: string | null; label?: ReactNode; onRetry?: () => void; compact?: boolean; job?: JobSnap | null; ways?: Way[];
}) {
  const nav = useAppNav();
  const [s, setS] = useState(0);
  const [askAt, setAskAt] = useState(WAIT_ASK_S);
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    if (err) return;
    const t0 = Date.now();
    setS(0);
    setCancelling(false);
    const id = setInterval(() => setS(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [err]);
  if (!err) {
    return (
      <div className={compact ? 'empty small' : 'panel empty'} role="status">
        {label}{job && job.status === 'running' && <>{' · '}<JobProgress job={job} compact={compact} /></>}
        {s >= WAIT_SHOW_S && <span className="muted" data-testid="load-wait"> · 계산 중 ({s}초)
          {s < askAt && <>{' '}<button type="button" className="btn sm" data-testid="load-cancel" disabled={cancelling}
            onClick={() => { setCancelling(true); cancelAll(); }}>{cancelling ? '취소 중…' : '취소'}</button></>}</span>}
        {s >= askAt && (
          <span className="load-ask" data-testid="load-ask"> · 오래 걸립니다{' '}
            <button type="button" className="btn sm" onClick={() => setAskAt(s + WAIT_ASK_S)}>계속 기다리기</button>{' '}
            <button type="button" className="btn sm" onClick={cancelAll}>취소</button>
          </span>
        )}
      </div>
    );
  }
  if (err.startsWith('취소됨')) {  // (검토 R5-3: a cancel is not a failure — the ApiError of a cancel reads "취소됨 …")
    return (
      <div className={compact ? 'empty small' : 'panel empty'} role="status" data-testid="load-cancelled">
        취소했습니다 {onRetry && <button type="button" className="btn sm" onClick={onRetry}>다시 시도</button>}
      </div>
    );
  }
  const same = /^(404|409)\b/.test(err); // (not found · a state that will not change by itself: [다시 시도] gives the same)
  return (
    <div className={compact ? 'load-error small' : 'panel load-error'} role="alert" data-testid="load-error" data-same={same ? '1' : ''}>
      <b>불러오기 실패</b> <span className="mono">{err}</span>
      {onRetry && !same && <button type="button" className="btn sm" onClick={onRetry}>다시 시도</button>}
      {same && <div className="row small" style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }} data-testid="load-ways">다시 해도 같습니다 — 갈 곳:
        {[...(ways ?? []), ...STANDING].map((w) => <button key={w.to + w.label} type="button" className="btn sm" data-testid={w.testid} onClick={() => nav(w.to)}>{w.label}</button>)}</div>}
      <div className="small muted">계속 실패하면 화면의 요청 ID 와 서버의 data/logs/api.log 를 관리자에게 전달하세요.</div>
    </div>
  );
}
