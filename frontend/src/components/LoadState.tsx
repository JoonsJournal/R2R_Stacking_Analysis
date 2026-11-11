// Loading / failure of one data request: never an endless "불러오는 중…" — a failure (or the 10 s
// timeout) shows status, request path, request ID and [다시 시도].
import type { ReactNode } from 'react';

export function LoadState({ err, label = '불러오는 중…', onRetry, compact }: {
  err: string | null; label?: ReactNode; onRetry?: () => void; compact?: boolean;
}) {
  if (!err) return <div className={compact ? 'empty small' : 'panel empty'} role="status">{label}</div>;
  return (
    <div className={compact ? 'load-error small' : 'panel load-error'} role="alert" data-testid="load-error">
      <b>불러오기 실패</b> <span className="mono">{err}</span>
      {onRetry && <button type="button" className="btn sm" onClick={onRetry}>다시 시도</button>}
      <div className="small muted">계속 실패하면 화면의 요청 ID 와 서버의 data/logs/api.log 를 관리자에게 전달하세요.</div>
    </div>
  );
}
