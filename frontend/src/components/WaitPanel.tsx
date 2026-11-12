// E5a: why a DB load waits — the phase of the waiting statement, three lamps (network = a ping on a separate
// connection, DB processing = the wait for the first row, transfer = rows/s) against the site's usual values,
// and the cause in words ("…가능성이 큼" with the numbers). The choices: WaitChoices (E5b). Paused: the phase and the ping only.
import type { Lamp, WaitState } from '../api';

const LAMP: Record<Lamp, { color: string; ko: string }> = {
  ok: { color: 'var(--st-ok)', ko: '정상' }, slow: { color: 'var(--st-caution)', ko: '느림' },
  bad: { color: 'var(--st-warning)', ko: '실패' }, idle: { color: 'var(--muted)', ko: '–' },
};
const PHASE: Record<WaitState['phase'], string> = { connect: '연결·로그인', first_row: '첫 행 대기', receive: '행 받는 중', paused: '일시정지' };

export function WaitPanel({ w }: { w: WaitState }) {
  const u = w.usual;
  const lights = w.lights ?? { network: w.ping ? (w.ping.ok ? 'ok' : 'bad') : 'idle', db: 'idle', transfer: 'idle' } as const;
  const lamp = (key: keyof typeof lights, label: string, now: string, usual: string | null) => (
    <span className="row" style={{ gap: 4 }} data-testid={`lamp-${key}`} data-state={lights[key]}
      title={`${label}: ${LAMP[lights[key]].ko}${usual ? ` · 평소 ${usual}` : ''}`}>
      <span style={{ color: LAMP[lights[key]].color }}>●</span> {label} {now}{usual ? <span className="muted"> (평소 {usual})</span> : null}
    </span>
  );
  return (
    <div className="wait-panel small" data-testid="wait-panel" role="status">
      <div className="row" style={{ gap: 12 }}>
        <span data-testid="wait-phase">{PHASE[w.phase]}{w.what === 'page' ? ' · 다운로드 조각' : ''} {w.waited_s.toFixed(0)}초</span>
        {lamp('network', '네트워크 핑', w.ping ? (w.ping.ok ? `${Math.round(w.ping.rtt_ms ?? 0)} ms` : '응답 없음') : '확인 전', u.ping_ms != null ? `${Math.round(u.ping_ms)} ms` : null)}
        {lamp('db', 'DB 처리', `${w.waited_s.toFixed(0)}초`, u.first_row_s != null ? `${u.first_row_s.toFixed(1)}초` : null)}
        {lamp('transfer', '전송', w.rate != null && w.phase === 'receive' ? `${w.rate.toLocaleString()}행/s` : '–', u.rows_per_s != null ? `${Math.round(u.rows_per_s).toLocaleString()}행/s` : null)}
      </div>
      {w.cause && <div className="warn-txt" data-testid="wait-cause"><b>{w.cause.title}</b> — {w.cause.text}</div>}
    </div>
  );
}

