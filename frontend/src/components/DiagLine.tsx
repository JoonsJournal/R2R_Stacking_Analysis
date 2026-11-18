// RC6 4-5 진단 줄 (design 9.1 · 9.2): one line at the top of the analysis charts (the roll-trend tab, the FP run chart — every
// window, the same part): a chip per finding — what grows inside the bars, along the roll, the outlier bars, the verdict —
// and [진단 열기 ▸] (the diagnosis panel) · [원인 분석 ▸] (stage 6). A chip stresses its bars in every window (rtFocus).
import type { Diagnosis } from '../api';
import { useAppNav } from '../lib/nav';
import { useUI } from '../store';

export function DiagLine({ diag, outliers, testid = 'diag-line' }: { diag: Diagnosis | null; outliers: string[]; testid?: string }) {
  const nav = useAppNav();
  const focus = useUI((s) => s.rtFocus);
  const open = useUI((s) => s.diagOpen);
  if (!diag) return <div className="row small muted diag-line" data-testid={testid}>진단 계산 중…</div>; // (the same height: nothing below moves)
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
