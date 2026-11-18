// RC6 [롤 경향 조정 요약] (docs/RC6_DESIGN_ROLL_TREND.md 12.1) — on ① 운영: the roll trend analyzer's thresholds are tuned from
// these numbers copied by hand (the company's statistics never leave it). Shares and medians only: no equipment, model or
// roll name, no measured value. Over the rolls made so far; [n개 더 계산] makes more (bounded per click).
import { useState } from 'react';
import { api } from '../api';
import { useAsync } from '../hooks';

const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 1000) / 10} %`);
const shares = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${k} ${pct(v)}`).join(' · ') || '—';
const KIND: Record<string, string> = { global: '전체', edge: '변', corner: '모서리', pair: '둘의 합', mixed: '섞임', none: '경향 없음' };
const OUT: Record<string, string> = { start: '시작값', slope: '기울기', shape: '모양', jitter: '흔들림' };

export function RolltrendSummary() {
  const [nonce, setNonce] = useState(0);
  const [busy, setBusy] = useState(false);
  const [d, err] = useAsync(() => api.rolltrendSummary(), [nonce]);
  const more = async (n: number) => { setBusy(true); try { await api.rolltrendMore(n); } finally { setBusy(false); setNonce((x) => x + 1); } };
  const rows: [string, string, string][] = d ? [
    ['1', '분석한 롤 · bar · "자료 부족" 롤', `${d.rolls.analysed} · ${d.rolls.bars} · ${d.rolls.too_few} (계산한 롤 ${d.rolls.made} / ${d.rolls.all})`],
    ['2', '자라는 양 (우세 모드) 중앙값 · 90 % · 99 %', `${d.growth_um.p50 ?? '—'} · ${d.growth_um.p90 ?? '—'} · ${d.growth_um.p99 ?? '—'} µm`],
    ['3', '층별 흔들림의 중앙값', d.jitter_um == null ? '—' : `${d.jitter_um} µm`],
    ['4', '"경향 있음" bar 의 비율', pct(d.trend_bar_share)],
    ['5', '되돌아감', shares(d.reset)],
    ['6', '서술 낱말', shares(Object.fromEntries(Object.entries(d.wording).map(([k, v]) => [KIND[k] ?? k, v])))],
    ['7', '많이 나온 유형', d.cases_top.map(([k, v]) => `${k} ${pct(v)}`).join(' · ') || '—'],
    ['8', '이상 bar 의 비율', shares(Object.fromEntries(Object.entries(d.outlier_bar_share).map(([k, v]) => [OUT[k] ?? k, v])))],
    ['9', '기준값 가까이에서 갈린 판정', pct(d.near_threshold)],
    ['10', '주기가 잡힌 롤 · 주기의 중앙값', `${pct(d.periodic.share)} · ${d.periodic.median_layers ?? '—'} 층`],
    ['11', '카메라 의심이 나온 설비 수', String(d.camera_suspect_equipments)],
    ['12', '설비 분석', '원인 분석(단계 6)에서'],
  ] : [];
  return (
    <details className="panel" data-testid="rolltrend-summary">
      <summary className="panel-title" style={{ cursor: 'pointer' }}>롤 경향 조정 요약</summary>
      <div className="small muted">손으로 옮겨 적을 수 있는 숫자 열두 줄 — 설비·모델·롤 이름과 측정값은 넣지 않습니다. 이 숫자로 config\rolltrend_overrides.json 의 기준값을 고칩니다(권고는 저절로 바꾸지 않음).</div>
      {err && <div className="small warn-txt">{err}</div>}
      {d && <>
        <table className="tbl small" data-testid="rolltrend-summary-table"><tbody>
          {rows.map(([n, k, v]) => <tr key={n}><td>{n}</td><td>{k}</td><td data-testid={`rts-${n}`}>{v}</td></tr>)}
        </tbody></table>
        {d.recommend.length > 0 && <ul className="small" data-testid="rolltrend-recommend">
          {d.recommend.map((r, i) => <li key={i}><b>{r.key}</b> {r.now ?? ''}{r.suggest != null ? ` → ${r.suggest} 권고` : ''} — {r.why}</li>)}</ul>}
        <div className="row small" style={{ gap: 6 }}>
          <span className="muted">지금 기준값: {Object.entries(d.settings).map(([k, v]) => `${k} ${v}`).join(' · ')}</span>
          {d.rolls.made < d.rolls.all && <button type="button" className="btn sm" disabled={busy} data-testid="rolltrend-more" onClick={() => { void more(20); }}>
            {busy ? '계산 중…' : `20개 더 계산 (남은 롤 ${d.rolls.all - d.rolls.made})`}</button>}
        </div>
      </>}
    </details>
  );
}
