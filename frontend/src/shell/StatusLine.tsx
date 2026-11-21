// v0.7.0 G5 (docs/v070/V070_06 6장): the new frame's status line (28 px). Left: the jobs running now — the server jobs of
// this dataset (GET /jobs: 진단 · 원인 · 롤 경향 · [더 계산] · 요약 줄 · 견주기 · xlsx) and a DB load — name · stage ·
// n / total · bar · time left · [취소]; several: "일 n개 ▴" lists them upward; none: "준비됨". A job that ended shows
// "끝남" for 3 s; a failed one stays until pressed. Right: the value kind looked at and when the data was received.
// No DB round trip here (검토 R1-3 — the DB window has it).
import { useEffect, useRef, useState } from 'react';
import { api, BASE, type JobSnap, useDatasetId, useWatchedJobs } from '../api';
import { Icon } from '../icons/Icon';
import { useSelection } from '../lib/link';
import { useUI } from '../store';
import { dbWindow } from './dbWindowState';

const KIND: Record<string, string> = { prepare: '계산', rows: '요약 줄', compare: '1 · 2 · 3 % 견주기', more: '더 계산', xlsx: 'Excel 만들기' };
const VALUE: Record<string, string> = { raw: '측정값', actual: '보정값', rel: 'Datum 상대값', abs: '보정값' };
const POLL_MS = 1500;

type Line = { id: string; name: string; stage: string; n: number | null; total: number | null; frac: number | null; eta: number | null;
  elapsed: number | null; state: 'running' | 'done' | 'failed' | 'cancelled'; error?: string | null; cancel?: () => void };

function fromSnap(s: JobSnap, base: string): Line {
  const st = s.stages?.find((x) => x.state === 'running') ?? s.stages?.find((x) => x.key === s.stage);
  return {
    id: s.job_id ?? `${s.kind}`, name: KIND[s.kind] ?? s.kind, stage: st?.label ?? s.note ?? '',
    n: st?.n ?? s.n ?? null, total: st?.total ?? s.total ?? null, frac: s.fraction ?? null, eta: s.eta_s ?? null, elapsed: s.elapsed_s ?? null,
    state: s.status, error: s.error,
    cancel: s.job_id ? () => { void fetch(`${BASE}/jobs/${s.job_id}/cancel?dataset=${encodeURIComponent(base)}`, { method: 'POST' }).catch(() => {}); } : undefined,
  };
}

const left = (s: number | null) => (s == null ? '' : s >= 90 ? ` · 남은 약 ${Math.round(s / 60)}분` : ` · 남은 약 ${Math.max(1, Math.round(s))}초`);
const fmtWhen = (t: string | null | undefined) => (t ? t.replace('T', ' ').slice(5, 16) : '—');

