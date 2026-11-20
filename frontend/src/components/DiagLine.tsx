// RC6 4-5 진단 줄 (design 9.1 · 9.2): one line at the top of the analysis charts (the roll-trend tab, the FP run chart — every
// window, the same part): a chip per finding — what grows inside the bars, along the roll, the outlier bars, the verdict —
// and [진단 열기 ▸] (the diagnosis panel) · [원인 분석 ▸] (stage 6). A chip stresses its bars in every window (rtFocus).
import { useEffect, useState } from 'react';
import { type Diagnosis, useJob } from '../api';
import { JobProgress } from './LoadState';
import { useAppNav } from '../lib/nav';
import { useUI } from '../store';

export function DiagLine({ diag, outliers, testid = 'diag-line', err = null, onRetry }: {
  diag: Diagnosis | null; outliers: string[]; testid?: string; err?: string | null; onRetry?: () => void;
}) {
  const nav = useAppNav();
  const focus = useUI((s) => s.rtFocus);
  const open = useUI((s) => s.diagOpen);
  // 검토 R5-2: waiting says how long; a failure or a cancel is said, with [다시 시도] ("진단 계산 중…" stayed for 5 minutes
  // when the answer could not be read)
  const [s, setS] = useState(0);
  const job = useJob('diagnosis'); // (RC8 묶음 C: the server job's stages)
  useEffect(() => {
    if (diag || err) return;
    const t0 = Date.now(); setS(0);
    const id = setInterval(() => setS(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [diag, err]);
  if (!diag) {  // (the same height: nothing below moves)
    if (err) {
      return (
        <div className="row small diag-line" data-testid={testid} data-state={err.startsWith('취소됨') ? 'cancelled' : 'failed'}>
          <span className={err.startsWith('취소됨') ? 'muted' : 'warn-txt'} data-testid={`${testid}-err`} title={err}>
            {err.startsWith('취소됨') ? '진단 취소했습니다' : `진단 못 함 — ${err.split(' — ').slice(-1)[0]}`}</span>
          {onRetry && <button type="button" className="btn sm" data-testid={`${testid}-retry`} onClick={onRetry}>다시 시도</button>}
        </div>);
    }
    return <div className="row small muted diag-line" data-testid={testid} data-state="waiting">진단 계산 중…{job && job.status === 'running' ? <>{' '}<JobProgress job={job} compact /></> : s >= 3 ? ` (${s}초)` : ''}</div>;
  }
  const stress = (label: string, bars: string[]) => useUI.getState().set({ rtFocus: focus?.label === label ? null : { label, bars } });
  const chip = (key: string, text: string, bars: string[] = []) => (
    <button key={key} type="button" className={`chip${focus?.label === key ? ' accent' : ''}`} data-testid={`${testid}-${key}`} title={`${text}\n— 누르면 해당 bar 를 모든 창에서 강조 (다시 누르면 해제)`}
      onClick={() => stress(key, bars)}>{text}</button>);
  const top = diag.candidates.filter((c) => c.strength !== '배제').slice(0, 1)[0];
  return (
    <div className="row small diag-line" style={{ gap: 6 }} data-testid={testid} data-level={diag.level}>
      {chip('inside', `bar 안: ${diag.head.inside}${diag.head.rho ? ` · ${diag.head.rho}` : ''}`)}
      {chip('along', `롤 방향: ${diag.head.along}`)}
      {outliers.length > 0 && chip('outliers', `이상 bar ${outliers.length}`, outliers)}
      <span className="chip" data-testid={`${testid}-verdict`} title={top ? `가장 앞선 후보 ${top.id} ${top.pct}` : ''}>{diag.verdict}</span>
      <span style={{ marginLeft: 'auto' }} />
      <button type="button" className={`btn sm${open ? ' on' : ''}`} data-testid={`${testid}-open`} onClick={() => useUI.getState().set({ diagOpen: !open })}>진단 {open ? '닫기' : '열기'} ▸</button>
      <button type="button" className="btn sm" data-testid={`${testid}-cause`} title="원인 분석 — 지금의 설비 · 롤 · 조건을 넘겨줌 (별도 창에서는 본 창이 넘어감)"
        onClick={() => { const c = useUI.getState().fprunCtx; if (c) nav(`/cause?eq=${encodeURIComponent(c.eq)}&rolls=${encodeURIComponent(c.rolls.join(','))}`); }}>원인 분석 ▸</button>
    </div>
  );
}
