// E5b: what to do while a DB load waits (≥ 10 s, or paused) — [일시정지 | 재개] between pages (the pages read stay in
// memory, the connection goes back to the pool, the pings go on; after 30 min "받은 n 조각 유지 중"), [상황 점검]
// (login · ping · one row · last-hour count on a connection of its own, ≤ 5 s, next to the usual values), [범위 나누기]
// (equipments in halves or 1-hour parts → fills the ① form; the user starts it). Waiting on is the default.
import { useState } from 'react';
import { api, type JobSnapshot, type QuickCheck } from '../api';
import { splitOptions } from '../lib/splitRange';
import { useUI } from '../store';

export const CHOICES_AFTER_S = 10;
const LONG_PAUSE_S = 30 * 60;

export function WaitChoices({ snap, jobId }: { snap: JobSnapshot; jobId: string }) {
  const set = useUI((s) => s.set);
  const [qc, setQc] = useState<QuickCheck | 'busy' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [splits, setSplits] = useState(false);
  const paused = !!snap.pause;
  const waited = snap.wait?.waited_s ?? 0;
  if (!paused && waited < CHOICES_AFTER_S) return null;
  const check = async () => {
    if (!snap.site) return;
    setQc('busy'); setErr(null);
    try { setQc(await api.quickCheck(snap.site)); } catch (e) { setQc(null); setErr(e instanceof Error ? e.message : String(e)); }
  };
  const opts = snap.filter ? splitOptions(snap.filter) : [];
  const usual = (k: string, q: QuickCheck) => (k === 'login' ? q.usual.login_ms : k === 'ping' ? q.usual.ping_ms : null);
  return (
    <div className="wait-choices small" data-testid="wait-choices">
      <div className="row" style={{ gap: 6 }}>
        {paused
          ? <button type="button" className="btn sm primary" data-testid="resume" onClick={() => api.loadResume(jobId).catch(() => {})}>재개</button>
          : <button type="button" className="btn sm" data-testid="pause" title="받던 조각을 끝까지 받고 멈춤 — 받은 조각은 유지, 재개하면 다음 조각부터"
            onClick={() => api.loadPause(jobId).catch((e) => setErr(e instanceof Error ? e.message : String(e)))}>일시정지</button>}
        <button type="button" className="btn sm" data-testid="quick-check" disabled={qc === 'busy'} onClick={check}>{qc === 'busy' ? '점검 중…' : '상황 점검'}</button>
        <button type="button" className="btn sm" data-testid="split-range" aria-expanded={splits} onClick={() => setSplits(!splits)}>범위 나누기</button>
        <span className="muted">계속 기다려도 됩니다 — 멈춰도 DB 가 빨라지지는 않음</span>
      </div>
      {paused && (
        <div data-testid="paused-note">
          일시정지 {Math.floor((snap.pause!.paused_s) / 60)}분 {Math.round(snap.pause!.paused_s % 60)}초{snap.pause!.holding ? ' · 연결은 풀에 반납, 핑은 계속' : ' · 받던 조각을 마저 받는 중'}
          {snap.pause!.paused_s >= LONG_PAUSE_S && <b data-testid="paused-long"> · 받은 {snap.pause!.pages} 조각 유지 중 ({snap.pause!.rows.toLocaleString()}행)</b>}
        </div>
      )}
      {qc && qc !== 'busy' && (
        <table className="mini" data-testid="quick-check-result">
          <tbody>
            {qc.steps.map((s) => (
              <tr key={s.key} data-ok={s.ok ? 1 : 0}>
                <td>{s.title}</td>
                <td>{s.ms != null ? `${Math.round(s.ms)} ms` : '–'}{usual(s.key, qc) != null ? <span className="muted"> (평소 {Math.round(usual(s.key, qc)!)} ms)</span> : null}</td>
                <td className={s.ok ? '' : 'warn-txt'}>{s.ok ? s.note ?? '정상' : s.note}</td>
              </tr>
            ))}
            <tr><td colSpan={3} className="muted">새 연결로 {qc.elapsed_s.toFixed(1)}초 (상한 {qc.limit_s}초){qc.timed_out ? ' — 시간 초과' : ''}</td></tr>
          </tbody>
        </table>
      )}
      {splits && (
        <div data-testid="split-options">
          {opts.length ? opts.map((o) => (
            <button key={o.key} type="button" className="btn sm" data-testid={`split-${o.key}`} title={o.note}
              onClick={() => { set({ formFill: o.parts[0] }); setSplits(false); }}>{o.label} → ① 폼 채우기</button>
          )) : <span className="muted">나눌 수 없음 — 1시간 이하·설비 1대</span>}
          {opts.length > 0 && <span className="muted"> · 폼만 채웁니다(지금 로드는 그대로) — 확인 후 직접 로드</span>}
        </div>
      )}
      {err && <div className="warn-txt">{err}</div>}
    </div>
  );
}
