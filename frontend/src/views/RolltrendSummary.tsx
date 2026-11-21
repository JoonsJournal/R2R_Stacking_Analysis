// RC6 [롤 경향 조정 요약] (docs/RC6_DESIGN_ROLL_TREND.md 12.1) — on ① 운영: the roll trend analyzer's thresholds are tuned from
// these numbers copied by hand (the company's statistics never leave it). Shares and medians only: no equipment, model or
// roll name, no measured value. Over the rolls made so far; [n개 더 계산] makes more — RC8 묶음 C: one server job (the rolls
// left listed once; leaving the screen does not stop it, coming back shows it — 회사 A2), "롤 7 / 20", the time left, a
// cancel that stops the server between rolls, and what failed (RC7 1-1 · 1-4).
import { useEffect, useRef, useState } from 'react';
import { api, forgetCached, type JobSnap } from '../api';
import { useAsync } from '../hooks';
import { LEVEL_KO } from '../lib/effect';
import { JobProgress } from '../components/LoadState';
import { useOffer } from '../shell/commandBus';

const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 1000) / 10} %`);
const shares = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${k} ${pct(v)}`).join(' · ') || '—';
const KIND: Record<string, string> = { global: '전체', edge: '변', corner: '모서리', pair: '둘의 합', mixed: '섞임', none: '경향 없음' };
const OUT: Record<string, string> = { start: '시작값', slope: '기울기', shape: '모양', jitter: '흔들림' };
interface Run { n: number; i: number; made: number; failed: number; t0: number; cancelling: boolean; eta?: number | null; id?: string | null; kind: string }
const runOf = (s: JobSnap, cancelling = false): Run => ({ n: s.stage === 'rolls' || s.stage === 'rows' ? s.total ?? 0 : 0, i: s.stage === 'rolls' || s.stage === 'rows' ? s.n ?? 0 : 0,
  made: s.result?.made ?? 0, failed: s.result?.failed ?? 0, t0: Date.now() - (s.elapsed_s ?? 0) * 1000, cancelling, eta: s.eta_s, id: s.job_id, kind: s.kind });

/** 1-1: after 1 s the step, after 3 s a bar with the time left (from the rolls done so far). */
function RunLine({ r, onCancel }: { r: Run; onCancel: () => void }) {
  const s = (Date.now() - r.t0) / 1000;
  const left = r.eta != null ? Math.round(r.eta) : r.i ? Math.round((s / r.i) * (r.n - r.i)) : null;
  return (
    <span className="row small" style={{ gap: 6 }} role="status" data-testid="rolltrend-progress">
      {s >= 1 && <span>{r.kind === 'rows' ? '요약 줄' : '롤'} {Math.min(r.i + 1, r.n)} / {r.n} {r.kind === 'rows' ? '만드는 중' : '계산 중'}{r.failed ? ` · 못 한 롤 ${r.failed}` : ''}</span>}
      {s >= 3 && <><div className="progress" style={{ width: 120, display: 'inline-block' }}><div style={{ width: `${(100 * r.i) / r.n}%` }} /></div>
        <span className="muted">{Math.floor(s)}초{left != null ? ` · 남은 약 ${left}초` : ''}</span></>}
      <button type="button" className="btn sm" data-testid="rolltrend-cancel" disabled={r.cancelling} onClick={onCancel}>{r.cancelling ? '취소 중…' : '취소'}</button>
    </span>
  );
}

/** U-34: the level bounds — the first is always min_effect_pct, then the last two of effect_levels_pct. */
const bnd = (st: Record<string, unknown>): number[] => {
  const lv = Array.isArray(st.effect_levels_pct) ? (st.effect_levels_pct as number[]) : [2, 5, 10];
  return [Number(st.min_effect_pct ?? lv[0]), ...lv.slice(-2)];
};

/** RC8 U-35: [1 · 2 · 3 % 견주기] — one server job makes the summary rows at each min_effect_pct (the settings stay) and a
 *  short table to copy by hand: the four levels, the outlier bars, the reset ratio (and why not), the judgements near a
 *  threshold. Shares only. */
