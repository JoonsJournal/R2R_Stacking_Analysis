import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { formLoadedInto } from '../lib/dbForm';
import { WaitPanel } from '../components/WaitPanel';
import { WaitChoices } from '../components/WaitChoices';
import { waitText } from '../lib/waitText';
import { store, stored, useAppNav } from '../lib/nav';
import { api, type Conflict, type FileRow, type JobLog, type JobSnapshot, type LoadSummary } from '../api';
import { STALL_S, stallWord, useStall } from '../lib/stall';
import { useUI } from '../store';
import { period } from '../lib/format';
import { downloadUrl } from '../lib/download';

/** FEEDBACK_1127 F11 (가): the log draws its last lines only (a load of tens of thousands of lines made the page stop). */
const LOG_SHOWN = 500;

const STATE_ICON: Record<string, string> = { pending: '○', running: '◐', done: '●', warn: '▲' };
const LEVEL_KO: Record<JobLog['level'], string> = { info: '정보', warn: '경고', error: '오류', dup: '중복', ng: 'NG 분할' };

function dur(s: number | null | undefined): string {
  if (s == null || !isFinite(s)) return '–';
  const m = Math.floor(s / 60);
  return m ? `${m}분 ${Math.round(s % 60)}초` : `${s.toFixed(1)}초`;
}

