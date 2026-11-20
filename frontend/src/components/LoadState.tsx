// Loading / failure of one data request (PLAN P5 · RC7 1-1): no fixed time limit — the step's name at once, after 3 s
// "계산 중 (n초)" with [취소] (it ends at once: "취소했습니다" and [다시 시도], 검토 R5-3), after a minute [계속 기다리기 | 취소]; a failure
// shows status, request path, request ID and [다시 시도].
import { useEffect, useState, type ReactNode } from 'react';
import { cancelAll } from '../api';

const WAIT_SHOW_S = 3;
const WAIT_ASK_S = 60;

export function LoadState({ err, label = '불러오는 중…', onRetry, compact }: {
  err: string | null; label?: ReactNode; onRetry?: () => void; compact?: boolean;
}) {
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
        {label}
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
  return (
    <div className={compact ? 'load-error small' : 'panel load-error'} role="alert" data-testid="load-error">
      <b>불러오기 실패</b> <span className="mono">{err}</span>
      {onRetry && <button type="button" className="btn sm" onClick={onRetry}>다시 시도</button>}
      <div className="small muted">계속 실패하면 화면의 요청 ID 와 서버의 data/logs/api.log 를 관리자에게 전달하세요.</div>
    </div>
  );
}
