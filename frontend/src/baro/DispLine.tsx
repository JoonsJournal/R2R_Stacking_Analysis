// 검토 S7-165c 라 · 마: the data set's equipments whose layer values are there but whose computed displacement table is empty —
// said above the map (not an empty map with no word): '셈한 층 값이 없는 설비 n / N'. Asked once per data set (parquet headers only).
// rc9 A (S8_rc9_걸음0 §A-2 ⑥ ⑦): [다시 셈 ▸] beside it — the guess first ('설비 n · 약 m 분 — [지금] [나중에]' · never started by
// itself — U-166 ④) · a data set that keeps its DB rows: [받은 행부터 다시 만들기] is said to be the better way · the job's stage ·
// its report when it ends (equipments · bars back · by way ① ② ③ · not found) — the line goes once nothing is left.
import { useEffect, useState } from 'react';
import { t } from '../core/terms';

type NoUse = { eq: string; bars: number; why: { short: number; cams: number; other: number } };
type Plan = { n: number; of: number; eqs: string[]; rows: boolean; eta?: { s: number } };
type Rep = { bars_back: number; segments: number; not_found: number; by_way: Record<string, number>; eqs: string[] };
type Snap = { status: string; stage: string | null; fraction: number; stages: { key: string; label: string }[]; result: Rep | null; error: string | null };

export function DispLine({ root, testid = 'disp-missing' }: { root: string | null; testid?: string }) {
  const [d, setD] = useState<{ n: number; of: number; eqs: string[]; nousable?: NoUse[] } | null>(null); // (검토 S8-13b §2: nousable — no usable bar: said, no button)
  const [k, setK] = useState(0);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [run, setRun] = useState<{ id: string; stage: string; pct: number } | null>(null);
  const [rep, setRep] = useState<Rep | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!root) return;
    let live = true;
    void fetch(`/api/eqview/disp-missing?dataset=${encodeURIComponent(root)}`).then((r) => (r.ok ? r.json() : null))
      .then((x) => { if (live) setD(x as typeof d); }).catch(() => {});
    return () => { live = false; };
  }, [root, k]);
  const runId = run?.id ?? null;
  useEffect(() => { // (the job followed — its stage · then the report)
    if (!runId || !root) return undefined;
    let live = true;
    const tick = () => void fetch(`/api/jobs/${runId}?dataset=${encodeURIComponent(root)}`).then((r) => r.json() as Promise<Snap>).then((s) => {
      if (!live) return;
      if (s.status === 'running' || s.status === 'queued') {
        setRun({ id: runId, stage: s.stages.find((x) => x.key === s.stage)?.label ?? '', pct: Math.round(100 * (s.fraction ?? 0)) });
        window.setTimeout(tick, 1000); return;
      }
      setRun(null);
      if (s.status === 'done' && s.result) { setRep(s.result); setK((x) => x + 1); } else setErr(String(s.error ?? s.status));
    }).catch((e: unknown) => { if (live) { setRun(null); setErr(String(e)); } });
    tick();
    return () => { live = false; };
  }, [runId, root]);
  const nu = d?.nousable ?? [];
  if (!root || ((!d || (!d.n && !nu.length)) && !rep)) return null;
  const q = `?dataset=${encodeURIComponent(root)}`;
  const ask = () => { setErr(null); void fetch(`/api/datasets/${encodeURIComponent(root)}/dispfix/plan${q}`).then((r) => r.json() as Promise<Plan>).then(setPlan).catch((e: unknown) => setErr(String(e))); };
  const go = () => { setPlan(null); void fetch(`/api/datasets/${encodeURIComponent(root)}/dispfix${q}`, { method: 'POST' }).then((r) => r.json() as Promise<{ job_id: string }>).then((j) => setRun({ id: String(j.job_id), stage: '', pct: 0 })).catch((e: unknown) => setErr(String(e))); };
  const min = (s?: number) => Math.max(1, Math.round((s ?? 60) / 60));
  return (
    <div className="small" data-testid={testid} data-n={d?.n ?? 0} data-of={d?.of ?? 0} title={(d?.eqs ?? []).slice(0, 40).join(' · ')}
      style={{ padding: '4px 6px', color: 'var(--status-warn)', borderBottom: '1px solid var(--line, rgba(127,127,127,0.25))', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      {d && d.n > 0 && <span>{t('baro.disp.missing', { n: d.n.toLocaleString(), of: d.of.toLocaleString() })}</span>}
      {d && d.n > 0 && !plan && !run && <button type="button" className="core-btn t-body" data-testid="dispfix-ask" onClick={ask}>{t('baro.disp.fix')}</button>}
      {plan && <span data-testid="dispfix-plan" style={{ color: 'var(--text-1)' }}>
        {t('baro.disp.plan', { n: plan.n, m: min(plan.eta?.s) })}{plan.rows ? ` · ${t('baro.disp.rows')}` : ''}{' '}
        <button type="button" className="core-btn t-body" data-testid="dispfix-go" onClick={go}>{t('baro.disp.now')}</button>{' '}
        <button type="button" className="core-btn t-body" data-testid="dispfix-later" onClick={() => setPlan(null)}>{t('baro.disp.later')}</button></span>}
      {run && <span data-testid="dispfix-run" style={{ color: 'var(--text-1)' }}>{t('baro.disp.running', { s: run.stage, p: run.pct })}</span>}
      {rep && <span data-testid="dispfix-report" data-back={rep.bars_back} style={{ color: 'var(--text-1)' }}>{t('baro.disp.report', { e: rep.eqs.length, b: rep.bars_back, w1: rep.by_way['①'] ?? 0, w2: rep.by_way['②'] ?? 0, w3: rep.by_way['③'] ?? 0, x: rep.not_found })}</span>}
      {nu.length > 0 && <span data-testid="disp-nousable" data-n={nu.length} title={nu.slice(0, 40).map((x) => `${x.eq} (bar ${x.bars})`).join(' · ')} style={{ color: 'var(--text-2)' }}>
        {t('baro.disp.nousable', { n: nu.length.toLocaleString(), why: t('baro.disp.why', { s: nu.reduce((a, x) => a + x.why.short, 0), c: nu.reduce((a, x) => a + x.why.cams, 0), o: nu.reduce((a, x) => a + x.why.other, 0) }) })}</span>}
      {err && <span data-testid="dispfix-err">{err}</span>}
    </div>);
}
