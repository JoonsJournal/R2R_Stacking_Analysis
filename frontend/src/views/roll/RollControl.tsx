// Roll split control: the bar-1 rule (default) with the optional stop rule "정지 ≥ N분", manual
// split/merge mode, list of corrections (rolls_override.json of the dataset) with "적용 안 됨"
// status, progress overlay.
import { appSettings } from '../../lib/appSettings';
import { useEffect, useRef, useState } from 'react';
import type { RollMatrix } from '../../api';

function rollRuleText(m: RollMatrix): string {
  const nApplied = m.overrides.filter((o) => o.applied).length;
  if (m.roll_source === 'roll_map') return '롤 구분 = roll_map.csv';
  if (m.roll_source === 'db') return '롤 구분 = DB(롤 코드·연속성)';
  if (m.roll_source === 'none') return '롤 구분 없음 (시각 없음)';
  return `롤 구분 = bar 1 기준${m.gap_enabled ? ` + 정지 ≥ ${m.gap_minutes}분` : ''}${m.gap_overridden ? ' (이 데이터셋 설정)' : ''}`
    + `${m.n_overrides ? ` · 수동 보정 ${nApplied}/${m.n_overrides}건` : ''}`;
}

export function RollBadge({ m }: { m: RollMatrix }) {
  return (
    <span className={m.roll_source === 'estimated' ? 'chip est' : 'chip'} data-testid="roll-badge"
      title={`${rollRuleText(m)} — ` + (m.roll_source === 'db' // (RC7 T-6: the chip's own words first — at 1366 px it is cut off)
        ? `같은 설비·롤 코드의 bar 를 시각순으로 잇고, bar 사이가 ${m.gap_db ?? appSettings().roll_gap_minutes_db}분 넘게 비면 다른 롤로 나눕니다 (같은 코드가 다시 쓰인 경우). 로드 순서와 무관합니다.`
        : 'bar 번호가 1 인 파일에서 새 롤이 시작됩니다. 하루가 바뀌거나 오래 멈춰도 bar 1 이 오기 전에는 같은 롤입니다. 정지 시간 기준은 선택 사항이고, 수동 보정은 데이터셋 폴더의 rolls_override.json 에 저장됩니다.')}>
      {rollRuleText(m)}
    </span>
  );
}

/** Stop rule (option, default off) on top of the bar-1 rule, and the manual split / merge mode. */
export function GapInput({ m, busy, onGap, editMode, setEditMode }: {
  m: RollMatrix; busy: boolean; onGap: (enabled: boolean, minutes: number) => void; editMode: boolean; setEditMode: (v: boolean) => void;
}) {
  const [v, setV] = useState(String(m.gap_minutes));
  useEffect(() => setV(String(m.gap_minutes)), [m.gap_minutes]);
  const disabled = busy || m.roll_source !== 'estimated';
  if (m.roll_source === 'db') {  // DB rolls: the code and its continuity, not bar 1 / a stop time
    return <span className="muted" style={{ marginLeft: 'auto' }} data-testid="roll-rule">롤 구분: 롤 코드 · bar 사이 {m.gap_db ?? appSettings().roll_gap_minutes_db}분 넘게 비면 새 롤</span>;
  }
  const apply = () => {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0 && n !== m.gap_minutes) onGap(true, n);
    else setV(String(m.gap_minutes));
  };
  return (
    <div className="row" style={{ marginLeft: 'auto', gap: 6 }}>
      <span className="muted">롤 구분: bar 1 기준</span>
      <label className="row muted" style={{ gap: 4 }} title="켜면 bar 1 에 더해, 이 시간 이상 멈춘 곳에서도 롤을 나눕니다">
        <input type="checkbox" checked={m.gap_enabled} disabled={disabled} onChange={(e) => onGap(e.target.checked, m.gap_minutes)} /> 정지 ≥
      </label>
      <input id="gapm" type="number" min={1} className="select sm" style={{ width: 64 }} value={v} disabled={disabled || !m.gap_enabled}
        aria-label="정지 시간(분)" onChange={(e) => setV(e.target.value)} onBlur={apply} onKeyDown={(e) => e.key === 'Enter' && apply()} />
      <span className="muted">분에서도 나누기</span>
      <button type="button" className={`btn sm${editMode ? ' primary' : ''}`} disabled={disabled} onClick={() => setEditMode(!editMode)}>
        {editMode ? '분할/병합 끝내기' : '롤 분할/병합…'}
      </button>
    </div>
  );
}

export function OverridePanel({ m, busy, onUndo, onReset }: {
  m: RollMatrix; busy: boolean; onUndo: (uid: string) => void; onReset: () => void;
}) {
  return (
    <section className="panel mx-edit">
      <div className="row">
        <span className="panel-title">롤 분할/병합 (수동 보정)</span>
        <span className="small muted">셀 클릭 = 이 bar 에서 새 롤 시작 · 행 머리글 클릭 = 위 롤과 병합 · 데이터셋별 rolls_override.json 에 저장, 재로드에도 유지</span>
        <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} disabled={busy || (!m.n_overrides && !m.gap_overridden)} onClick={onReset}>
          모두 초기화 (정지 {m.gap_default}분)
        </button>
      </div>
      {m.overrides.length ? (
        <table className="tbl small">
          <thead><tr><th>보정</th><th>bar</th><th>시작 시각</th><th>상태</th><th /></tr></thead>
          <tbody>
            {m.overrides.map((o) => (
              <tr key={o.uid} className={o.applied ? '' : 'muted'}>
                <td>{o.kind === 'split' ? '분할 (새 롤 시작)' : '병합 (앞 롤과)'}</td>
                <td>{o.label ?? o.uid}</td>
                <td>{o.start_time?.replace('T', ' ').slice(0, 16) ?? '–'}</td>
                <td>{o.applied ? '적용됨' : `적용 안 됨 — ${o.reason}`}</td>
                <td><button type="button" className="btn sm" disabled={busy} onClick={() => onUndo(o.uid)}>취소</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <span className="small muted">보정 없음</span>}
    </section>
  );
}

const STEPS = ['롤 재추정', '층수 기준 · 풀링 대상 재계산', '사전 집계 갱신'];

export function ProgressOverlay({ label, done }: { label: string; done: Record<string, number> | null }) {
  const [t, setT] = useState(0);
  const t0 = useRef(performance.now());
  useEffect(() => {
    const id = window.setInterval(() => setT((performance.now() - t0.current) / 1000), 100);
    return () => window.clearInterval(id);
  }, []);
  const k = done ? STEPS.length : Math.min(STEPS.length - 1, Math.floor(t / 0.6));
  return (
    <div className="mx-overlay" role="status" aria-live="polite">
      <div className="panel" style={{ minWidth: 320 }}>
        <span className="panel-title">{label}</span>
        {STEPS.map((s, i) => (
          <div key={s} className="row small">
            <span style={{ width: 16 }}>{i < k ? '✓' : i === k ? '…' : '·'}</span>{s}
          </div>
        ))}
        <span className="small muted">{done ? `완료 · ${Object.entries(done).map(([a, b]) => `${a.replace('_s', '')} ${b}s`).join(' · ')}` : `${t.toFixed(1)} s`}</span>
      </div>
    </div>
  );
}
