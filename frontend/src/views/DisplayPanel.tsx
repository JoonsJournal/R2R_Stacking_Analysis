// ① 표시 한계·하한 (PLAN O8 · D3): the display table edited here — per index the 주의 / 경고 limits, the quality score
// weights, the comparison's sample levels — saved as overrides in the server's config folder, every change in the
// history with [되돌리기]; [기본값으로]. The engine floors are shown read-only with the D3 tool next to them: the
// current dataset's p50 · p90 · p95 and the share of bars over each floor (no floor is changed here).
import { shared } from '../lib/sharedSettings';
import { useState } from 'react';
import { api, ApiError } from '../api';
import { useAsync } from '../hooks';
import { fmt } from '../lib/format';
import { useUI } from '../store';

type Ov = Record<string, Record<string, unknown>>;

export function DisplayPanel() {
  const notify = useUI((s) => s.notify);
  const [nonce, setNonce] = useState(0);
  const [info] = useAsync(() => api.displaySettings(), [nonce]);
  const [floors] = useAsync(() => api.floorsTool().catch(() => null), [nonce]);
  const [ov, setOv] = useState<Ov | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!info) return null;
  const cur: Ov = ov ?? (info.overrides as Ov);
  const val = (top: string, key: string, sub?: string): number | undefined => {
    const o = cur[top] as Record<string, unknown> | undefined, d = info.display[top] as Record<string, unknown> | undefined;
    const pick = (x: unknown) => (sub ? (x as Record<string, unknown> | undefined)?.[sub] : x);
    const v = pick(o?.[key]) ?? pick(d?.[key]);
    return typeof v === 'number' ? v : undefined;
  };
  const flag = (top: string, key: string): boolean => { // (U-201 ②: an on / off — the override, else the built-in value)
    const o = cur[top] as Record<string, unknown> | undefined, d = info.display[top] as Record<string, unknown> | undefined;
    return (o?.[key] ?? d?.[key]) !== false;
  };
  const put = (top: string, key: string, v: number | boolean | null, sub?: string) => {
    const next: Ov = JSON.parse(JSON.stringify(cur));
    next[top] = next[top] ?? {};
    if (sub) next[top][key] = { ...(next[top][key] as object ?? {}), [sub]: v };
    else next[top][key] = v;
    setOv(next); setErr(null);
  };
  const done = (p: Promise<unknown>) => p.then(() => { setOv(null); setErr(null); setNonce((n) => n + 1); })
    .catch((e: unknown) => { if (e instanceof ApiError && e.status === 422) setErr(e.detail); else notify(e instanceof Error ? e.message : String(e)); });
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  const metrics = Object.entries(info.base.metrics as Record<string, { caution?: number; warning?: number; label?: string }>)
    .filter(([, m]) => typeof m.caution === 'number' || typeof m.warning === 'number');
  return (
    <details className="panel small" data-testid="display-panel">
      <summary><b>표시 한계·하한</b> — 화면에서 바꾼 값 {Object.keys(info.overrides).length ? '있음' : '없음'} · 변경 {info.history.length}번</summary>
      <div className="row" style={{ gap: 16, flexWrap: 'wrap', alignItems: 'flex-start', marginTop: 6 }}>
        <div>
          <b>품질 점수 가중치</b>
          <div className="row" style={{ gap: 4 }}>{['A', 'B', 'C', 'D', 'E'].map((g) => (
            <label key={g} className="row" style={{ gap: 2 }}>{g}<input className="input sm" style={{ width: 46 }} data-testid={`disp-w-${g}`} value={val('quality_weights', g) ?? ''}
              onChange={(e) => put('quality_weights', g, num(e.target.value))} /></label>))}</div>
          <label className="row" style={{ gap: 4, marginTop: 6 }} title="받기(DB · 파일 · 더하기)가 끝나면 새 롤 · 바뀐 롤의 현상 표지를 뒤에서 셈 — 끄면 지도가 물을 때만">
            <input type="checkbox" data-testid="disp-precompute" checked={flag('calc', 'precompute_phenom')} onChange={(e) => put('calc', 'precompute_phenom', e.target.checked)} />
            받기가 끝나면 현상 표지를 뒤에서 미리 셈</label>
          <b style={{ display: 'block', marginTop: 6 }}>설비 비교 표본 기준</b>
          {(['judge_min_bars', 'judge_min_rolls', 'show_min_bars', 'show_min_rolls'] as const).map((k) => (
            <label key={k} className="row" style={{ gap: 4 }}>{{ judge_min_bars: '판정 bar', judge_min_rolls: '판정 롤', show_min_bars: '표본 적음 bar', show_min_rolls: '표본 적음 롤' }[k]}
              <input className="input sm" style={{ width: 52 }} data-testid={`disp-lv-${k}`} value={val('compare_levels', k) ?? ''} onChange={(e) => put('compare_levels', k, num(e.target.value))} /></label>))}
        </div>
        <div style={{ maxHeight: 220, overflow: 'auto' }}>
          <b>지수별 주의 · 경고 (매트릭스·타임라인 색, 한계선)</b>
          <table className="tbl small"><tbody>{metrics.map(([k, m]) => (
            <tr key={k} data-testid="disp-metric" data-key={k}><td>{m.label ?? k}</td>
              <td><input className="input sm" style={{ width: 56 }} aria-label={`${k} 주의`} value={val('metrics', k, 'caution') ?? ''} onChange={(e) => put('metrics', k, num(e.target.value), 'caution')} /></td>
              <td><input className="input sm" style={{ width: 56 }} aria-label={`${k} 경고`} value={val('metrics', k, 'warning') ?? ''} onChange={(e) => put('metrics', k, num(e.target.value), 'warning')} /></td></tr>))}
          </tbody></table>
        </div>
        <div>
          <b>엔진 하한 (읽기 전용) · D3 재보정 도구</b>
          {floors ? (
            <table className="tbl small" data-testid="floors-tool"><thead><tr><th>지수</th><th>하한</th><th>p50</th><th>p90</th><th>p95</th><th>하한 이상</th></tr></thead>
              <tbody>{floors.floors.map((f) => (
                <tr key={f.key} data-testid="floor-row" data-key={f.key}><td>{f.name}</td><td>{fmt(f.floor, 2)}</td><td>{fmt(f.p50 ?? NaN, 2)}</td><td>{fmt(f.p90 ?? NaN, 2)}</td>
                  <td>{fmt(f.p95 ?? NaN, 2)}</td><td>{f.over == null ? '–' : `${fmt(f.over * 100, 0)} %`}</td></tr>))}</tbody></table>) : <div className="muted">데이터셋을 고르면 분포가 보입니다</div>}
          <div className="muted">{floors?.note ?? ''} · bar {floors?.floors[0]?.n ?? 0}개 기준, t 값 {floors?.t_min ?? ''} 초과일 때 확정</div>
        </div>
      </div>
      {err && <div className="warn-txt" data-testid="disp-error">{err.split('\n').map((x) => <div key={x}>{x}</div>)}</div>}
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <button type="button" className="btn sm primary" data-testid="disp-save" disabled={!ov} onClick={() => ov && void shared.display(ov, '지금 값', Object.entries(ov).map(([k, v]) => `${k} ${JSON.stringify(v)}`).join(' · ').slice(0, 160)).then((r) => { if (r) done(Promise.resolve(r)); })}>저장</button>
        <button type="button" className="btn sm" data-testid="disp-reset" disabled={!Object.keys(info.overrides).length} onClick={() => void shared.displayRevert('고친 값').then((r) => { if (r) done(Promise.resolve(r)); })}>기본값으로</button>
        {ov && <button type="button" className="btn sm" onClick={() => { setOv(null); setErr(null); }}>고친 것 버리기</button>}
      </div>
      {info.history.length > 0 && (
        <div style={{ marginTop: 6 }} data-testid="disp-history"><b>변경 이력</b>
          {info.history.slice(0, 8).map((h, i) => (
            <div key={`${i}-${h.at}`} className="row" style={{ gap: 6 }} data-testid="disp-history-row">
              <span className="muted">{h.at.replace('T', ' ')}</span>
              <span>{h.changes.map((c) => `${c.path} ${c.old ?? '—'} → ${c.new ?? '—'}`).join(' · ')}{h.note ? ` (${h.note})` : ''}</span>
              <button type="button" className="btn sm" onClick={() => void shared.displayRevert('지금 값', h.at).then((r) => { if (r) done(Promise.resolve(r)); })}>되돌리기</button>
            </div>))}
        </div>)}
    </details>
  );
}
