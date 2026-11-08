// Per-viewer view settings (lib/viewSettings): decided once per dataset, then kept in the URL
// (?n= &ma=, carried by every in-app link) and in this browser. The shared Datum N input
// (④ Bar view and the ③ layer heatmap) and the moving-average input live here too.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, useDatasetId } from '../api';
import { store, stored } from '../lib/nav';
import { BUILTIN, DATUM_N, DATUM_N_MAX, DATUM_N_MIN, datumN, decide, MA_MAX, MA_MIN, oddWindow, parse, refLabel } from '../lib/viewSettings';
import { useUI } from '../store';
import { COORD_MODES } from '../lib/coords';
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
    try { mine = ds ? parse(JSON.parse(stored(viewKey(ds)) ?? '{}') as Record<string, string>, true) : {}; } catch { /* ignore */ }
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

/** The one calculation reference, the company Datum, and its N (even 4…100, default 20); with `coord`
 *  (④) also the coordinate display [Datum 상대좌표 | 실제 좌표 | 둘 다] (lib/coords, kept in this browser). */
export function RefSelect({ compact, coord }: { nLayers?: number; compact?: boolean; coord?: boolean }) {
  const n = useUI((s) => s.refN);
  const mode = useUI((s) => s.coord);
  const set = useUI((s) => s.set);
  useEffect(() => { if (coord) store('ui.coord', mode); }, [coord, mode]);
  const [text, setText] = useState(n == null ? '' : String(n));
  useEffect(() => setText(n == null ? '' : String(n)), [n]);
  const applyN = () => {
    const v = text.trim() === '' ? null : datumN(Number(text));
    set({ refN: v === DATUM_N ? null : v });
    setText(v == null || v === DATUM_N ? '' : String(v));
  };
  return (
    <span className="row ref-select" style={{ gap: 6 }} data-testid="ref-select">
      <label className="small row" style={{ gap: 4 }}
        title={`회사 Datum: 처음 N층을 홀짝으로 나눠 홀수층 N/2개 평균은 홀수층의, 짝수층 N/2개 평균은 짝수층의 기준점. 각 층은 자기 홀짝의 기준에서 뺀다. N 은 ${DATUM_N_MIN}~${DATUM_N_MAX} 짝수 (기본 ${DATUM_N})`}>
        <span data-testid="datum-label">Datum: 처음 N층 홀짝 각각 평균</span>
        <span>N</span>
        <input type="number" min={DATUM_N_MIN} max={DATUM_N_MAX} step={2} className="select sm" style={{ width: compact ? 56 : 64 }}
          aria-label="Datum N층" placeholder={String(DATUM_N)} value={text}
          onChange={(e) => setText(e.target.value)} onBlur={applyN} onKeyDown={(e) => e.key === 'Enter' && applyN()} />
        층
      </label>
      {coord && (
        <span className="seg" role="group" aria-label="좌표 표시">
          {COORD_MODES.map(([m, label, tip]) => (
            <button key={m} type="button" className={mode === m ? 'on' : ''} title={tip} onClick={() => set({ coord: m })}>{label}</button>
          ))}
        </span>
      )}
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
      <button type="button" className="btn sm" onClick={() => setAsk(true)} title="지금 Datum N·이동평균을 이 데이터셋을 처음 여는 사람의 기본값으로">이 설정을 데이터셋 기본값으로 저장</button>
      {ask && (
        <ConfirmDialog title="보기 설정을 데이터셋 기본값으로 저장"
          body={`${refLabel(n)} · 이동평균 ${ma}층`} confirm="저장"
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
