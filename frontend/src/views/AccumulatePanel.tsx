// ① 자동 누적 (PLAN O6): every day at a set time the set equipments' rows since the last success are added to one
// dataset (the same load as [추가], in the load queue). Off by default; the state — last success, last result, the
// error, the next run — and [지금 실행]. The setting lives in the server's config folder (accumulate.json).
import { shared } from '../lib/sharedSettings';
import { useState } from 'react';
import { api, type AccumulateInfo, type DatasetInfo } from '../api';
import { useAsync } from '../hooks';
import { useUI } from '../store';

export function AccumulatePanel({ datasets }: { datasets: DatasetInfo[] | null }) {
  const notify = useUI((s) => s.notify);
  const [nonce, setNonce] = useState(0);
  const [info, , , retry] = useAsync(() => api.accumulate(), [nonce]);
  const [sites] = useAsync(() => api.sites(), []);
  const [edit, setEdit] = useState<AccumulateInfo['config'] | null>(null);
  if (!info) return null;
  const c = edit ?? info.config, st = info.state;
  const dbs = (datasets ?? []).filter((d) => d.source === 'db');
  const save = (next: AccumulateInfo['config']) => shared.accumulate(next, JSON.stringify(info?.config ?? {}).slice(0, 120), JSON.stringify(next).slice(0, 120)).then((r) => { if (!r) return; setEdit(null); setNonce((n) => n + 1); })
    .catch((e) => notify(e instanceof Error ? e.message : String(e)));
  return (
    <details className="panel small acc-panel" data-testid="accumulate" data-enabled={info.config.enabled ? 1 : 0}>
      <summary><b>자동 누적</b> — {info.config.enabled ? `켜짐 · 매일 ${info.config.at}${info.next ? ` (다음 ${info.next.replace('T', ' ')})` : ''}` : '꺼짐'}
        {st.last_ok && <span className="muted"> · 마지막 성공 {st.last_ok.replace('T', ' ').slice(0, 16)}</span>}
        {st.error && <span className="warn-txt" data-testid="accumulate-error"> · {st.error}</span>}</summary>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
        <label className="row" style={{ gap: 4 }}><input type="checkbox" data-testid="accumulate-on" checked={c.enabled}
          onChange={(e) => setEdit({ ...c, enabled: e.target.checked })} /> 켜기</label>
        <label className="row" style={{ gap: 4 }}>사이트
          <select className="select sm" data-testid="accumulate-site" value={c.site ?? ''} onChange={(e) => setEdit({ ...c, site: e.target.value || null })}>
            <option value="">—</option>{(sites?.sites ?? []).map((s) => <option key={s.id} value={s.id}>{s.name ?? s.id}</option>)}
          </select></label>
        <label className="row" style={{ gap: 4 }}>시각 <input className="input sm" style={{ width: 64 }} data-testid="accumulate-at" value={c.at}
          onChange={(e) => setEdit({ ...c, at: e.target.value })} /></label>
        <label className="row" style={{ gap: 4 }}>데이터셋
          <select className="select sm" data-testid="accumulate-dataset" value={c.dataset ?? ''} onChange={(e) => setEdit({ ...c, dataset: e.target.value || null })}>
            <option value="">—</option>{dbs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select></label>
        <label className="row" style={{ gap: 4 }} title="쉼표로 구분, 비우면 모든 설비">설비
          <input className="input sm" style={{ width: 180 }} data-testid="accumulate-equips" value={c.equips.join(', ')}
            onChange={(e) => setEdit({ ...c, equips: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></label>
        <button type="button" className="btn sm primary" data-testid="accumulate-save" disabled={!edit} onClick={() => edit && save(edit)}>저장</button>
        <button type="button" className="btn sm" data-testid="accumulate-run" disabled={!info.config.site || !info.config.dataset}
          onClick={() => api.runAccumulate().then(() => setNonce((n) => n + 1)).catch((e) => notify(e instanceof Error ? e.message : String(e)))}>지금 실행</button>
        <button type="button" className="btn sm" onClick={retry}>새로 고침</button>
      </div>
      <div className="muted" data-testid="accumulate-state" style={{ marginTop: 4 }}>
        {st.last_result ? `마지막 회차: ${st.last_result}${st.last_round ? ` (${st.last_round.replace('T', ' ').slice(0, 16)})` : ''}` : '아직 회차 없음'}
        {st.last_to && ` · 받은 데까지 ${st.last_to.replace('T', ' ').slice(0, 16)}`}
        {' '}· 매일 정한 시각에 지난 성공 이후 ~ 지금 −20분을 [추가] 와 같은 방법으로 넣음 (최대 {c.max_days}일, 사용자 로드 중이면 잠시 뒤)
      </div>
    </details>
  );
}