/** Load progress modal: cannot be closed while running (only minimised); summary when done. */
export function LoadModal() {
  const job = useUI((s) => s.loadJob);
  const set = useUI((s) => s.set);
  const bump = useUI((s) => s.bumpDataset);
  const nav = useAppNav();
  const loc = useLocation();
  const [snap, setSnap] = useState<JobSnapshot | null>(null);
  const askNow = useRef<() => void>(() => {});
  const cut = useUI((s) => s.loadCut);
  const [logs, setLogs] = useState<JobLog[]>([]);
  const logBox = useRef<HTMLDivElement>(null);
  const finished = snap != null && ['done', 'failed', 'cancelled'].includes(snap.status);
  const awayAtDone = useRef(false); // minimised when it finished: the viewer is elsewhere — no automatic move

  useEffect(() => {
    if (!job) return;
    setSnap(null);
    setLogs([]);
    awayAtDone.current = false;
    // S7-31a (현장 rc3): the stream is opened again after an error (from the logs the window has) and, while nothing comes
    // for 3 s, the job is asked (GET /load/{id}) — rc3 closed the stream on its first error and never heard of the job
    // again: '취소 중…' for ever while the server had cancelled in a second.
    let stopped = false, es: EventSource | null = null, last = Date.now(), seen = 0, again: ReturnType<typeof setTimeout> | null = null;
    askNow.current = () => { if (!stopped) api.loadSnap(job.id, seen).then(take).catch(() => {}); }; // (asked at once after a cancel is taken)
    const take = (s: JobSnapshot) => {
      if (stopped) return;
      last = Date.now();
      if (useUI.getState().loadCut != null) set({ loadCut: null }); // (heard again)
      if (s.log_count < seen) return; // (an older answer than one already taken)
      const fresh = s.log_count - seen; // (the stream and a question may both bring the same lines — only the new ones)
      seen = s.log_count;
      setSnap(s);
      useUI.getState().set({ jobSnap: s });
      if (fresh > 0 && s.logs.length) { const add = s.logs.slice(-fresh); setLogs((l) => [...l, ...add]); }
      if (['done', 'failed', 'cancelled'].includes(s.status)) {
        stopped = true; es?.close(); if (again) clearTimeout(again);
        if (s.status === 'done') {
          awayAtDone.current = !!useUI.getState().loadJob?.minimized;
          if (s.source === 'db' && s.site && s.summary?.dataset_id) formLoadedInto(s.site, s.summary.dataset_id); // ① default target
          bump(); // the dataset list changed → refetch
          // the uploader goes on with what they loaded (only this browser: others keep their choice)
          const id = s.summary?.dataset_id;
          if (id && id !== useUI.getState().dataset) {
            const q = new URLSearchParams(window.location.search);
            q.set('dataset', id);
            nav(`${loc.pathname}?${q}`, { replace: true });
          }
        }
      }
    };
    const open = () => {
      if (stopped) return;
      es = api.loadEvents(job.id, seen);
      es.onmessage = (ev) => take(JSON.parse(ev.data) as JobSnapshot);
      es.onerror = () => { es?.close(); es = null; if (!stopped) again = setTimeout(open, 1000); }; // (open it again — not closed for good)
    };
    const watch = setInterval(() => { // (a stream can also go quiet without an error — a proxy holding it)
      if (stopped || Date.now() - last < 3000) return;
      api.loadSnap(job.id, seen).then(take).catch(() => { if (!stopped && useUI.getState().loadCut == null) set({ loadCut: last }); }); // (S7-31a ④: nothing heard — said, not counted as a wait)
    }, 1000);
    open();
    return () => { stopped = true; es?.close(); clearInterval(watch); if (again) clearTimeout(again); set({ loadCut: null }); };
  }, [job?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { logBox.current?.scrollTo({ top: logBox.current.scrollHeight }); }, [logs.length]);
  // S7-31a ④ (가): a page opened again (or reloaded) comes back to a load the server is still running — as the small pill
  // (the status line names it · a click opens the window and its [취소]); rc3 forgot it, and with it the only way to stop it
  useEffect(() => {
    if (useUI.getState().loadJob) return;
    api.runningLoads().then((l) => { const r = l[0]; if (r && !useUI.getState().loadJob) set({ loadJob: { id: r.job_id, minimized: true } }); }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const running = snap?.status === 'running' || snap?.status === 'queued';
  // E4: the button is locked and "취소 중…" shows on the click (the server answers 'cancelling' right after)
  const [asked, setAsked] = useState<number | null>(null);
  // S7-31a ③: the cancel says only what is known — sending · the server took it (its own words come with the job) · no answer
  const [ack, setAck] = useState<'sending' | 'acked' | 'failed' | null>(null);
  useEffect(() => { setAsked(null); setAck(null); }, [job?.id]);
  const [refused, setRefused] = useState(false); // F10 (가): the server would not cancel (saving) — said so, not "취소 중…" forever
  const noCancel = !finished && (refused || snap?.not_cancellable === 'saving');
  const cancelling = !finished && !noCancel && (asked != null || snap?.status === 'cancelling');
  const [, tick] = useState(0);
  useEffect(() => { if (!cancelling) return; const t = setInterval(() => tick((x) => x + 1), 200); return () => clearInterval(t); }, [cancelling]);
  const cancelAge = snap?.cancel?.elapsed_s ?? (asked != null ? (Date.now() - asked) / 1000 : 0);
  const stall = useStall(running ? `${snap?.stage}|${snap?.n}|${snap?.transfer?.rows ?? ''}` : null, running);

  // S7-31a ③: no word from the server 5 s after the click (the request failed, or the job has not said it) — said so, with a resend
  const unanswered = cancelling && !snap?.cancel && (ack === 'failed' || cancelAge >= 5);
  const giveUp = unanswered && cancelAge >= 30; // (S7-32 §1 ③: [버리고 닫기] only when the window has not heard for 30 s)
  const sendCancel = (id: string) => {
    setAsked((a) => a ?? Date.now()); setAck('sending');
    api.cancelLoad(id).then((r) => {
      if (r.not_cancellable) { setRefused(true); setAsked(null); setAck(null); return; }
      setAck('acked');
      for (const ms of [0, 500, 1000, 1500, 2000, 2500]) setTimeout(() => askNow.current(), ms); // (the server took it — ask the job now: the stream may be cut)
    }).catch(() => setAck('failed'));
  };

  if (!job) return null;
  const pct = Math.round(100 * (snap?.progress ?? 0));
  const stage = snap?.stages.find((s) => s.key === snap.stage);

  if (job.minimized) {
    return (
      <div className="load-pill" role="status">
        <div className="progress"><div style={{ width: `${pct}%` }} /></div>
        <span>{finished ? (snap?.status === 'done' ? '로드 완료' : snap?.status === 'cancelled' ? '취소됨' : '실패') : cancelling ? '취소 중…' : `로드 중 ${pct}% · ${stage?.title ?? ''}`}</span>
        <button className="btn sm" onClick={() => set({ loadJob: { ...job, minimized: false } })}>열기</button>
      </div>
    );
  }
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="데이터 로드 진행">
      <div className="modal">
        <div className="row">
          <span className="panel-title">데이터 로드 {finished ? `— ${snap?.status === 'done' ? '완료' : snap?.status === 'cancelled' ? '취소됨' : '실패'}` : '진행 중'}</span>
          <span className="muted small">작업 {job.id}</span>
          <div className="row" style={{ marginLeft: 'auto' }}>
            <button className="btn sm" onClick={() => set({ loadJob: { ...job, minimized: true } })}>최소화</button>
            {finished && <button className="btn sm" onClick={() => set({ loadJob: null })}>닫기</button>}
          </div>
        </div>
        <div className="progress big"><div style={{ width: `${pct}%` }} /></div>
        <div className="row small muted">
          <span>전체 {pct}%</span>
          {snap?.expected_s != null && <span data-testid="expected">예상 {dur(snap.expected_s)}</span>}
          {cut != null ? <span className="warn-txt" data-testid="load-cut" role="status">서버와 연결이 끊겼습니다 — 다시 잇는 중({Math.floor((Date.now() - cut) / 1000)}초) · 로드는 서버에서 계속될 수 있음</span>
            : stall >= STALL_S && <span className="warn-txt" data-testid="stall">{stallWord(snap?.stage)} (경과 {Math.floor(stall)}초)</span>}
          <span>경과 {dur(snap?.elapsed_s)}</span>
          {snap?.split && <span data-testid="time-split">다운로드 {dur(snap.split.download_s)} / 분석 {dur(snap.split.analysis_s)}</span>}
          {!finished && snap?.status === 'queued' && <span className="chip warn" data-testid="queue">대기 {snap.queue_position ?? '?'}번째 — 다른 사용자의 로드가 끝나면 시작합니다</span>}
          {!finished && snap?.status !== 'queued' && <span data-testid="eta">남은 시간 {snap?.eta_stopped ? '계산 중지(DB 대기)' : snap?.eta_s != null ? `약 ${dur(snap.eta_s)}` : '계산 중'}</span>}
          {snap?.uploaded_at && <span>올린 시각 {snap.uploaded_at.replace('T', ' ')}</span>}
          {snap?.merge && (
            <span className="chip" data-testid="merge-count">신규 {snap.merge.new} / 갱신 {snap.merge.updated} / 중복 건너뜀 {snap.merge.skipped}</span>
          )}
          {snap?.transfer && (
            <span className="chip" data-testid="transfer">
              조회 {snap.transfer.rows.toLocaleString()}/{snap.transfer.rows_total.toLocaleString()}행 ·
              {' '}{(snap.transfer.bytes / 1e6).toFixed(1)}/{(snap.transfer.bytes_total / 1e6).toFixed(1)} MB ·
              {' '}{(snap.transfer.rate_bps / 1e6).toFixed(2)} MB/s{snap.transfer.rows_per_s ? ` · ${snap.transfer.rows_per_s.toLocaleString()}행/s` : ''}
              {snap.transfer.eta_s != null ? ` · 남은 시간 약 ${dur(snap.transfer.eta_s)}` : ''}{snap.transfer.method ? ` · ${snap.transfer.method}` : ''}
            </span>
          )}
          {snap?.error && <span style={{ color: 'var(--st-warning)' }}>{snap.error}</span>}
        </div>
        {!finished && snap?.wait && <WaitPanel w={snap.wait} />}
        {!finished && snap?.source === 'db' && snap.status === 'running' && <WaitChoices snap={snap} jobId={job.id} />}
        {finished && waitText(snap?.summary?.waits) && <div className="small" data-testid="wait-summary">{waitText(snap?.summary?.waits)}</div>}
        <div className="load-grid">
          <ol className="steps">
            {(snap?.stages ?? []).map((s, i) => (
              <li key={s.key} className={`step ${s.state}`}>
                <span className="ic">{STATE_ICON[s.state]}</span>
                <span className="t">{i + 1}) {s.title}</span>
                {s.state === 'running' && s.total ? <span className="n">{s.n}/{s.total}</span> : null}
                {s.state === 'running' && snap?.current ? <span className="cur" title={snap.current}>{snap.current}</span> : null}
              </li>
            ))}
          </ol>
          <div className="log" ref={logBox} aria-label="실시간 로그">
            {logs.length > LOG_SHOWN && <div className="muted" data-testid="log-cut">앞의 {(logs.length - LOG_SHOWN).toLocaleString()}줄은 줄임 — 마지막 {LOG_SHOWN}줄</div>}
            {logs.slice(-LOG_SHOWN).map((l, i) => (
              <div key={logs.length - Math.min(logs.length, LOG_SHOWN) + i} className={`log-${l.level}`} data-testid="log-line">
                <span className="lt">{l.t.toFixed(1)}s</span> <span className="ll">[{LEVEL_KO[l.level]}]</span> {l.msg}
                {l.file && <span className="lf"> — {l.file}</span>}
              </div>
            ))}
          </div>
        </div>
        {!finished && (
          <div className="row">
            <button className="btn" data-testid="load-cancel" disabled={cancelling || noCancel}
              title={noCancel ? '저장 중이라 취소할 수 없음' : undefined}
              onClick={() => sendCancel(job.id)}>취소</button>
            {noCancel
              ? <span className="small warn-txt" data-testid="not-cancellable" role="status">저장 중이라 취소할 수 없음 — 데이터 세트를 다 쓰면 끝남 (취소를 눌러도 이미 쓰는 중)</span>
              : cancelling
              ? <span className="small warn-txt" data-testid="cancelling" role="status">
                  {snap?.cancel ? `취소 중…(경과 ${Math.floor(cancelAge)}초) — ${snap.cancel.waiting_for ?? '서버가 멈추는 중'}`
                    : unanswered ? <>서버가 답하지 않습니다(경과 {Math.floor(cancelAge)}초) — 연결을 다시 잇는 중 <button type="button" className="btn sm" data-testid="cancel-resend" onClick={() => sendCancel(job.id)}>다시 보내기</button>
                      {giveUp && <>{' '}<button type="button" className="btn sm" data-testid="cancel-abandon" title="서버에 이 로드를 버리라고 보내고 이 창을 닫음 — 기존 데이터셋은 그대로 · 새 로드를 곧 시작할 수 있음"
                        onClick={() => { api.abandonLoad(job.id).catch(() => {}); set({ loadJob: null }); }}>버리고 닫기</button></>}</>
                    : `취소 요청 보내는 중…(경과 ${Math.floor(cancelAge)}초)`}
                </span>
              : <span className="small muted">취소해도 이전 데이터셋은 그대로 유지됩니다.</span>}
          </div>
        )}
        {finished && snap?.status === 'cancelled' && (
          <div className="small" data-testid="cancelled-note">
            취소됨 — 기존 데이터셋은 그대로입니다{snap.cancel?.cancel_s != null ? ` · 취소에 ${snap.cancel.cancel_s}초` : ''}
            {snap.cancel?.forced ? ' · DB 쪽 조회가 잠시 더 돌 수 있음(결과는 쓰지 않음)' : ''}
          </div>
        )}
        {finished && snap?.summary && snap.status === 'done' && (
          <Done jobId={job.id} s={snap.summary} elapsed={snap.elapsed_s} auto={!awayAtDone.current} onTimeline={() => {
            set({ loadJob: null });
            const ds = snap.summary?.dataset_id;
            nav(`/equipment${ds ? `?dataset=${encodeURIComponent(ds)}` : ''}`);
          }} onRoll={(eq, product) => {
            set({ loadJob: null });
            const ds = snap.summary?.dataset_id;
            const q = new URLSearchParams();
            if (ds) q.set('dataset', ds);
            if (product) q.set('product', product);
            nav(`/roll/${encodeURIComponent(eq)}?${q}`);
          }} />
        )}
      </div>
    </div>
  );
}

const AUTO_S = 3;

/** Done: after AUTO_S seconds the screen moves on — one equipment → ③, several → ② (setting "항상 ③");
 *  [여기 머물기] keeps the summary. The summary stays in ① 최근 로드 after the modal closes. */
function Done({ jobId, s, elapsed, auto, onRoll, onTimeline }: {
  jobId: string; s: LoadSummary; elapsed: number; auto: boolean; onRoll: (eq: string, product?: string) => void; onTimeline: () => void;
}) {
  const notify = useUI((x) => x.notify);
  const [always, setAlways] = useState(() => stored('afterLoad') === 'roll');
  const [left, setLeft] = useState<number | null>(auto ? AUTO_S : null);
  const first = s.equip_products[0];
  const nEq = new Set(s.equip_products.map((t) => t.equip_id)).size;
  const toRoll = !!first && (always || nEq === 1);
  const go = () => {
    setLeft(null);
    const m = s.merge;
    notify(`로드 완료 — ${m ? `신규 ${m.new} / 갱신 ${m.updated} / 중복 ${m.skipped}` : `유효 bar ${s.n_valid_bars}`} · 소요 ${Math.round(elapsed)}초`
      + ` — ① 데이터 로드 "최근 로드"에서 요약을 다시 볼 수 있습니다`);
    if (toRoll) onRoll(first.equip_id, first.product); else onTimeline();
  };
  useEffect(() => {
    if (left == null) return;
    if (left <= 0) { go(); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="row auto-move" data-testid="auto-move">
        <span className="small">{left != null ? `${left}초 뒤 ${toRoll ? '③ 롤 보기' : '② 적층 설비 보기'}로 이동` : '이동 멈춤'}
          {' '}<span className="muted">({nEq === 1 ? '설비 1대 → ③' : `설비 ${nEq}대 → ②`}{always ? ' · 항상 ③ 설정' : ''})</span></span>
        <button type="button" className="btn sm primary" onClick={go}>지금 이동</button>
        {left != null && <button type="button" className="btn sm" onClick={() => setLeft(null)}>여기 머물기</button>}
        <label className="small row" style={{ gap: 4, marginLeft: 'auto' }}>
          <input type="checkbox" checked={always} onChange={(e) => { setAlways(e.target.checked); store('afterLoad', e.target.checked ? 'roll' : null); }} /> 로드 후 항상 ③ 롤 보기
        </label>
      </div>
      <Summary jobId={jobId} s={s} onRoll={onRoll} onTimeline={onTimeline} toRoll={toRoll} />
    </>
  );
}

export function Summary({ jobId, s, onRoll, onTimeline, toRoll, noGo }: { jobId: string; s: LoadSummary; onRoll: (eq: string, product?: string) => void; onTimeline: () => void; toRoll: boolean; noGo?: boolean }) {
  const first = s.equip_products[0];
  return (
    <div className="summary">
      <div className="cards six">
        <div className="card"><div className="k">유효 bar</div><div className="v">{s.n_valid_bars}</div></div>
        <div className="card"><div className="k">NG 세그먼트</div><div className="v" style={{ color: 'var(--ng)' }}>{s.n_ng_segments}</div></div>
        <div className="card"><div className="k">층수 불일치</div><div className="v">{s.n_layer_mismatch}</div></div>
        <div className="card"><div className="k">중복 · 이미 로드됨</div><div className="v">{s.n_duplicates} · {s.n_already_loaded}</div></div>
        <div className="card"><div className="k">충돌</div><div className="v">{s.n_conflicts}</div></div>
        <div className="card"><div className="k">격리</div><div className="v" style={{ color: s.n_quarantined ? 'var(--st-warning)' : undefined }}>{s.n_quarantined}</div></div>
      </div>
      {s.merge && (
        <div className="small" data-testid="merge-summary">
          추가 결과: <b>신규 {s.merge.new}</b> / <b>갱신 {s.merge.updated}</b> / 중복 건너뜀 {s.merge.skipped} bar
          {s.merge.updated ? ' (행이 늘어난 bar 는 새 버전으로 교체)' : ''}
        </div>
      )}
      {s.cache && (
        <div className="small" data-testid="cache-summary" title={s.cache.ignored ?? undefined}>
          서버 캐시: 기간의 {(s.cache.cache_rows + s.cache.db_rows).toLocaleString()}행 = 캐시 {s.cache.cache_rows.toLocaleString()}행 + DB {s.cache.db_rows.toLocaleString()}행
          {s.cache.slices_written ? ` · 새 조각 ${s.cache.slices_written}개 저장` : ''}{s.cache.ignored ? ' · 설정이 바뀌어 이전 캐시를 쓰지 않음' : ''}
        </div>
      )}
      {s.margin_check && (
        <div className="small" data-testid="margin-check" title="표준 공식(Datum 기준 점별 L/W 마진율, 누적 최소 MARGIN, A/B/C 하한 GRADE)으로 다시 계산해 DB 값과 비교">
          마진율 재현: 오차 중앙값 {s.margin_check.median_pp} %p · p95 {s.margin_check.p95_pp} %p
          {s.margin_check.grade_match != null ? ` · GRADE 일치율 ${(s.margin_check.grade_match * 100).toFixed(1)}% (${s.margin_check.n_grade.toLocaleString()}층, E 제외)` : ''}
          {s.margin_check.auto_bars ? ` · 적층 방향 자동 판정 bar ${s.margin_check.auto_bars}` : ''}
        </div>
      )}
      <div className="small muted">{s.uploaded_at ? `올린 시각 ${s.uploaded_at.replace('T', ' ')} · ` : ''}소요 {dur(s.elapsed_s)}{s.split ? ` (다운로드 ${dur(s.split.download_s)} / 분석 ${dur(s.split.analysis_s)})` : ''} · 데이터셋 {s.datasets.map((d) => `${d.name} (bar ${d.n_bars})`).join(', ')}</div>
      <table className="tbl">
        <thead>
          <tr><th>설비</th><th>제품 모델</th><th>bar</th><th>NG</th><th>층수 불일치</th><th>기간</th><th>활성 FP</th><th>정상 층수</th><th>롤</th><th>사용 설계값</th></tr>
        </thead>
        <tbody>
          {s.equip_products.map((r) => (
            <tr key={`${r.dataset}|${r.equip_id}|${r.product}`}>
              <td>{r.equip_id}</td><td>{r.product}</td><td>{r.n_bars}</td><td>{r.n_ng}</td><td>{r.n_layer_mismatch}</td>
              <td>{period(r.period)}</td>
              <td>{r.active_fp.join('+')}{r.active_fp_varies && <span className="warn-txt"> (파일마다 다름)</span>}</td>
              <td>{r.ref_layers.join(', ')}</td>
              <td>{r.n_rolls}{r.rolls_estimated ? ' (추정)' : ''}</td>
              <td>{r.nominal.join(', ')}{r.nominal_default && <span className="warn-txt"> — 기본 설계값 사용 중</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Fold title={`다른 데이터셋에도 있음 (${s.also_in_other.length}) — 그대로 로드함`} rows={s.also_in_other} />
      <Fold title={`중복 · 이미 로드됨 (${s.duplicates.length})`} rows={s.duplicates} />
      {s.conflicts.length > 0 && <Conflicts jobId={jobId} conflicts={s.conflicts} />}
      <Fold title={`격리 (${s.quarantined.length})`} rows={s.quarantined} />
      <Fold title={`무시한 파일 (${s.ignored.length})`} rows={s.ignored} />
      <div className="row">
        <button type="button" className="btn sm" data-href={api.reportUrl(jobId, 'json')} onClick={() => { void downloadUrl(api.reportUrl(jobId, 'json'), 'report.json'); }}>리포트 JSON</button>
        <button type="button" className="btn sm" data-href={api.reportUrl(jobId, 'csv')} onClick={() => { void downloadUrl(api.reportUrl(jobId, 'csv'), 'report.csv'); }}>리포트 CSV</button>
        {/* (noGo: the 2판 modal — these go to the old frame's ③ · ②; its own [데이터 세트 열기] stands instead, 대조표 F58 · F59) */}
        {!noGo && first && <button className={`btn${toRoll ? ' primary' : ''}`} style={{ marginLeft: 'auto' }} onClick={() => onRoll(first.equip_id, first.product)}>③ 롤 보기로</button>}
        {!noGo && <button className={`btn${toRoll ? '' : ' primary'}`} onClick={onTimeline}>② 적층 설비 보기로 이동 →</button>}
      </div>
    </div>
  );
}

function Fold({ title, rows }: { title: string; rows: FileRow[] }) {
  if (!rows.length) return null;
  return (
    <details className="fold">
      <summary>{title}</summary>
      <table className="tbl small">
        <tbody>
          {rows.map((r, i) => <tr key={i}><td className="src">{r.source}</td><td>{r.reason}</td></tr>)}
        </tbody>
      </table>
    </details>
  );
}

function Conflicts({ jobId, conflicts }: { jobId: string; conflicts: Conflict[] }) {
  const [choice, setChoice] = useState<Record<string, string>>(() => Object.fromEntries(conflicts.map((c) => [c.identity, c.chosen])));
  const [msg, setMsg] = useState<string | null>(null);
  const bump = useUI((s) => s.bumpDataset);
  const dirty = useMemo(() => conflicts.some((c) => choice[c.identity] !== c.chosen), [choice, conflicts]);
  return (
    <details className="fold" open>
      <summary>충돌 ({conflicts.length}) — 같은 설비·제품 모델·시각·bar 번호, 다른 내용. 기본: 행 수 많은 쪽</summary>
      {conflicts.map((c) => (
        <div key={c.identity} className="conflict">
          <div className="small"><b>{c.identity}</b></div>
          {c.options.map((o) => (
            <label key={o.content_hash} className="small row" style={{ gap: 6 }}>
              <input type="radio" name={c.identity} checked={choice[c.identity] === o.content_hash}
                onChange={() => setChoice({ ...choice, [c.identity]: o.content_hash })} />
              {o.n_rows}행 · {o.in_dataset ? '기존 데이터셋' : o.source}{o.content_hash === c.default ? ' (기본)' : ''}
            </label>
          ))}
        </div>
      ))}
      <div className="row">
        <button className="btn sm primary" disabled={!dirty} onClick={async () => {
          setMsg('적용 중…');
          const r = await api.resolve(jobId, choice);
          setMsg(`${r.changed}건 변경 — 재계산 완료`);
          bump();
        }}>선택 적용</button>
        {msg && <span className="small muted">{msg}</span>}
      </div>
    </details>
  );
}