export function StatusLine() {
  const ds = useDatasetId();
  const [lines, setLines] = useState<Line[]>([]);
  const ended = useRef(new Map<string, Line & { at: number }>());
  const seen = useRef(new Map<string, JobSnap>());
  const [open, setOpen] = useState(false);
  const [, tick] = useState(0);
  const load = useUI((s) => s.jobSnap);
  const watched = useWatchedJobs();
  const sel = useSelection();
  const version = useUI((s) => s.dsVersion);
  const [info, setInfo] = useState<{ when: string | null; name: string } | null>(null);
  useEffect(() => { api.datasets().then((l) => { const d = l.find((x) => x.id === ds); setInfo(d ? { when: d.updated ?? d.created, name: d.name } : null); }).catch(() => setInfo(null)); }, [ds, version]);

  useEffect(() => { // the server's running jobs of this dataset; one that left the list is asked once how it ended
    if (!ds) return undefined;
    let alive = true;
    const once = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch(`${BASE}/jobs?dataset=${encodeURIComponent(ds)}`);
        if (!r.ok) return;
        const run = (await r.json()) as JobSnap[];
        const ids = new Set(run.map((j) => j.job_id));
        for (const [id] of seen.current) if (!ids.has(id)) {
          seen.current.delete(id);
          try {
            const f = await fetch(`${BASE}/jobs/${id}?dataset=${encodeURIComponent(ds)}`);
            if (f.ok) { const s = (await f.json()) as JobSnap; if (s.status !== 'running') ended.current.set(id, { ...fromSnap(s, ds), at: Date.now() }); }
          } catch { /* gone: nothing to say */ }
        }
        for (const j of run) if (j.job_id) seen.current.set(j.job_id, j);
        if (alive) setLines(run.map((j) => fromSnap(j, ds)));
      } catch { /* the server away: the screens say so */ }
    };
    void once();
    const t = setInterval(() => { void once(); tick((x) => x + 1); }, POLL_MS);
    return () => { alive = false; clearInterval(t); };
  }, [ds]);

  const now = Date.now();
  for (const [id, l] of ended.current) if (l.state !== 'failed' && now - l.at > 3000) ended.current.delete(id);
  const loadRunning = !!load && ['running', 'queued', 'cancelling'].includes(load.status);
  const loadLine: Line | null = loadRunning ? { id: 'db-load', name: 'DB 받기', stage: load!.stages.find((x) => x.key === load!.stage)?.title ?? '', n: null, total: null, frac: null,
    eta: load!.transfer?.eta_s ?? load!.eta_s ?? null, elapsed: null, state: 'running' } : null;
  const fromServer = new Set(lines.map((l) => l.id));
  for (const j of watched) if (j.job_id && j.status === 'running' && !seen.current.has(j.job_id)) seen.current.set(j.job_id, j); // (asked how it ended)
  const mine = ds ? watched.filter((j) => j.status === 'running' && j.job_id && !fromServer.has(j.job_id)).map((j) => fromSnap(j, ds)) : [];
  const all: Line[] = [...(loadLine ? [loadLine] : []), ...lines, ...mine, ...[...ended.current.values()].filter((l) => !fromServer.has(l.id))];
  const running = all.filter((l) => l.state === 'running');
  const head = running[0] ?? all[0] ?? null;
  const v = sel.value ? VALUE[sel.value] ?? sel.value : '보정값';

  const row = (l: Line, full = false) => (
    <span key={l.id} className={`sl-job s-${l.state}${l.id === 'db-load' ? ' lnk-job' : ''}`} data-testid="sl-job" data-state={l.state} data-kind={l.name}
      onClick={l.id === 'db-load' ? () => { const j = useUI.getState().loadJob; if (j) useUI.getState().set({ loadJob: { ...j, minimized: false } }); else dbWindow.open(); } : undefined}
      title={l.id === 'db-load' ? '누르면 받기 진행 창 (최소화한 것을 다시)' : undefined}>
      {l.state === 'running' ? <Icon name="refresh" size={14} className="spin" /> : l.state === 'failed' ? <Icon name="info" size={14} /> : <Icon name="check" size={14} />}
      <span className="nm">{l.name}{l.stage ? ` — ${l.stage}` : ''}</span>
      {l.state === 'running' && l.total ? <b>{l.n ?? 0} / {l.total}</b> : null}
      {l.state === 'running' && (l.frac != null || l.total) ? <span className="bar"><i style={{ width: `${Math.round(100 * (l.frac ?? ((l.n ?? 0) / (l.total || 1))))}%` }} /></span> : null}
      {l.state === 'running' && <span className="i3">{l.eta != null ? left(l.eta).slice(3) : l.elapsed != null ? `${Math.round(l.elapsed)}초` : ''}</span>}
      {l.state === 'done' && <span className="i3">끝남</span>}
      {l.state === 'cancelled' && <span className="i3">취소됨</span>}
      {l.state === 'failed' && <span className="err" title={l.error ?? undefined}>실패{l.error ? ` — ${l.error.slice(0, 60)}` : ''}</span>}
      {l.state === 'running' && l.cancel && <button type="button" className="lnk" data-testid="sl-cancel" onClick={l.cancel}>취소</button>}
      {l.state === 'failed' && <button type="button" className="lnk" data-testid="sl-dismiss" onClick={() => { ended.current.delete(l.id); tick((x) => x + 1); }}>닫기</button>}
      {full ? null : null}
    </span>
  );

  return (
    <div className="ns-statusline" data-testid="statusline" role="status">
      <div className="sl-left">
        {!head ? <span className="i3" data-testid="sl-ready">준비됨</span> : row(head)}
        {all.length > 1 && <button type="button" className="sl-more" data-testid="sl-more" aria-expanded={open} onClick={() => setOpen((o) => !o)}>일 {all.length}개 {open ? '▾' : '▴'}</button>}
        {open && all.length > 1 && <div className="sl-list" data-testid="sl-list">{all.map((l) => row(l, true))}</div>}
      </div>
      <span className="grow" />
      <span className="sl-item" data-testid="sl-value" title="지금 보는 값의 종류 (③ ↔ ④ 가 함께 씀)">값 종류 <b>{v}</b></span>
      <span className="sl-item" data-testid="sl-when" title={info ? `${info.name} — 받은(만든) 때` : undefined}>받은 때 <b>{fmtWhen(info?.when)}</b></span>
    </div>
  );
}
