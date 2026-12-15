// ① 최근 로드: the last loads on this server (any viewer, any dataset), newest first — what came in
// (신규 / 갱신 / 중복), how long it took (다운로드 / 분석) and its warnings; a row opens its details.
import { useState } from 'react';
import { api, type LoadRecord } from '../api';
import { LoadState } from '../components/LoadState';
import { waitText } from '../lib/waitText';
import { useAsync } from '../hooks';
import { useUI } from '../store';

const sec = (s: number | null | undefined) => (s == null ? '–' : s >= 60 ? `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초` : `${s.toFixed(1)}초`);
const at = (s: string | null | undefined) => (s ? s.slice(5, 16).replace('T', ' ') : '–');

/** The 2판 frame's words for the same part (GLOSSARY: 받기 — S7-180 §4-2); the old frame keeps its own. */
export type RecentWords = { title: string; sub: string; none: string; already: string };
const OLD: RecentWords = { title: '최근 로드', sub: '이 서버의 최근 로드 20건 (모든 사용자) — 로드 창을 닫은 뒤에도 요약을 다시 볼 수 있습니다. 행을 누르면 경고·마진율 재현까지 펼칩니다.', none: '아직 로드 기록이 없습니다', already: '이미 로드됨' };
export default function RecentLoads({ plain, words = OLD }: { plain?: boolean; words?: RecentWords } = {}) { // (plain: the 2판 frame — its failure without the old frame's ways · log path)
  const version = useUI((s) => s.dsVersion); // a load just finished → refetch
  const [list, err, , retry] = useAsync(() => api.recentLoads(20), [version]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="panel" data-testid="recent-loads">
      <span className="panel-title">{words.title}</span>
      <span className="panel-sub">{words.sub}</span>
      {err && (plain
        ? <div className="small row" data-testid="recent-err" style={{ gap: 8, alignItems: 'center' }}><span className="warn-txt">{err}</span><button type="button" className="btn sm" onClick={retry}>다시 시도</button></div>
        : <LoadState err={err} onRetry={retry} compact />)}
      {list && !list.length && <div className="small muted">{words.none}</div>}
      {list && list.length > 0 && (
        <table className="tbl">
          <thead><tr><th>끝난 시각</th><th>데이터셋</th><th>출처</th><th>신규 / 갱신 / 중복</th><th>유효 bar · NG</th><th>소요 (다운로드 / 분석)</th><th>경고</th></tr></thead>
          <tbody>
            {list.map((r) => <Row key={r.job_id} r={r} open={open === r.job_id} onToggle={() => setOpen(open === r.job_id ? null : r.job_id)} already={words.already} />)}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Row({ r, open, onToggle, already }: { r: LoadRecord; open: boolean; onToggle: () => void; already: string }) {
  const m = r.merge;
  return (
    <>
      <tr className="click-row" onClick={onToggle} data-testid="recent-load" aria-expanded={open}>
        <td>{open ? '▾' : '▸'} {at(r.finished_at)}</td>
        <td>{r.dataset_name ?? r.dataset_id ?? '–'}</td>
        <td>{r.source === 'db' ? `DB ${r.site ?? ''}${r.filter ? ` · ${at(r.filter.from)} ~ ${at(r.filter.to)}` : ''}` : r.source === 'dispfix' ? '층 변위 다시 셈' : '파일'}</td>{/* (rc9 A: the recompute's record) */}
        <td data-testid="recent-merge">{m ? `${m.new} / ${m.updated} / ${m.skipped}` : '–'}</td>
        <td>{r.n_valid_bars ?? '–'} · {r.n_ng_segments ?? 0}</td>
        <td>{sec(r.elapsed_s)}{r.split ? ` (${sec(r.split.download_s)} / ${sec(r.split.analysis_s)})` : ''}</td>
        <td className={r.n_warnings ? 'warn-txt' : 'muted'}>{r.n_warnings}건</td>
      </tr>
      {open && (
        <tr data-testid="recent-detail">
          <td colSpan={7} className="small">
            <div>올린 시각 {r.uploaded_at.replace('T', ' ')} · 설비 {r.n_equipments}대 · 층수 불일치 {r.n_layer_mismatch ?? 0} · 중복 {r.n_duplicates ?? 0} · {already} {r.n_already_loaded ?? 0}
              {r.filter ? ` · 경계 ${r.filter.boundary === 'time' ? '시각으로 자르기' : '롤 완결'}${r.filter.equips.length ? ` · 설비 ${r.filter.equips.join(', ')}` : ''}${r.filter.models.length ? ` · 제품 모델 ${r.filter.models.join(', ')}` : ''}` : ''}</div>
            {waitText(r.waits) && <div data-testid="recent-waits">DB 대기: {waitText(r.waits)}</div>}
            {r.cache && <div>서버 캐시: 캐시 {r.cache.cache_rows.toLocaleString()}행 + DB {r.cache.db_rows.toLocaleString()}행 ({r.cache.pct}%)</div>}
            {r.margin_check && (
              <div>마진율 재현: 오차 중앙값 {r.margin_check.median_pp} %p · p95 {r.margin_check.p95_pp} %p
                {r.margin_check.grade_match != null ? ` · GRADE 일치율 ${(r.margin_check.grade_match * 100).toFixed(1)}%` : ''}</div>
            )}
            {r.warnings.length > 0 && <ul className="warn-list">{r.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
            {r.n_warnings > r.warnings.length && <div className="muted">… 외 {r.n_warnings - r.warnings.length}건</div>}
          </td>
        </tr>
      )}
    </>
  );
}