type CmpRow = { effect_levels: Record<string, number> | null; outlier_bar_share: Record<string, number>; outlier_any?: number; reset: Record<string, number>;
  reset_why?: Record<string, number>; near_threshold: number | null; analysed: number; bars: number };
function CompareBox() {
  const [job, setJob] = useState<JobSnap | null>(null);
  const [res, setRes] = useState<{ table: Record<string, CmpRow>; now: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []); // (set again on a remount — StrictMode)
  const follow = async (s0: JobSnap) => {
    let s = s0;
    setJob(s); setMsg(null);
    try {
      while (s.status === 'running' && s.job_id && alive.current) {
        await new Promise((r) => setTimeout(r, 500));
        s = await api.jobStatus(s.job_id);
        if (alive.current) setJob(s);
      }
    } catch (e) { setMsg(`진행을 읽을 수 없음: ${e instanceof Error ? e.message : String(e)}`); }
    if (!alive.current) return;
    setJob(null);
    const r = s.result as { table?: Record<string, CmpRow>; now?: number } | undefined;
    if (r?.table && Object.keys(r.table).length) setRes({ table: r.table, now: r.now ?? 2 });
    if (s.status === 'cancelled') setMsg('견주기를 취소함 — 만든 값까지만');
    else if (s.status === 'failed') setMsg(`견주기를 못 함: ${s.error ?? ''}`);
  };
  useEffect(() => { void api.jobsRunning('compare').then((a) => { if (a[0]) void follow(a[0]); }).catch(() => {}); }, []);
  const start = async () => { try { await follow(await api.jobRowsCompare('1,2,3')); } catch (e) { setMsg(`시작 못 함: ${e instanceof Error ? e.message : String(e)}`); } };
  const keys = res ? Object.keys(res.table) : [];
  const why = (w?: Record<string, number>) => (w && Object.keys(w).length ? ` (주 모드 없음 ${w.no_main ?? 0} · 쌍 부족 ${w.few_pairs ?? 0} · 그 밖 ${w.other ?? 0})` : '');
  const lines: [string, (r: CmpRow) => string][] = [
    ['없음 · 작음 · 큼 · 등급 한 칸', (r) => (r.effect_levels ? (['none', 'small', 'big', 'grade'] as const).map((k) => pct(r.effect_levels![k])).join(' · ') : '—')],
    ['이상 bar 하나라도', (r) => pct(r.outlier_any)],
    ['이상 bar 시작값 · 기울기 · 모양 · 흔들림', (r) => (['start', 'slope', 'shape', 'jitter'] as const).map((k) => pct(r.outlier_bar_share[k] ?? 0)).join(' · ')],
    ['되돌아감 계산 못 함 (까닭)', (r) => `${pct(r.reset['계산 못 함'] ?? 0)}${why(r.reset_why)}`],
    ['기준값 가까이에서 갈린 판정', (r) => pct(r.near_threshold)],
    ['분석한 롤 · bar', (r) => `${r.analysed} · ${r.bars}`],
  ];
  return (
    <div className="small" data-testid="rolltrend-compare" style={{ marginTop: 6 }}>
      {!job && <button type="button" className="btn sm" data-testid="rolltrend-compare-start" onClick={() => { void start(); }}
        title="min_effect_pct 를 1 · 2 · 3 % 로 둔 요약 줄을 서버 작업 하나로 만들고 표 한 장으로 — 설정은 바꾸지 않음">1 · 2 · 3 % 견주기</button>}
      {job && <span className="row" style={{ gap: 6 }} role="status"><JobProgress job={job} compact />
        <button type="button" className="btn sm" data-testid="rolltrend-compare-cancel" onClick={() => { if (job.job_id) void api.jobCancel(job.job_id).catch(() => {}); }}>취소</button></span>}
      {msg && <div className="muted" role="status">{msg}</div>}
      {res && <table className="tbl small" data-testid="rolltrend-compare-table" style={{ marginTop: 4 }}>
        <thead><tr><th>min_effect_pct</th>{keys.map((k) => <th key={k}>{k} %{Number(k) === res.now ? ' (지금)' : ''}</th>)}</tr></thead>
        <tbody>{lines.map(([l, f]) => <tr key={l}><td>{l}</td>{keys.map((k) => <td key={k}>{f(res.table[k])}</td>)}</tr>)}</tbody>
      </table>}
    </div>
  );
}

