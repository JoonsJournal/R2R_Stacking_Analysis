// Always-visible status line (2-7): DB connection and round trip (ping every 15 s on a pooled connection),
// the last SQL statement's time, and the running load / preview: stage, rows/s, MB/s, time left. When the
// progress has not moved for 10 s: what that stage is doing ("DB 응답 대기 중" only while the DB is asked — FEEDBACK_1127
// F10 (나) · review S5-25 §3), a cancel refused while saving says so. With auto_collect on: "자동 수집 n분 전 완료".
import { useEffect, useState } from 'react';
import { api } from '../api';
import { knownSite } from '../lib/sites';
import { STALL_S, stallWord, useStall } from '../lib/stall';
import { useUI } from '../store';

const PING_MS = 15_000;
type Ping = Awaited<ReturnType<typeof api.ping>>;

export function StatusBar() {
  const job = useUI((s) => s.jobSnap);
  const pj = useUI((s) => s.previewSnap);
  const chosen = useUI((s) => s.dbSite); // the site picked in ① — the line follows it
  const [initial, setInitial] = useState<string | null>(null);
  const site = chosen ?? initial;
  const [ping, setPing] = useState<Ping | null>(null);
  const [pingErr, setPingErr] = useState<string | null>(null);
  useEffect(() => {
    api.sites().then((r) => setInitial(knownSite(r))).catch(() => setInitial(null)); // a site no longer in sites.yaml is dropped
  }, []);
  useEffect(() => {
    if (!site) return;
    let alive = true;
    setPing(null); setPingErr(null); // never the previous site's answer under this site's name
    const once = () => api.ping(site).then((p) => { if (alive) { setPing(p); setPingErr(null); } })
      .catch((e) => { if (alive) setPingErr(e instanceof Error ? e.message.slice(0, 80) : String(e)); });
    once();
    const t = setInterval(once, PING_MS);
    return () => { alive = false; clearInterval(t); };
  }, [site]);
  const loadRunning = !!job && (job.status === 'running' || job.status === 'queued' || job.status === 'cancelling');
  const pRunning = !loadRunning && (pj?.status === 'running' || pj?.status === 'cancelling');
  const cancelling = loadRunning ? job!.status === 'cancelling' : pj?.status === 'cancelling';
  const noCancel = loadRunning && job!.not_cancellable === 'saving'; // (F10 (가): refused — the data set is being written)
  const progressKey = loadRunning ? `${job!.stage}|${job!.n}|${job!.transfer?.rows ?? ''}` : pRunning ? `${pj!.stage}|${pj!.progress}` : null;
  const stall = useStall(progressKey, loadRunning || !!pRunning);
  const loadCut = useUI((s) => s.loadCut);
  if (!site) return null;
  const stage = loadRunning ? job!.stages.find((x) => x.key === job!.stage)?.title : pRunning ? pj!.stages.find((x) => x.key === pj!.stage)?.title : null;
  const tr = loadRunning ? job!.transfer : null;
  return (
    <div className="statusbar small" data-testid="statusbar" role="status"
      title={ping?.ok ? `DB ${site} 연결됨 · 왕복 ${ping.rtt_ms} ms${ping.last_sql ? ` · 마지막 SQL ${ping.last_sql.ms} ms` : ''}` : `DB ${site}`}>
      <span data-testid="sb-db" className={ping?.ok ? '' : 'warn-txt'}>
        <span style={{ color: ping?.ok ? 'var(--st-ok)' : 'var(--st-warning)' }}>●</span>{' '}
        {ping == null ? (pingErr ? `DB 상태 확인 실패 — ${pingErr}` : 'DB 확인 중…')
          : ping.ok ? `DB ${site} 연결됨 · 왕복 ${ping.rtt_ms} ms` : `DB ${site} 연결 안 됨${ping.reachable === false ? ' (서버에 닿지 않음)' : ''}`}
      </span>
      {ping?.last_sql && <span data-testid="sb-sql">마지막 SQL {ping.last_sql.ms} ms ({ping.last_sql.at.slice(11)})</span>}
      {ping?.collect?.enabled && (
        <span data-testid="sb-collect" className={ping.collect.error ? 'warn-txt' : undefined}
          title={`${ping.collect.every_minutes}분마다 지금 −20분까지를 서버 캐시에 받음${ping.collect.last_result ? ` · 마지막 회차: ${ping.collect.last_result}` : ''}`}>
          {ping.collect.error ? `자동 수집 실패 — ${ping.collect.error.category} · 다음 회차에 재시도`
            : ping.collect.ago_min != null ? `자동 수집 ${ping.collect.ago_min}분 전 완료`
              : '자동 수집 켜짐 · 첫 회차 대기'}
        </span>
      )}
      {ping?.accumulate && (
        <span data-testid="sb-accumulate" className={ping.accumulate.error ? 'warn-txt' : undefined} title={`매일 ${ping.accumulate.at} 자동 누적${ping.accumulate.last_result ? ` · 마지막 회차: ${ping.accumulate.last_result}` : ''}`}>
          {ping.accumulate.error ? '자동 누적 실패 — ① 데이터에서 확인' : ping.accumulate.last_ok ? `자동 누적 ${ping.accumulate.last_ok.slice(5, 16).replace('T', ' ')} 완료` : `자동 누적 켜짐 · 매일 ${ping.accumulate.at}`}
        </span>
      )}
      {(loadRunning || pRunning) && (
        <span data-testid="sb-job">
          {loadRunning ? '로드' : '미리보기'} · {noCancel ? '저장 중 — 취소할 수 없음' : cancelling ? `취소 중…(경과 ${Math.floor((loadRunning ? job!.cancel : pj!.cancel)?.elapsed_s ?? 0)}초)` : stage}
          {tr ? ` · ${(tr.rows_per_s ?? 0).toLocaleString()}행/s · ${(tr.rate_bps / 1e6).toFixed(2)} MB/s` : ''}
          {tr?.eta_s != null ? ` · 남은 ${Math.round(tr.eta_s)}초` : loadRunning && job!.eta_s != null ? ` · 남은 ${Math.round(job!.eta_s)}초` : ''}
          {pRunning ? ` · ${pj!.elapsed_s.toFixed(1)}s` : ''}
        </span>
      )}
      {loadRunning && loadCut != null ? <span className="warn-txt" data-testid="sb-cut">서버와 연결이 끊김 — 다시 잇는 중</span> /* (S7-31a ④: not counted as a DB wait on the screen's clock) */
        : stall >= STALL_S && <span className="warn-txt" data-testid="sb-stall">{stallWord(loadRunning ? job!.stage : pRunning ? 'preview' : null)} (경과 {Math.floor(stall)}초)</span>}
    </div>
  );
}
