// ① 데이터셋 관리 (PLAN O2 · O3): [모두 다시 계산] — every dataset not ready for this version recomputed in the
// background with its progress (n / total, the current one) and [취소] (stops before the next one); the disk line —
// free space of the data folder's disk (a warning when short), the datasets' and the DB row cache's size — and
// [캐시 정리] (the row cache only, confirmed). The list itself (rows, size, 계산 버전) is LoadView's Datasets.
import { useEffect, useState } from 'react';
import { api, type RecomputeAll } from '../api';
import { ConfirmDialog } from '../components/Notice';
import { useAsync } from '../hooks';
import { bytes } from '../lib/format';
import { useUI } from '../store';

export function DatasetOps({ stale }: { stale: number }) {
  const bump = useUI((s) => s.bumpDataset);
  const notify = useUI((s) => s.notify);
  const [job, setJob] = useState<RecomputeAll | null>(null);
  const [nonce, setNonce] = useState(0);
  const [disk] = useAsync(() => api.disk(), [nonce]);
  const [ask, setAsk] = useState(false);
  useEffect(() => { api.recomputeAllStatus().then(setJob).catch(() => {}); }, []);
  useEffect(() => {  // follow a running job
    if (job?.status !== 'running') return;
    const t = setTimeout(() => api.recomputeAllStatus().then((s) => { setJob(s); if (s.status !== 'running') { bump(); setNonce((n) => n + 1); } }).catch(() => {}), 1000);
    return () => clearTimeout(t);
  }, [job, bump]);
  const running = job?.status === 'running';
  const failed = (job?.results ?? []).filter((r) => !r.ok);
  return (
    <div className="ds-ops" data-testid="ds-ops">
      <div className="row small" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className="btn sm" data-testid="recompute-all" disabled={running}
          title="이 버전의 계산으로 아직 바뀌지 않은 데이터셋을 모두 뒤에서 다시 계산 (열 때 기다리지 않게)"
          onClick={() => api.recomputeAll().then(setJob).catch((e) => notify(e instanceof Error ? e.message : String(e)))}>
          모두 다시 계산{stale ? ` (${stale}개 필요)` : ''}</button>
        {running && (
          <span data-testid="recompute-progress">다시 계산 중 {job.done}/{job.total}{job.current ? ` — ${job.current}` : ''}
            <button type="button" className="btn sm" style={{ marginLeft: 6 }} data-testid="recompute-cancel" disabled={job.cancel}
              onClick={() => api.recomputeAllCancel().then(setJob)}>{job.cancel ? '다음 전에 멈춤…' : '취소'}</button></span>)}
        {job && (job.status === 'done' || job.status === 'cancelled') && (
          <span className="muted" data-testid="recompute-result">
            {job.status === 'cancelled' ? '취소됨' : '완료'} — {job.done}/{job.total}개{job.skipped ? ` (이미 최신 ${job.skipped}개)` : ''}
            {failed.length > 0 && <span className="warn-txt"> · 실패 {failed.length}개: {failed.map((f) => `${f.name} (${f.error})`).join(', ')}</span>}
          </span>)}
        {disk && (
          <span className={`muted${disk.warn ? ' warn-txt' : ''}`} data-testid="disk-line" style={{ marginLeft: 'auto' }}>
            {disk.warning ?? `디스크 여유 ${bytes(disk.free_bytes)} / ${bytes(disk.total_bytes)}`} · 데이터셋 {bytes(disk.datasets_bytes)} · DB 캐시 {bytes(disk.cache_bytes)}
            <button type="button" className="btn sm" style={{ marginLeft: 6 }} data-testid="cache-clear" disabled={!disk.cache_bytes} onClick={() => setAsk(true)}>캐시 정리</button>
            <a className="btn sm" style={{ marginLeft: 6, textDecoration: 'none' }} data-testid="diag-bundle" href={api.diagnosticUrl()} download
              title="문제가 생겼을 때 개발자에게 보낼 한 파일 — 버전·설정·로그(가림)·최근 작업·데이터셋 모양. 측정값·설비/모델 이름·호스트·계정·비밀번호는 넣지 않음">진단 묶음 내보내기</a>
          </span>)}
      </div>
      {ask && disk && (
        <ConfirmDialog title="DB 캐시 정리" body={`DB 에서 받아 둔 행 캐시 ${bytes(disk.cache_bytes)} 를 지웁니다 (${disk.cache_dir}). 데이터셋은 그대로이고, 캐시는 다음 로드 때 DB 에서 다시 받습니다.`}
          confirm="정리" onConfirm={() => { setAsk(false); api.clearCache().then((r) => { notify(`캐시 ${bytes(r.cleared_bytes)} 정리됨`); setNonce((n) => n + 1); }); }}
          onCancel={() => setAsk(false)} />)}
    </div>
  );
}