export function RolltrendSummary() {
  const [nonce, setNonce] = useState(0);
  const [run, setRun] = useState<Run | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const box = useRef<HTMLDetailsElement>(null); // v0.7.0 G2: 도구 › 조정 요약 opens this
  useOffer('tool.tune', () => { if (box.current) { box.current.open = true; box.current.scrollIntoView({ block: 'start', behavior: 'smooth' }); } });
  const [, tick] = useState(0);
  useEffect(() => { if (!run) return undefined; const id = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(id); }, [run]);
  useEffect(() => () => ctl.current?.abort(), []); // (leaving the screen stops watching — the server job goes on)
  const [d, err] = useAsync(() => api.rolltrendSummary(), [nonce]);
  const ended = (s: JobSnap) => {
    const made = s.result?.made ?? 0, failed = s.result?.failed ?? 0;
    if (s.kind === 'rows') {  // (RC8 R6-1: the summary's rows — said only when stopped)
      setMsg(s.status === 'done' ? null : { text: s.status === 'cancelled' ? `요약 줄 만들기를 취소함 — ${made}줄 만듦` : `요약 줄을 만들지 못함: ${s.error ?? ''}`, bad: s.status === 'failed' });
      setRun(null); forgetCached('/ops/rolltrend-summary'); setNonce((x) => x + 1); return;
    }
    setMsg(s.status === 'cancelled' ? { text: `취소함 — ${made}개 계산함 (서버에서 멈춤)`, bad: false }
      : s.status === 'failed' ? { text: `멈춤: ${s.error ?? ''} — ${made}개 계산함. 다시 누르면 남은 롤부터 이어서 합니다`, bad: true }
        : { text: `${made}개 계산함${failed ? ` · 계산 못 한 롤 ${failed}개(다시 시도하지 않음)` : ''}`, bad: false });
    setRun(null);
    forgetCached('/ops/rolltrend-summary'); // (the kept answer would show the old numbers)
    setNonce((x) => x + 1);
  };
  const follow = async (s0: JobSnap) => {  // (the job runs on the server; this screen only watches it — leaving it stops nothing)
    const c = new AbortController();
    ctl.current = c;
    let s = s0;
    setRun(runOf(s)); setMsg(null);
    try {
      while (s.status === 'running' && s.job_id && !c.signal.aborted) {
        await new Promise((r) => setTimeout(r, 500));
        s = await api.jobStatus(s.job_id);
        setRun((prev) => runOf(s, prev?.cancelling));
      }
      if (!c.signal.aborted) ended(s);
    } catch (e) {
      setRun(null);
      setMsg({ text: `진행을 읽을 수 없음: ${e instanceof Error ? e.message : String(e)}`, bad: true });
    }
  };
  useEffect(() => {  // 회사 A2: a [더 계산] still running (started here before, or in another window) is shown again
    void Promise.all([api.jobsRunning('more'), api.jobsRunning('rows')]).then(([a, b]) => { const j = a[0] ?? b[0]; if (j) void follow(j); }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // RC8 R6-1: rows missing (rc8 just put in · a threshold changed) are made by a server job at once, with its progress —
  // the summary itself only reads (874 rows took minutes inside one request)
  const rowsAsked = useRef(false);
  useEffect(() => {
    if (!d?.rolls.rows_missing || run || rowsAsked.current) return;
    rowsAsked.current = true;
    void api.jobRows().then((s) => follow(s)).catch(() => {});
  }, [d, run]); // eslint-disable-line react-hooks/exhaustive-deps
  const more = async (n: number) => {
    try { await follow(await api.jobMore(n)); } catch (e) { setMsg({ text: `시작 못 함: ${e instanceof Error ? e.message : String(e)}`, bad: true }); }
  };
  const cancel = () => { if (!run?.id) return; setRun({ ...run, cancelling: true }); void api.jobCancel(run.id).catch(() => {}); };
  const left = d ? d.rolls.all - d.rolls.made - d.rolls.failed : 0;
  const rows: [string, string, string][] = d ? [
    ['1', '분석한 롤 · bar · "자료 부족" 롤', `${d.rolls.analysed} · ${d.rolls.bars} · ${d.rolls.too_few} (계산한 롤 ${d.rolls.made} / ${d.rolls.all}${d.rolls.rows_missing ? ` · 요약 줄이 아직 없는 롤 ${d.rolls.rows_missing} — 만드는 중` : ''}${d.rolls.failed ? ` · 계산 못 한 롤 ${d.rolls.failed}: ${Object.entries(d.rolls.failed_kinds).map(([k, v]) => `${k} ${v}`).join(' · ')}` : ''})`],
    ['2', '자라는 양 (우세 모드) 중앙값 · 90 % · 99 %', `${d.growth_um.p50 ?? '—'} · ${d.growth_um.p90 ?? '—'} · ${d.growth_um.p99 ?? '—'} µm`],
    ['3', '층별 흔들림의 중앙값', d.jitter_um == null ? '—' : `${d.jitter_um} µm`],
    ['4', `자라는 양이 쓰는 설계 마진: 없음 · 작음 · 큼 · 등급 한 칸 (bar · 경계 ${bnd(d.settings).join(' · ')} %p)`, d.effect_levels ? (['none', 'small', 'big', 'grade'] as const).map((k) => `${LEVEL_KO[k]} ${pct(d.effect_levels![k])}`).join(' · ') : `"경향 있음" ${pct(d.trend_bar_share)}`],
    ['4a', '쓴 설계 마진의 중앙값 · 설계 마진이 없어 µm 기준을 쓴 bar', `${d.margin_used_um_p50 ?? '—'} µm · ${pct(d.no_margin_bar_share)}`],
    ['5', '되돌아감', `${shares(d.reset)}${d.reset_why && Object.keys(d.reset_why).length ? ` — 계산 못 함 ${Object.values(d.reset_why).reduce((a, b) => a + b, 0)}: 주 모드 없음 ${d.reset_why.no_main ?? 0} · 쌍 부족 ${d.reset_why.few_pairs ?? 0} · 그 밖 ${d.reset_why.other ?? 0}` : ''}`], // (RC8 R9-1: why not computed — the company's 65.7 % had no known cause)
    ['6', '서술 낱말', shares(Object.fromEntries(Object.entries(d.wording).map(([k, v]) => [KIND[k] ?? k, v])))],
    ['7', '많이 나온 유형', d.cases_top.map(([k, v]) => `${k} ${pct(v)}`).join(' · ') || '—'],
    ['8', '이상 bar 의 비율', shares(Object.fromEntries(Object.entries(d.outlier_bar_share).map(([k, v]) => [OUT[k] ?? k, v])))],
    ['9', '기준값 가까이에서 갈린 판정', pct(d.near_threshold)],
    ['10', '주기가 잡힌 롤 · 주기의 중앙값', `${pct(d.periodic.share)} · ${d.periodic.median_layers ?? '—'} 층`],
    ['11', '카메라 의심이 나온 설비 수', String(d.camera_suspect_equipments)],
    ['12', '설비 분석', '원인 분석에서'],
  ] : [];
  return (
    <details ref={box} className="panel" data-testid="rolltrend-summary">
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
          {left > 0 && !run && <>
            <button type="button" className="btn sm" data-testid="rolltrend-more" onClick={() => { void more(20); }}>{`20개 더 계산 (남은 롤 ${left})`}</button>
            {left > 20 && <button type="button" className="btn sm" data-testid="rolltrend-more100" onClick={() => { void more(100); }}>100개 더 계산</button>}</>}
          {run && <RunLine r={run} onCancel={cancel} />}
        </div>
        {msg && <div className={`small ${msg.bad ? 'warn-txt' : 'muted'}`} role={msg.bad ? 'alert' : 'status'} data-testid="rolltrend-more-msg">{msg.text}</div>}
        {!run && <CompareBox />}
      </>}
    </details>
  );
}
