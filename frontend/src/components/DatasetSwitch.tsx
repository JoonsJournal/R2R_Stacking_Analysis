import { api, useDatasetId } from '../api';
import { useAsync } from '../hooks';
import { useAppNav } from '../lib/nav';
import { FORMAT_KO, period } from '../lib/format';
import { useUI } from '../store';

/** This viewer's dataset (name · format · bars · period) with a switcher — the choice is per browser. */
export function DatasetSwitch() {
  const version = useUI((s) => s.dsVersion);
  const current = useDatasetId();
  const nav = useAppNav();
  const [list, err, , retry] = useAsync(() => api.datasets(), [version]);
  const mine = list?.find((d) => d.id === current);
  if (err) return <span className="chip warn" title={err}>데이터셋 목록 실패 <button type="button" className="btn sm" onClick={retry}>다시 시도</button></span>;
  if (!list) return <span className="chip">데이터셋 …</span>;
  if (!list.length) return <span className="chip warn" data-testid="no-dataset">활성 데이터셋 없음 · ① 에서 로드</span>;
  return (
    <span className="row" style={{ gap: 6 }} title={mine ? `${FORMAT_KO[mine.format] ?? mine.format} · ${mine.source === 'db' ? `DB ${mine.site} · 시각 = ${mine.tz ?? '사이트'} 현지 · bar ${mine.n_files}개` : `파일 ${mine.n_files}개`} — 이 브라우저에서만 바뀝니다` : ''}>
      <label htmlFor="ds" className="small">데이터셋</label>
      <select id="ds" className="select sm" value={current ?? ''} style={{ maxWidth: 360 }}
        onChange={(e) => nav(`/roll?dataset=${encodeURIComponent(e.target.value)}`)}>
        {list.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name} · {FORMAT_KO[d.format] ?? d.format} · bar {d.n_bars} · {period(d.period)}
          </option>
        ))}
      </select>
      {mine?.notice && (
        <span className="chip warn" data-testid="storage-notice" title={mine.notice}>이전 형식으로 열림</span>
      )}
      {mine?.dummy_reload && ( // (U-133 · review S5-11 조건 2)
        <span className="chip warn" data-testid="dummy-reload" title="더미 층을 가르기 앞에 받은 데이터 세트입니다 — 2026-11-25 뒤의 bar 는 처음 n 층의 더미(ADDITIONAL_DATUM)가 보통 층으로 섞여 있습니다. ① 에서 그 기간을 다시 불러오면 더미가 빠집니다">
          더미 층 — 다시 불러오기
        </span>
      )}
      {mine?.needs_reload && (
        <span className="chip warn" data-testid="needs-reload" title="rc5 계산 규칙(홀짝 열·측정값·Datum N=20 저장 지수) 이전에 로드한 DB 데이터셋입니다. ① 에서 같은 기간을 새 데이터셋으로 다시 로드하세요 — 서버 캐시가 있으면 재로드는 DB 를 다시 읽지 않습니다">
          다시 로드 필요
        </span>
      )}
    </span>
  );
}
