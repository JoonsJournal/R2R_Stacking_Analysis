// RC6 [롤 경향 조정 요약] (docs/RC6_DESIGN_ROLL_TREND.md 12.1) — on ① 운영: the roll trend analyzer's thresholds are tuned from
// these numbers copied by hand (the company's statistics never leave it). Shares and medians only: no equipment, model or
// roll name, no measured value. Over the rolls made so far; [n개 더 계산] makes more — one roll per call, so the screen
// shows "롤 7 / 20", can cancel at once, and says what failed (RC7 1-1 · 1-4).
import { useEffect, useRef, useState } from 'react';
import { api, forgetCached } from '../api';
import { useAsync } from '../hooks';

const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 1000) / 10} %`);
const shares = (m: Record<string, number>) => Object.entries(m).map(([k, v]) => `${k} ${pct(v)}`).join(' · ') || '—';
const KIND: Record<string, string> = { global: '전체', edge: '변', corner: '모서리', pair: '둘의 합', mixed: '섞임', none: '경향 없음' };
const OUT: Record<string, string> = { start: '시작값', slope: '기울기', shape: '모양', jitter: '흔들림' };
interface Run { n: number; i: number; made: number; failed: number; t0: number; cancelling: boolean }

/** 1-1: after 1 s the step, after 3 s a bar with the time left (from the rolls done so far). */
function RunLine({ r, onCancel }: { r: Run; onCancel: () => void }) {
  const s = (Date.now() - r.t0) / 1000;
  const left = r.i ? Math.round((s / r.i) * (r.n - r.i)) : null;
  return (
    <span className="row small" style={{ gap: 6 }} role="status" data-testid="rolltrend-progress">
      {s >= 1 && <span>롤 {Math.min(r.i + 1, r.n)} / {r.n} 계산 중{r.failed ? ` · 못 한 롤 ${r.failed}` : ''}</span>}
      {s >= 3 && <><div className="progress" style={{ width: 120, display: 'inline-block' }}><div style={{ width: `${(100 * r.i) / r.n}%` }} /></div>
        <span className="muted">{Math.floor(s)}초{left != null ? ` · 남은 약 ${left}초` : ''}</span></>}
      <button type="button" className="btn sm" data-testid="rolltrend-cancel" disabled={r.cancelling} onClick={onCancel}>{r.cancelling ? '취소 중…' : '취소'}</button>
    </span>
  );
}

export function RolltrendSummary() {
  const [nonce, setNonce] = useState(0);
  const [run, setRun] = useState<Run | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const ctl = useRef<AbortController | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { if (!run) return undefined; const id = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(id); }, [run]);
  useEffect(() => () => ctl.current?.abort(), []); // (leaving the screen stops asking)
  const [d, err] = useAsync(() => api.rolltrendSummary(), [nonce]);
  const more = async (n: number) => {
    const c = new AbortController();
    ctl.current = c;
    const r: Run = { n, i: 0, made: 0, failed: 0, t0: Date.now(), cancelling: false };
    setRun({ ...r }); setMsg(null);
    try {
      for (let i = 0; i < n && !c.signal.aborted; i++) {
        const x = await api.rolltrendMore(1, c.signal);
        r.i = i + 1; r.made += x.made; r.failed += x.failed;
        setRun({ ...r });
        if (x.left <= 0 || x.made + x.failed === 0) break;
      }
      setMsg({ text: `${r.made}개 계산함${r.failed ? ` · 계산 못 한 롤 ${r.failed}개(다시 시도하지 않음)` : ''}`, bad: false });
    } catch (e) {
      setMsg(c.signal.aborted ? { text: `취소함 — ${r.made}개 계산함 (누를 때 돌던 롤 하나는 서버에서 마저 끝나 수에 들 수 있음)`, bad: false }
        : { text: `멈춤: ${e instanceof Error ? e.message : String(e)} — ${r.made}개 계산함. 다시 누르면 남은 롤부터 이어서 합니다`, bad: true });
    } finally {
      ctl.current = null;
      setRun(null);
      forgetCached('/ops/rolltrend-summary'); // (the kept answer would show the old numbers)
      setNonce((x) => x + 1);
    }
  };
  const cancel = () => { if (!run) return; setRun({ ...run, cancelling: true }); ctl.current?.abort(); };
  const left = d ? d.rolls.all - d.rolls.made - d.rolls.failed : 0;
  const rows: [string, string, string][] = d ? [
    ['1', '분석한 롤 · bar · "자료 부족" 롤', `${d.rolls.analysed} · ${d.rolls.bars} · ${d.rolls.too_few} (계산한 롤 ${d.rolls.made} / ${d.rolls.all}${d.rolls.failed ? ` · 계산 못 한 롤 ${d.rolls.failed}: ${Object.entries(d.rolls.failed_kinds).map(([k, v]) => `${k} ${v}`).join(' · ')}` : ''})`],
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
    ['12', '설비 분석', '원인 분석에서'],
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
          {left > 0 && !run && <>
            <button type="button" className="btn sm" data-testid="rolltrend-more" onClick={() => { void more(20); }}>{`20개 더 계산 (남은 롤 ${left})`}</button>
            {left > 20 && <button type="button" className="btn sm" data-testid="rolltrend-more100" onClick={() => { void more(100); }}>100개 더 계산</button>}</>}
          {run && <RunLine r={run} onCancel={cancel} />}
        </div>
        {msg && <div className={`small ${msg.bad ? 'warn-txt' : 'muted'}`} role={msg.bad ? 'alert' : 'status'} data-testid="rolltrend-more-msg">{msg.text}</div>}
      </>}
    </details>
  );
}
