// 검토 S7-164 · 165 덧 ①: '안 쓰는 계산 파일 n 개 · m MB [정리]' — the roll files no roll of today uses (a growing roll leaves one
// a load behind) and the what-if results past the latest ones · deleted only when pressed · the data set this browser shows.
import { useEffect, useState } from 'react';
import { api } from '../api';

const mb = (b: number) => `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`;

export function TidyPanel({ ds }: { ds: string | null }) {
  const [u, setU] = useState<{ n: number; bytes: number; by: { rolltrend: number; whatif: number; cause?: number }; keep_whatif: number } | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => { if (!ds) return; let live = true; api.unusedFiles(ds).then((x) => { if (live) setU(x); }).catch(() => { if (live) setU(null); }); return () => { live = false; }; }, [ds, n]);
  if (!ds || !u) return null;
  return (
    <div className="panel small row" data-testid="tidy" data-n={u.n} style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span data-testid="tidy-line">안 쓰는 계산 파일 {u.n.toLocaleString()} 개 · {mb(u.bytes)}
        <span className="muted"> (롤 파일 {u.by.rolltrend.toLocaleString()} · 만약 보기 결과 {u.by.whatif.toLocaleString()} — 최근 {u.keep_whatif} 개는 남김 · 원인 분석 답 {(u.by.cause ?? 0).toLocaleString()})</span></span>
      <button type="button" className="btn sm" data-testid="tidy-go" disabled={busy || u.n === 0}
        onClick={() => { setBusy(true); api.unusedClean(ds).then((r) => setSaid(`${r.n.toLocaleString()} 개 · ${mb(r.bytes)} 지움${r.failed ? ` · 못 지움 ${r.failed}` : ''}`))
          .catch((e: unknown) => setSaid(e instanceof Error ? e.message : String(e))).finally(() => { setBusy(false); setN((k) => k + 1); }); }}>계산 파일 정리</button>
      {said && <span data-testid="tidy-said">{said}</span>}
    </div>);
}
