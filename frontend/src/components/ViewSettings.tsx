// Per-viewer view settings (lib/viewSettings): decided once per dataset, then kept in the URL
// (?ref= &n= &ma=, carried by every in-app link) and in this browser. The shared reference selector
// (④ Bar view and the ③ layer heatmap) and the moving-average input live here too.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, type RefKind, useDatasetId } from '../api';
import { store, stored } from '../lib/nav';
import { BUILTIN, decide, MA_MAX, MA_MIN, oddWindow, parse, refLabel, refN } from '../lib/viewSettings';
import { useUI } from '../store';
import { ConfirmDialog } from './Notice';

const viewKey = (ds: string) => `view.${ds}`;

/** ds: the dataset the gate just chose (a prop, not the store: the store is updated after this mounts) */
export function ViewSettingsSync({ ds }: { ds: string | null }) {
  const set = useUI((s) => s.set);
  const ref = useUI((s) => s.ref);
  const n = useUI((s) => s.refN);
  const ma = useUI((s) => s.ma);
  const ready = useUI((s) => s.viewReady);
  const [sp, setSp] = useSearchParams();
  useEffect(() => {
    let alive = true;
    set({ viewReady: false });
    const url = parse({ ref: sp.get('ref'), n: sp.get('n'), ma: sp.get('ma') });
    // this browser's setting is kept per dataset: one seen on a file dataset (or before any dataset existed)
    // must not beat a DB dataset's 회사 Datum default (rehearsal 2026-11-07). The old global key is ignored.
    let mine = {};
    try { mine = ds ? parse(JSON.parse(stored(viewKey(ds)) ?? '{}') as Record<string, string>) : {}; } catch { /* ignore */ }
    (ds ? api.viewSettings(ds).catch(() => null) : Promise.resolve(null)).then((def) => {
      if (!alive) return;
      const v = decide(url, mine, def);
      set({ ref: v.ref, refN: v.n, ma: v.ma, viewReady: true });
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ds]);
  useEffect(() => {
    if (!ready) return;
    if (ds) store(viewKey(ds), JSON.stringify({ ref, n, ma }));
    const cur = new URLSearchParams(window.location.search);
    const want: Record<string, string | null> = {
      ref: ref === BUILTIN.ref ? null : ref, n: n == null ? null : String(n), ma: ma === BUILTIN.ma ? null : String(ma),
    };
    let changed = false;
    for (const [k, v] of Object.entries(want)) {
      if (cur.get(k) === v) continue;
      changed = true;
      if (v == null) cur.delete(k); else cur.set(k, v);
    }
    if (changed) setSp(cur, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, ref, n, ma]);
  return null;
}

/** [기존 | 1~N층 평균] up front, [측정값 그대로 | 초반 N층] under 고급. nLayers: the bar's layer count
 *  (placeholder of N, and N beyond it means all layers). */
export function RefSelect({ nLayers, compact }: { nLayers?: number; compact?: boolean }) {
  const ref = useUI((s) => s.ref);
  const n = useUI((s) => s.refN);
  const set = useUI((s) => s.set);
  const [text, setText] = useState(n == null ? '' : String(n));
  useEffect(() => setText(n == null ? '' : String(n)), [n, ref]);
  const choose = (k: RefKind) => set({ ref: k, refN: k === ref ? n : null });
  const applyN = () => {
    const v = text.trim() === '' ? null : refN(ref, Number(text), nLayers);
    set({ refN: v });
    setText(v == null ? '' : String(v));
  };
  const adv = ref === 'raw' || ref === 'early';
  return (
    <span className="row ref-select" style={{ gap: 6 }} data-testid="ref-select">
      <span className="seg" role="group" aria-label="계산 기준">
        <button type="button" className={ref === 'median' ? 'on' : ''} onClick={() => choose('median')}
          title="기존 = 지금까지의 계산 방식: 모서리마다 bar 전체 층의 중앙값을 기준점으로 뺀다">기존 (bar 중앙값 기준)</button>
        <button type="button" className={ref === 'mean' ? 'on' : ''} onClick={() => choose('mean')}
          title="모서리마다 1~N층 평균을 기준점으로: 각 층이 그 평균에서 얼마나 이동·회전·배율 변화했는지">1~N층 평균</button>
        <button type="button" className={ref === 'datum' ? 'on' : ''} onClick={() => choose('datum')}
          title="회사 Datum: 처음 20층을 홀짝으로 나눠 홀수층 10개 평균은 홀수층의, 짝수층 10개 평균은 짝수층의 기준점. 각 층은 자기 홀짝의 기준에서 뺀다 (DB 데이터셋 기본)">회사 Datum</button>
      </span>
      {(ref === 'mean' || ref === 'early') && (
        <label className="small row" style={{ gap: 4 }}>
          N
          <input type="number" min={1} className="select sm" style={{ width: compact ? 56 : 70 }} aria-label="기준 N층"
            placeholder={ref === 'mean' ? (nLayers ? `${nLayers} (전체)` : '전체') : '20'} value={text}
            onChange={(e) => setText(e.target.value)} onBlur={applyN} onKeyDown={(e) => e.key === 'Enter' && applyN()} />
          층
        </label>
      )}
      <details className="ref-adv" open={adv || undefined}>
        <summary className="small">고급</summary>
        <span className="seg" role="group" aria-label="고급 계산 기준">
          <button type="button" className={ref === 'raw' ? 'on' : ''} onClick={() => choose('raw')}
            title="bar 기준점을 빼지 않은 피듀셜 값(설계 홀짝 오프셋만 차감, 카메라 기준 절대 위치). 지수는 1층 대비">측정값 그대로 (1층 기준)</button>
          <button type="button" className={ref === 'early' ? 'on' : ''} onClick={() => choose('early')}
            title="모서리마다 초반 N층의 중앙값을 기준점으로 (적층 중 얼마나 흘렀는지)">초반 N층 중앙값</button>
        </span>
      </details>
    </span>
  );
}

/** Moving-average window N (odd 5–201, even → next odd), shared by the profile chart and the 3D colour. */
export function MaInput() {
  const ma = useUI((s) => s.ma);
  const set = useUI((s) => s.set);
  const [text, setText] = useState(String(ma));
  useEffect(() => setText(String(ma)), [ma]);
  const apply = () => { const v = oddWindow(Number(text)); set({ ma: v }); setText(String(v)); };
  return (
    <label className="small row" style={{ gap: 4 }} title={`이동평균 창: ${MA_MIN}–${MA_MAX}층, 홀수로 보정 (프로파일 차트·3D 색 배율 s̄·θ)`}>
      이동평균
      <input type="number" min={MA_MIN} max={MA_MAX} step={2} className="select sm" style={{ width: 60 }} aria-label="이동평균 N층"
        value={text} onChange={(e) => setText(e.target.value)} onBlur={apply} onKeyDown={(e) => e.key === 'Enter' && apply()} />
      층
    </label>
  );
}

/** Save ref / n / ma as this dataset's default (other viewers without their own choice get it). */
export function SaveViewDefault() {
  const ds = useDatasetId();
  const { ref, refN: n, ma } = useUI();
  const notify = useUI((s) => s.notify);
  const [ask, setAsk] = useState(false);
  if (!ds) return null;
  return (
    <>
      <button type="button" className="btn sm" onClick={() => setAsk(true)} title="지금 기준·N·이동평균을 이 데이터셋을 처음 여는 사람의 기본값으로">이 설정을 데이터셋 기본값으로 저장</button>
      {ask && (
        <ConfirmDialog title="보기 설정을 데이터셋 기본값으로 저장"
          body={`기준 ${refLabel(ref, n)} · 이동평균 ${ma}층`} confirm="저장"
          warning="다른 사용자의 기본값도 바뀝니다 — 자기 설정(주소·브라우저)이 없는 사람은 이 값으로 열립니다. 이미 보고 있는 화면은 바뀌지 않습니다."
          onCancel={() => setAsk(false)}
          onConfirm={async () => {
            setAsk(false);
            try { await api.saveViewSettings(ds, { ref, n, ma }); notify('데이터셋 기본 보기 설정을 저장했습니다'); } catch (e) { notify(e instanceof Error ? e.message : String(e)); }
          }} />
      )}
    </>
  );
}
