// ④ 원인 패널 (PLAN A6 · A10 · F1 · F3, 3.1 · 3.4): opened from the [MARGIN·GRADE] card — the one-line
// conclusion, the factor waterfall (A11: the three groups first, a group opens into its factors) from 100 % down to the decisive point's rate (factors that gave margin back go
// up, µm and %p side by side, the grade limit lines), the decisive camera on the camera-chip layout, the layers
// where the grade dropped. A factor focuses its profile column, a camera its pillar line, a layer the layer.
// The numbers: GET /bars/u/{uid}/margin-cause (barshape.cause — the same arrays as the margin table).
import { rebaseStd } from './rebaseStd';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api, type BarDetail, type BarContext, type FactorLevel, type MarginCause } from '../../api';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { gradeColor, gradeFromDb } from '../../lib/grade';
import { useBarDataset, useBarSet, useBarUI } from '../../lib/barHost';
import { useWinHosted } from '../../lib/winOpt';
import { useWinWords } from '../../lib/winStore';
import { CauseOnePage } from './CauseOnePage';
import { chipLayout, camsOf } from '../../lib/cameraLines';
import { L as name, Lshort, Ltip } from '../../lib/labels';

const W0 = 320, ROW = 18, LABEL = 118;

export function CausePanel({ detail, onClose, flow = null, onWhole, onePage = false }: { detail: BarDetail; onClose?: () => void; flow?: BarContext['datum'];
  /** 판 14 (검토 S8-10 §3): the window drawn as one plate (a 2판 window · its switch) — [자세히 ▸] shows this panel's own form */ onePage?: boolean;
  /** 검토 S8-9a Q-3: [이 설비 × 모델 전체에서 ▸] — the 만약 보기 window with these factors (P2 · 0 %) as its chip (a 2판 window gives it) */
  onWhole?: (factors: string[]) => void }) {
  // (검토 S8-9a Q-3 · U-162: the factors taken out — one value for the waterfall's checks and the section's)
  const [drop, setDrop] = useState<string[]>([]);
  const toggleDrop = (k: string) => setDrop((d) => (d.includes(k) ? d.filter((x) => x !== k) : [...d, k]));
  const seeded = useRef(false); // (검토 S8-13e G-9: 판 14 turns the main factor on once per bar — taken off by the user, it stays off)
  const seedDrop = (k: string) => { if (seeded.current) return; seeded.current = true; setDrop((d) => (d.length ? d : [k])); };
  const [more, setMore] = useState(false); // (판 14: [자세히 ▸] — the panel's own form · [한 장으로] back)
  const [layer, setLayer] = useState<number | null>(null);
  const ds = useBarDataset(); // (6단계 요인 폭포: the window's data set in a 2판 window — none in the old frame)
  const [r, err] = useAsync(() => api.marginCause(detail.uid, layer, ds), [detail.uid, layer, ds]);
  const [lv] = useAsync(() => api.factorLevels(detail.uid, ds).catch(() => null), [detail.uid, ds]); // (7-나 걸음 3 · R2: the factors at their level)
  const levels = useMemo(() => Object.fromEntries((lv?.factors ?? []).map((f) => [f.key, f])), [lv]);
  const set = useBarSet();
  const hostedP = useWinHosted(), wdP = useWinWords();
  const focusCol = useBarUI('focusCol');
  const focusCam = useBarUI('focusCam');
  const cams = useMemo(() => camsOf((detail.nominal.cameras?.points ?? []).map((p) => ({ channel: p.channel, pos: p.pos, xy: p.xy_um as [number, number], off: p.off }))
    .concat(detail.nominal.cameras ? [] : (detail.nominal.corners ?? []).map((c) => ({ channel: c.channel, pos: c.corner, xy: c.xy_um as [number, number], off: false })))),
  [detail.nominal]);
  const goLayer = (n: number) => {
    const i = detail.layers.layer_idx.indexOf(n);
    if (i >= 0) set({ selectedLayer: i });
  };
  const lastDb = (() => {  // the DB's own MARGIN / GRADE of the last layer (shown whatever we can split)
    const m = detail.margin;
    if (!m) return null;
    const k = detail.layers.layer_idx.length - 1;
    return { margin: m.margin_db[k], grade: gradeFromDb(detail.layers.grade?.[k] ?? null) };
  })();
  if (onePage && hostedP && !more && r && r.status === 'ok' && !r.e_grade) return (
    <div className="panel cause-panel" data-testid="cause-panel" data-one-page="1">
      <CauseOnePage detail={detail} r={r} levels={levels} focus={focusCol} onFactor={(col) => set({ focusCol: focusCol === col ? null : col })} drop={drop} toggle={toggleDrop} seed={seedDrop} cams={cams} onWhole={onWhole} onMore={() => setMore(true)} />
    </div>);
  return (
    <div className="panel cause-panel" data-testid="cause-panel">
      {onePage && hostedP && more && <button type="button" className="core-btn t-body" data-testid="g14-back" style={{ float: 'right' }} onClick={() => setMore(false)}>{wdP('baro.g14.back', {}, '◂ 한 장으로')}</button>}
      <div className="row">
        <span className="panel-title">원인 — 등급 변화</span>
        {onClose && <button type="button" className="btn sm" style={{ marginLeft: 'auto' }} aria-label="원인 패널 닫기" onClick={onClose}>✕</button>}
      </div>
      {err && <div className="small warn-txt">{err}</div>}
      {!r && !err && <div className="small muted">원인 계산 중…</div>}
      {r && r.status !== 'ok' && (
        <div className="small" data-testid="cause-none">
          {r.status === 'no_margin'
            ? '1~20층이 데이터셋에 없어 원인 분해 불가 — 앞 시간대를 추가 로드하면 표시됨'
            : '우리 계산 마진이 없는 bar(파일 데이터 등) — 원인 분해 불가'}
          {lastDb && <div data-testid="cause-db">DB: MARGIN {fmt(lastDb.margin, 0)} % · GRADE {lastDb.grade ?? '없음'}</div>}
        </div>
      )}
      {r && r.status === 'ok' && (
        <>
          {r.e_grade && <div className="small chip warn" data-testid="cause-e">DB 판정(경사 불량) — 분해 대상 아님</div>}
          {r.kind === 'min_margin' && (
            <div className="small" data-testid="cause-nochange">등급 변화 없음 — 마진을 가장 많이 쓴 층 {r.layer}(MARGIN {fmt(r.margin, 1)} %)</div>
          )}
          <div className="cause-line" data-testid="cause-conclusion">{r.conclusion}</div>
          {r.drops.length > 0 && (
            <div className="row small" style={{ gap: 4, flexWrap: 'wrap' }} data-testid="cause-drops">
              등급 변화 층:
              {r.drops.map((x) => (
                <button key={x.layer} type="button" className={`btn sm${x.layer === r.layer ? ' on' : ''}`}
                  data-testid="cause-drop" onClick={() => { setLayer(x.layer); goLayer(x.layer); }}>
                  {x.layer}층 {x.from}→{x.to}
                </button>
              ))}
            </div>
          )}
          {!r.e_grade && <Waterfall r={r} levels={levels} focus={focusCol} onFactor={(col) => set({ focusCol: focusCol === col ? null : col })} drop={hostedP ? drop : undefined} onDrop={hostedP ? toggleDrop : undefined} />}
          <div className="row small" style={{ gap: 8, alignItems: 'flex-start' }}>
            <div>
              <div className="muted">결정 카메라 · {r.decisive.lw} 방향</div>
              <div data-testid="cause-cams">
                {chipLayout(cams).map((row, ri) => (
                  <div key={ri} className="row" style={{ gap: 4 }}>
                    {row.map((c, ci) => {
                      if (!c) return <span key={ci} style={{ width: 52 }} />;
                      const dec = c.channel === r.decisive.point;
                      return (
                        <button key={c.pos} type="button" data-testid="cause-cam" data-pos={c.pos} data-decisive={dec ? 1 : 0}
                          className={`chip${dec ? ' hit' : ''}${focusCam === c.pos ? ' on' : ''}`}
                          style={{ borderColor: dec ? c.color : undefined, minWidth: 52 }}
                          onClick={() => set({ focusCam: focusCam === c.pos ? null : c.pos })}>
                          {c.channel}{dec ? ' ◆' : ''}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          {!r.e_grade && r.rates && r.rates.length > 0 && <WhyCam r={r} />}
          {!r.e_grade && <WhatIfBox detail={detail} r={r} drop={drop} toggle={toggleDrop} onWhole={onWhole} />}
          {r.rebase && <DatumBox r={r} flow={flow} />}
        </>
      )}
    </div>
  );
}

const DIAG_NOTE = '진단용, 판정은 표준 Datum';

/** A8 만약 분석 (What-if): check groups / factors → the bar's margin without them (GET …/whatif), drawn dashed in the
 *  profile's margin column (ui.whatIf); the new final grade and grade-drop layers next to the original. */
/** 7-나 §4-2: the span both waterfalls share — every rate · limit · the steps' ends of either answer (as Waterfall's own rule). */
export function spanOf(rs: MarginCause[]): [number, number] {
  let lo = Infinity, hi = 100;
  for (const r of rs) {
    const gs = (r.groups ?? []).filter((g) => g.pct_p != null && Math.abs(g.pct_p) >= 0.05);
    const used = gs.reduce((s, g) => s + Math.max(0, g.pct_p ?? 0), 0);
    lo = Object.values(r.limits).reduce((m: number, v) => (v == null ? m : Math.min(m, v)), Math.min(lo, r.rate, 100 - used));
    hi = gs.reduce((m, g) => Math.max(m, 100 - (g.pct_p ?? 0)), hi);
  }
  return [lo - 2, hi + 1];
}

/** The what-if answers for the factors taken out (A8 · 7-나 §4-2): the margin without them (the group's whatIf — the profile's dashed
 *  line) and the waterfall after. One hook for the panel's section and 판 14 (검토 S8-10 §3). */
export function useWhatIf(uid: string, drop: string[]) {
  const set = useBarSet();
  const w = useBarUI('whatIf');
  const ds = useBarDataset();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!drop.length) { set({ whatIf: null }); return; }
    let live = true;
    api.whatIf(uid, drop, ds).then((x) => { if (live) { set({ whatIf: x }); setErr(null); } }).catch((e) => live && setErr(String(e)));
    return () => { live = false; };
  }, [drop.join(','), uid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => set({ whatIf: null }), [set]); // the panel closes: the dashed line goes
  // (7-나 걸음 5 · §4-2: the waterfall after — the decisive layer · camera · factors once the chosen ones are out; same scale)
  const [after, setAfter] = useState<MarginCause | null>(null);
  useEffect(() => {
    if (!drop.length) { setAfter(null); return; }
    let live = true;
    api.whatIfCause(uid, drop, ds).then((x) => { if (live) setAfter(x.status === 'ok' ? x : null); }).catch(() => live && setAfter(null));
    return () => { live = false; };
  }, [drop.join(','), uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return { w, after, err };
}

function WhatIfBox({ detail, r, drop, toggle, onWhole }: { detail: BarDetail; r: MarginCause; drop: string[]; toggle: (k: string) => void; onWhole?: (factors: string[]) => void }) {
  const hosted = useWinHosted();
  const wd = useWinWords();
  const { w, after, err } = useWhatIf(detail.uid, drop);
  if (hosted) return <WhatIfSection r={r} drop={drop} toggle={toggle} w={w} after={after} err={err} onWhole={onWhole} wd={wd} />;
  return (
    <div className="small whatif" data-testid="whatif">
      <div className="muted">{name('what_if')} — 체크한 요인을 모든 층·카메라에서 빼고 마진을 다시 계산 (마진율 칸에 점선)</div>
      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {(r.groups ?? []).map((g) => (
          <span key={g.key} className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
            <label className="row" style={{ gap: 2, fontWeight: 600 }}>
              <input type="checkbox" data-testid="whatif-group" data-key={g.key} checked={drop.includes(g.key)} onChange={() => toggle(g.key)} />{g.name}
            </label>
            {r.factors.filter((f) => f.group === g.key && f.pct_p != null && Math.abs(f.pct_p) >= 0.05)
              .filter((f, _i, fs) => !(hosted && fs.length === 1 && f.name === g.name)) /* (6단계 걸음 12 — S6-4 §4: a 2판 window shows a group whose only factor has its name once) */
              .map((f) => (
              <label key={f.key} className="row" style={{ gap: 2 }}>
                <input type="checkbox" data-testid="whatif-factor" data-key={f.key} disabled={drop.includes(g.key)}
                  checked={drop.includes(f.key) || drop.includes(g.key)} onChange={() => toggle(f.key)} />{f.name}
              </label>
            ))}
          </span>
        ))}
      </div>
      {w && drop.length > 0 && (
        <div data-testid="whatif-result">
          빼면: 최종 등급 <b>{w.final_grade ?? '–'}</b> (원래 {w.final_grade_orig ?? '–'}) · 최종 MARGIN {fmt(w.final_margin, 1)} %
          {' '}· 등급 변화 층 {w.drops.length ? w.drops.map((x) => `${x.layer}층 →${x.to}`).join(', ') : '없음'}
          {' '}(원래 {w.drops_orig.length ? w.drops_orig.map((x) => `${x.layer}층 →${x.to}`).join(', ') : '없음'})
        </div>
      )}
      {err && <div className="warn-txt">{err}</div>}
      {drop.length > 0 && after && (
        <div data-testid="whatif-after" data-layer={after.layer} data-point={`${after.decisive.point}${after.decisive.lw}`} style={{ marginTop: 6 }}>
          <div className="small"><b>개선 뒤</b> <span style={{ color: 'var(--status-warn)' }}>가정 — 실제 판정이 아님</span>
            {after.layer !== r.layer || after.decisive.point !== r.decisive.point || after.decisive.lw !== r.decisive.lw
              ? ` · 결정 층 ${r.layer} → ${after.layer} · ${r.decisive.point}${r.decisive.lw} → ${after.decisive.point}${after.decisive.lw}` : ' · 결정 층 · 카메라 그대로'}
            {` · 등급 ${r.grade ?? '–'} → ${after.grade ?? '–'} · 결정 점 마진율 ${fmt(r.rate, 1)} → ${fmt(after.rate, 1)} %`}</div>
          <Waterfall r={after} focus={null} onFactor={() => {}} span={spanOf([r])} testid="whatif-after-waterfall" ghost={{ r, drop }} />
        </div>)}
      {drop.length === 0 && <div className="muted" data-testid="whatif-after-none">요인을 고르면 여기에 개선 뒤 폭포</div>}
    </div>
  );
}

/** 검토 S8-9a Q-3 (U-162's line left — field 12/15b: the what-if hid under small words): in a 2판 window the section stands at the
 *  level of '원인 — 등급 변화' — its title · '가정 — 실제 판정이 아님' · the groups' checks at body size (a line a group · 28 px to
 *  press — the waterfall's rows carry the same checks) · the result as big numbers (grade boxes · MARGIN · the layer the grade
 *  changed) · the waterfall after (same scale · same width) · [이 설비 × 모델 전체에서 ▸]. Words from the terms. */
function WhatIfSection({ r, drop, toggle, w, after, err, onWhole, wd }: { r: MarginCause; drop: string[]; toggle: (k: string) => void; w: ReturnType<typeof useBarUI<'whatIf'>>;
  after: MarginCause | null; err: string | null; onWhole?: (factors: string[]) => void; wd: ReturnType<typeof useWinWords> }) {
  const big = (p: number | null | undefined) => p != null && Math.abs(p) >= 0.05;
  const groups = (r.groups ?? []).filter((g) => big(g.pct_p));
  const factorsOut = [...new Set([...drop.filter((k) => r.factors.some((f) => f.key === k)), ...groups.filter((g) => drop.includes(g.key)).flatMap((g) => r.factors.filter((f) => f.group === g.key).map((f) => f.key))])];
  const box = (g: string | null | undefined) => <span className="grade-box" data-grade={g ?? ''} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 36, height: 36, borderRadius: 4, fontSize: 22, fontWeight: 700, color: '#fff', background: g ? gradeColor(g as 'A') : 'var(--stroke-2)' }}>{g ?? '–'}</span>;
  const layers = (xs: { layer: number }[]) => (xs.length ? xs.map((x) => wd('baro.wf.layerN', { n: x.layer }, `${x.layer} 층`)).join(', ') : wd('baro.wf.none', {}, '없음'));
  return (
    <div className="whatif whatif-section" data-testid="whatif" data-level="section" style={{ marginTop: 16 }}>
      <div className="row" style={{ alignItems: 'baseline', gap: 12 }}>
        <span className="panel-title" data-testid="whatif-title">{wd('baro.wf.title', {}, '만약 — 이 요인을 없애면')}</span>
        <span className="t-body" style={{ color: 'var(--status-warn)' }} data-testid="whatif-assume">{wd('baro.wf.assume', {}, '가정 — 실제 판정이 아님')}</span>
      </div>
      <div className="t-body" data-testid="whatif-groups" style={{ display: 'flex', flexDirection: 'column', gap: 2, margin: '6px 0' }}>
        {groups.map((g) => (
          <div key={g.key} className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'center', minHeight: 28 }}>
            <label className="row" style={{ gap: 6, fontWeight: 700, minHeight: 28, alignItems: 'center' }}>
              <input type="checkbox" data-testid="whatif-group" data-key={g.key} checked={drop.includes(g.key)} onChange={() => toggle(g.key)} style={{ width: 18, height: 18 }} />{g.name}</label>
            {r.factors.filter((f) => f.group === g.key && big(f.pct_p)).filter((f, _i, fs) => !(fs.length === 1 && f.name === g.name)).map((f) => (
              <label key={f.key} className="row" style={{ gap: 6, minHeight: 28, alignItems: 'center' }}>
                <input type="checkbox" data-testid="whatif-factor" data-key={f.key} disabled={drop.includes(g.key)} checked={drop.includes(f.key) || drop.includes(g.key)} onChange={() => toggle(f.key)} style={{ width: 18, height: 18 }} />{f.name}</label>))}
          </div>))}
      </div>
      {drop.length === 0 && <div className="t-body muted" data-testid="whatif-after-none">{wd('baro.wf.hint', {}, '요인의 체크를 켜면 그 요인을 뺀 마진 · 등급을 봄 — 폭포의 줄 앞 체크도 같음')}</div>}
      {w && drop.length > 0 && (
        <div data-testid="whatif-result" className="row" style={{ gap: 28, alignItems: 'center', flexWrap: 'wrap', margin: '8px 0' }}>
          <span className="row" style={{ gap: 8, alignItems: 'center' }} data-testid="whatif-grades" data-from={w.final_grade_orig ?? ''} data-to={w.final_grade ?? ''}>{box(w.final_grade_orig)}<span style={{ fontSize: 22, opacity: w.final_grade === w.final_grade_orig ? 0.35 : 1 }}>→</span>{box(w.final_grade)}</span>{/* (S8-10 §2-2: the same grade — the arrow faint) */}
          <span className="t-body" data-testid="whatif-margin">MARGIN <b style={{ fontSize: 22 }}>{fmt([...w.margin_orig].reverse().find((v) => v != null) ?? null, 1)} → {fmt(w.final_margin, 1)} %</b></span>
          <span className="t-body" data-testid="whatif-layers">{!w.drops_orig.length && !w.drops.length ? wd('baro.wf.noChange', {}, '등급 변화 없음(그대로)') /* (S8-10 §2-2: '없음 → 없음' in one word) */
            : <>{wd('baro.wf.changed', {}, '등급이 바뀐 층')} <b style={{ fontSize: 18 }}>{layers(w.drops_orig)} → {layers(w.drops)}</b></>}</span>
        </div>)}
      {err && <div className="warn-txt">{err}</div>}
      {drop.length > 0 && after && (
        <div data-testid="whatif-after" data-layer={after.layer} data-point={`${after.decisive.point}${after.decisive.lw}`} style={{ marginTop: 6 }}>
          <div className="t-body"><b>{wd('baro.wf.after', {}, '개선 뒤 폭포')}</b>{' '}
            {after.layer !== r.layer || after.decisive.point !== r.decisive.point || after.decisive.lw !== r.decisive.lw
              ? wd('baro.wf.moved', { a: r.layer, b: after.layer, p: `${r.decisive.point}${r.decisive.lw}`, q: `${after.decisive.point}${after.decisive.lw}` }, `· 결정 층 ${r.layer} → ${after.layer} · ${r.decisive.point}${r.decisive.lw} → ${after.decisive.point}${after.decisive.lw}`)
              : wd('baro.wf.same', {}, '· 결정 층 · 카메라 그대로')}</div>
          <Waterfall r={after} focus={null} onFactor={() => {}} span={spanOf([r])} testid="whatif-after-waterfall" ghost={{ r, drop }} />
        </div>)}
      {onWhole && <button type="button" className="core-btn t-body" data-testid="whatif-whole" disabled={!factorsOut.length} style={{ marginTop: 8 }}
        title={factorsOut.length ? wd('baro.wf.wholeTip', {}, '이 bar 하나 → 설비 × 모델의 모든 bar') : wd('baro.wf.wholeOff', {}, '요인을 먼저 고르세요')}
        onClick={() => onWhole(factorsOut)}>{wd('baro.wf.whole', {}, '이 설비 × 모델 전체에서 ▸')}</button>}
    </div>);
}

/** 7-나 걸음 5 (§4-1 · U-162 ⑥): why this camera — the eight margin rates at the decisive layer as small bars (the smallest = the
 *  decisive one, bold), the gap to the second, the grade limits; 'nearly the same' under 0.5 %p. Why this layer: one word. */
function WhyCam({ r }: { r: MarginCause }) {
  const rs = r.rates ?? [], first = rs[0], second = rs[1];
  const lim = (g: 'A' | 'B' | 'C') => r.limits?.[g] ?? null;
  const lo = rs.reduce((m, x) => Math.min(m, x.pct), lim('C') ?? Infinity) - 2, hi = rs.reduce((m, x) => Math.max(m, x.pct), 100);
  const X = (v: number) => `${((v - lo) / Math.max(1e-9, hi - lo)) * 100}%`;
  const gap = second ? second.pct - first.pct : null;
  const kind = r.kind === 'drop' ? '등급이 떨어진 층' : r.kind === 'asked' ? '고른 층' : '마진을 가장 많이 쓴 층';
  return (
    <div className="small" data-testid="cause-whycam" data-gap={gap == null ? '' : gap.toFixed(2)} style={{ margin: '6px 0' }}>
      <div data-testid="cause-whycam-line">
        {`${r.layer}층(${kind})에서 ${first.point} 의 ${first.lw} 마진율 ${first.pct.toFixed(1)} % 가 가장 작음`}
        {second ? ` — 둘째 ${second.point} ${second.lw} ${second.pct.toFixed(1)} %(차 ${gap!.toFixed(1)} %p)` : ''}
        {gap != null && gap < 0.5 ? ' · 거의 같음 — 결정 카메라가 바뀔 수 있음' : ''}
      </div>
      <div style={{ position: 'relative', marginTop: 4 }}>
        {rs.map((x, k) => (
          <div key={`${x.point}${x.lw}`} className="row" data-testid="cause-whycam-bar" data-first={k === 0 ? 1 : 0} style={{ gap: 6, alignItems: 'center', height: 14 }}>
            <span style={{ width: 52, fontWeight: k === 0 ? 700 : 400 }}>{`${x.point} ${x.lw}`}</span>
            <span style={{ position: 'relative', flex: 1, height: 8 }}>
              <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: X(x.pct), background: k === 0 ? 'currentColor' : 'rgba(127,127,127,0.45)', outline: k === 0 ? '1px solid currentColor' : undefined }} />
              {(['A', 'B', 'C'] as const).map((g) => { const v = lim(g); return v == null ? null : <span key={g} title={`${g} ${v} %`} style={{ position: 'absolute', left: X(v), top: -2, bottom: -2, borderLeft: '1px dashed rgba(127,127,127,0.8)' }} />; })}
            </span>
            <span style={{ width: 52, textAlign: 'right' }}>{`${x.pct.toFixed(1)} %`}</span>
          </div>))}
      </div>
    </div>);
}

/** F2 · F4 · F5: the first 20 layers of the decisive camera — the Datum's quality, the grades with another reference
 *  (표준 Datum | 21~40층 | 추세 절편) and the point cloud. Diagnostic; the judgement is always the standard Datum. */
function DatumBox({ r, flow }: { r: MarginCause; flow: BarContext['datum'] }) {
  const q = r.datum_quality;
  const rb = r.rebase!, wd = useWinWords();
  const pills = [['std', wd('baro.g14.dStd', {}, '표준 Datum'), rebaseStd(rb)], ['mid', wd('baro.g14.dMid', {}, '21 ~ 40 층'), rb.mid], ['trend', wd('baro.g14.dTrend', {}, '추세 절편'), rb.trend]] as const;
  const cell = (x: { status?: string; note?: string; final_grade?: string | null; final_margin?: number | null }) =>
    x.status === 'no_layers' ? <span className="muted">{x.note}</span>
      : <><b style={{ color: gradeColor((x.final_grade ?? null) as 'A' | null) }}>{x.final_grade ?? '–'}</b> · {fmt(x.final_margin ?? null, 1)} %</>;
  return (
    <div className="small datum-box" data-testid="cause-datum">
      <div className="row" style={{ gap: 6 }}>
        <span className="muted">초기 20층 진단 — 결정 카메라 {r.decisive.point}·{r.decisive.lw}</span>
        <span className="chip" data-testid="diag-note">{DIAG_NOTE}</span>
      </div>
      <div className="row" data-testid="rebase-pills" style={{ gap: 6, flexWrap: 'wrap', margin: '4px 0' }}>{/* (rc10 #39 · U-187: the three bases' final grades side by side — the table behind '자세히') */}
        {pills.map(([k, label, x]) => { const g = x?.status === 'no_layers' ? null : x?.final_grade ?? null;
          return <span key={k} data-testid="rebase-pill" data-base={k} data-grade={g ?? ''} data-margin={g == null ? '' : x?.final_margin ?? ''} title={x?.status === 'no_layers' ? x.note : undefined}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: '1px solid var(--stroke-2, rgba(127,127,127,0.4))', borderRadius: 14, padding: '2px 4px 2px 10px', whiteSpace: 'nowrap' }}>
            <span className="muted">{label}</span>
            <b style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 22, height: 20, borderRadius: 10, padding: '0 6px', color: '#fff', background: g ? gradeColor(g as 'A') : 'var(--stroke-2, #8A93A0)' }}>{g ?? '–'}</b>
            {g != null && <span>{fmt(x?.final_margin ?? null, 1)} %</span>}</span>; })}
      </div>
      <details data-testid="rebase-more"><summary className="muted" style={{ cursor: 'pointer' }}>{wd('baro.rb.more', {}, '자세히 — 수의 표')}</summary>
        <table className="mini" data-testid="rebase">
          <thead><tr><th>기준</th><th>표준 Datum</th><th>21~40층</th><th>추세 절편</th></tr></thead>
          <tbody><tr><td>최종 등급 · MARGIN</td><td>{cell(rebaseStd(rb) ?? {})}</td><td>{cell(rb.mid)}</td><td>{cell(rb.trend)}</td></tr></tbody>
        </table>
      </details>
      {q && q.status === 'ok' && (
        <div data-testid="datum-quality">
          σ 홀 {fmt(q.sd_odd_um ?? null, 2)} · 짝 {fmt(q.sd_even_um ?? null, 2)} µm · 초기 기울기 {fmt(q.slope_um_per_100 ?? null, 1)} µm/100층
          {' '}· 홀짝 차 {fmt(q.parity_diff_um ?? null, 2)} µm · 배율 폭 {fmt(q.scale_span_um ?? null, 2)} µm
          {' '}· Datum 불확도 σ/√10 {fmt(q.datum_se_um ?? null, 2)} µm{q.datum_se_pp != null ? ` (마진 ${fmt(q.datum_se_pp, 2)} %p)` : ''}
        </div>
      )}
      {flow && <DatumFlow f={flow} />}
      {r.datum_bias && (
        <div className="muted">기준 치우침 (Datum bias) {fmt(r.datum_bias.bias_um, 2)} µm [{fmt(r.datum_bias.ci95[0], 2)}, {fmt(r.datum_bias.ci95[1], 2)}]
          {r.datum_bias.pct_p != null ? ` · 마진 ${fmt(r.datum_bias.pct_p, 1)} %p` : ''}</div>
      )}
      {r.cloud && r.cloud.points.length > 0 && <Cloud c={r.cloud} />}
    </div>
  );
}

/** F5: ● odd ○ even layers 1…20 (actual FP, µm), ✕ the two Datums, ◇ the stable position (the later trend at the Datum centre). */
export function Cloud({ c, split = false }: { c: NonNullable<MarginCause['cloud']>; split?: boolean }) {
  if (split) return <CloudSplit c={c} />;
  const S = 60;
  const xs = [...c.points.map((p) => p.x), ...[c.datum.odd, c.datum.even, c.stable].flatMap((v) => (v ? [v[0]] : []))];
  const ys = [...c.points.map((p) => p.y), ...[c.datum.odd, c.datum.even, c.stable].flatMap((v) => (v ? [v[1]] : []))];
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const span = Math.max(0.5, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
  const X = (v: number) => ((v - cx) / span) * S * 0.9, Y = (v: number) => -((v - cy) / span) * S * 0.9;
  return (
    <svg width={2 * S + 90} height={2 * S + 12} viewBox={`${-S - 4} ${-S - 4} ${2 * S + 90} ${2 * S + 12}`} data-testid="datum-cloud" role="img"
      aria-label="초기 20층 점 구름 — ●홀 ○짝, ✕ Datum, ◇ 안정 위치">
      <rect x={-S} y={-S} width={2 * S} height={2 * S} fill="none" stroke="var(--line)" />
      {c.points.map((p) => (
        <circle key={p.layer} cx={X(p.x)} cy={Y(p.y)} r={2.5} fill={p.odd ? 'var(--text-1, #1C1F24)' : 'none'} stroke="var(--text-1, #1C1F24)" data-testid="cloud-pt" data-odd={p.odd ? 1 : 0}>
          <title>{`층 ${p.layer} (${p.odd ? '홀' : '짝'}) (${fmt(p.x, 2)}, ${fmt(p.y, 2)}) µm`}</title>
        </circle>
      ))}
      {([['odd', c.datum.odd], ['even', c.datum.even]] as const).map(([k, v]) => v && (
        <text key={k} x={X(v[0])} y={Y(v[1]) + 4} fontSize={12} textAnchor="middle" fill="#D9480F" data-testid="cloud-datum">✕<title>{`${k === 'odd' ? '홀' : '짝'} Datum`}</title></text>
      ))}
      {c.stable && <text x={X(c.stable[0])} y={Y(c.stable[1]) + 4} fontSize={12} textAnchor="middle" fill="#1F5FBF" data-testid="cloud-stable">◇<title>안정 위치(21층 이후 추세의 역연장)</title></text>}
      {!c.points.length && <text x={0} y={4} fontSize={12} textAnchor="middle" fill="var(--muted)" data-testid="cloud-none">층 점 없음</text>}
      <text x={S + 6} y={-S + 10} fontSize={12} fill="var(--muted)">● 홀 ○ 짝</text>
      <text x={S + 6} y={-S + 22} fontSize={12} fill="#D9480F">✕ Datum</text>
      <text x={S + 6} y={-S + 34} fontSize={12} fill="#1F5FBF">◇ 안정 위치</text>
    </svg>
  );
}

/** 검토 S8-12 G-3 (판 14): the odd and the even layers each sit tight round their own Datum while the two Datums are far apart — on one
 *  scale every point hides under its ✕. Two boxes, each centred on its Datum, on one scale (the farthest point from its Datum) ·
 *  under them the distance between the two Datums. */
function CloudSplit({ c }: { c: NonNullable<MarginCause['cloud']> }) {
  const S = 46, G = 16;
  const mean = (ps: { x: number; y: number }[]) => (ps.length ? [ps.reduce((a, p) => a + p.x, 0) / ps.length, ps.reduce((a, p) => a + p.y, 0) / ps.length] as [number, number] : [0, 0] as [number, number]);
  const sides = ([[true, c.datum.odd, '홀'], [false, c.datum.even, '짝']] as const).map(([odd, d, word]) => { const ps = c.points.filter((p) => !!p.odd === odd); return { odd, word, ps, ctr: d ?? mean(ps), has: !!d }; });
  const span = Math.max(0.2, ...sides.flatMap((q) => q.ps.flatMap((p) => [Math.abs(p.x - q.ctr[0]), Math.abs(p.y - q.ctr[1])]))) * 1.15;
  const gap = c.datum.odd && c.datum.even ? Math.hypot(c.datum.odd[0] - c.datum.even[0], c.datum.odd[1] - c.datum.even[1]) : null;
  const W = 4 * S + G + 8, H = 2 * S + 48;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} data-testid="datum-cloud" data-split={1} data-span={span} role="img" aria-label="초기 20층 점 — 홀 · 짝 따로, 각 Datum 을 가운데로">
      {sides.map((q, i) => { const ox = 4 + i * (2 * S + G) + S, oy = S + 4, X = (v: number) => ox + ((v - q.ctr[0]) / span) * S, Y = (v: number) => oy - ((v - q.ctr[1]) / span) * S;
        return <g key={q.word} data-testid="cloud-side" data-odd={q.odd ? 1 : 0}>
          <rect x={ox - S} y={oy - S} width={2 * S} height={2 * S} fill="none" stroke="var(--line, var(--stroke-1))" />
          {q.ps.map((p) => <circle key={p.layer} cx={X(p.x)} cy={Y(p.y)} r={2.8} fill={p.odd ? 'var(--text-1, #1C1F24)' : 'none'} stroke="var(--text-1, #1C1F24)" strokeWidth={1.2} data-testid="cloud-pt" data-odd={p.odd ? 1 : 0}>
            <title>{`층 ${p.layer} (${q.word}) (${fmt(p.x, 2)}, ${fmt(p.y, 2)}) µm`}</title></circle>)}
          {q.has && <text x={ox} y={oy + 4} fontSize={12} fontWeight={700} textAnchor="middle" fill="#D9480F" data-testid="cloud-datum">✕<title>{`${q.word} Datum`}</title></text>}
          <text x={ox} y={oy + S + 14} fontSize={12} textAnchor="middle" fill="var(--muted, var(--text-2))">{q.word} {q.ps.length}</text>
        </g>; })}
      <text x={W / 2} y={H - 16} fontSize={12} textAnchor="middle" fill="var(--muted, var(--text-2))" data-testid="cloud-scale">{`칸 반 = ${fmt(span, 2)} µm`}</text>
      {gap != null && <text x={W / 2} y={H - 2} fontSize={12} textAnchor="middle" fill="var(--muted, var(--text-2))" data-testid="cloud-gap">{`홀 ↔ 짝 Datum ${gap.toLocaleString(undefined, { maximumFractionDigits: 1 })} µm`}</text>}
      {!c.points.length && <text x={W / 2} y={S + 8} fontSize={12} textAnchor="middle" fill="var(--muted)" data-testid="cloud-none">층 점 없음</text>}
    </svg>);
}

/** A11: the three groups first (형상·추세 / 층별 흔들림 / 초기), each opening into its factors. */
const LEVEL_WORD: Record<string, string> = { eq: '설비 공통', roll: '이 롤만', bar: '이 bar 만' }; // (R2's chip — a mark, not a verdict)

export function Waterfall({ r, levels = {}, focus, onFactor, span, testid = 'cause-waterfall', ghost, drop, onDrop, openFirst, rateNote }: { r: MarginCause; levels?: Record<string, FactorLevel>; focus: string | null; onFactor: (col: string) => void; span?: [number, number]; testid?: string; ghost?: { r: MarginCause; drop: string[] };
  /** 검토 S8-9a Q-3: a check before each row's name — the 만약 section's value (a 2판 window) */ drop?: string[]; onDrop?: (key: string) => void;
  /** 검토 S8-12 G-4 · G-6 (판 14): the groups open at first (the main factor's) · a note after the decisive rate */ openFirst?: string[]; rateNote?: string }) {
  const [open, setOpen] = useState<string[]>(openFirst ?? []);
  // (6단계 걸음 12 — S6-4 §4: a 2판 window gives the values their own column right of the bars — they lay over the bars; rc8's 320 px as it was)
  const hosted = useWinHosted();
  // (검토 S7-56b §1-5 · B5 · B7: in a 2판 window the chart takes the window's width and ≥ 45 % of its height — rows taller, words 12 ~ 14 px;
  //  rc8's own size in the old frame)
  const box = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current; if (!hosted || !el) return undefined;
    const win = el.closest('.core-win-body') as HTMLElement | null ?? el.parentElement;
    const ro = new ResizeObserver(() => setFit({ w: el.clientWidth, h: win?.clientHeight ?? 600 }));
    ro.observe(el); if (win) ro.observe(win);
    return () => ro.disconnect();
  }, [hosted]);
  const W = hosted ? Math.max(560, fit?.w ?? 560) : W0, VAL = hosted ? 150 : 0, LB = hosted ? 170 : LABEL;
  const FS = hosted ? 14 : 10, FS2 = hosted ? 12 : 9;
  const big = (p: number | null) => p != null && Math.abs(p) >= 0.05;
  const groups = (r.groups ?? []).filter((g) => big(g.pct_p)).sort((a, b) => (b.pct_p ?? 0) - (a.pct_p ?? 0));
  // a: where the row's step starts. An open group's factors walk its step below it; the next group starts at its end.
  type Row = { kind: 'group' | 'factor'; key: string; name: string; um: number; share: number; pct: number; a: number; column?: string; open?: boolean; ghost?: boolean; group?: string };
  const rows: Row[] = [];
  let at = 100;
  for (const g of groups) {
    const isOpen = open.includes(g.key);
    rows.push({ kind: 'group', key: g.key, name: g.name, um: g.um, share: g.share, pct: g.pct_p ?? 0, a: at, open: isOpen });
    if (isOpen) {
      let fa = at;
      r.factors.filter((f) => f.group === g.key && big(f.pct_p)).sort((a, b) => (b.pct_p ?? 0) - (a.pct_p ?? 0)).forEach((f) => {
        rows.push({ kind: 'factor', key: f.key, name: f.name, um: f.um, share: f.share, pct: f.pct_p ?? 0, a: fa, column: f.column, group: g.key });
        fa -= f.pct_p ?? 0;
      });
    }
    at -= g.pct_p ?? 0;
  }
  // (7-나 §4-2: '개선 뒤' — a group taken out shown where it was, an empty dashed bar from the design margin: what was taken)
  if (ghost) for (const g of (ghost.r.groups ?? []).filter((x) => big(x.pct_p) && (ghost.drop.includes(x.key) || x.factors.every((f) => ghost.drop.includes(f))))) {
    rows.push({ kind: 'group', key: `ghost-${g.key}`, name: `${g.name} — 뺌`, um: g.um, share: g.share, pct: g.pct_p ?? 0, a: 100, ghost: true });
  }
  const lims = Object.entries(r.limits).filter(([, v]) => v != null) as [string, number][];
  const used = groups.reduce((s, g) => s + Math.max(0, g.pct_p ?? 0), 0);
  const lo = span ? span[0] : Math.min(r.rate, ...lims.map(([, v]) => v), 100 - used) - 2;
  const hi = span ? span[1] : 100 + Math.max(0, ...groups.map((g) => -(g.pct_p ?? 0))) + 1; // (7-나 §4-2: '개선 뒤' on the same scale as now)
  const RW = hosted && fit ? Math.max(ROW, Math.min(80, Math.ceil((fit.h * 0.45 - 14) / (rows.length + 2)))) : ROW;
  // (2판: bars at most 28 px and words in the middle of their row — rc8's positions as they were in the old frame)
  const BH = hosted ? Math.min(RW - 6, 28) : RW - 6, EH = hosted ? Math.min(RW - 8, 26) : RW - 8;
  const TY = (y0: number) => (hosted ? y0 + RW / 2 + 5 : y0 + RW - 5);
  const EY = (y0: number) => (hosted ? y0 + (RW - EH) / 2 : y0 + 4);
  const x = (v: number) => LB + ((v - lo) / (hi - lo)) * (W - LB - 4 - VAL);
  const H = (rows.length + 2) * RW + 14;
  const toggle = (k: string) => setOpen((o) => (o.includes(k) ? o.filter((q) => q !== k) : [...o, k]));
  return (
    <div ref={box} style={hosted ? { width: '100%' } : undefined}><svg width={W} height={H} className="waterfall" data-testid={testid} role="img" aria-label="요인 폭포 — 100 %에서 결정 점의 마진율까지">
      {lims.map(([g, v]) => (
        <g key={g}>
          <line x1={x(v)} x2={x(v)} y1={0} y2={H - 12} stroke={gradeColor(g as 'A')} strokeDasharray="3 2" />
          <text x={x(v) + 2} y={H - 2} fontSize={FS2} fill="var(--muted)">{g} {v}</text>
        </g>
      ))}
      <text x={0} y={TY(0)} fontSize={FS}>설계 마진</text>
      <rect x={x(lo)} y={EY(0)} width={x(100) - x(lo)} height={EH} fill="#C8CDD3" />
      {rows.map((f, i) => {
        const a = f.a, b = f.a - f.pct;
        const y = (i + 1) * RW;
        const gave = f.pct < 0;
        const on = f.kind === 'factor' && focus === f.column;
        // narrow rows (A12): a group by its full name, a factor by its English short name (the tooltip has "한글 (English)")
        const label = f.kind === 'group' ? `${f.open ? '▾' : '▸'} ${f.name}` : Lshort(f.key);
        const click = () => (f.ghost ? undefined : f.kind === 'group' ? toggle(f.key) : onFactor(f.column!));
        if (f.ghost) return (
          <g key={f.key} data-testid="cause-group-dropped" data-key={f.key.slice(6)}>
            <text x={0} y={TY(y)} fontSize={FS} fill="var(--muted)">{f.name}</text>
            <rect x={x(Math.min(a, b))} y={hosted ? y + (RW - BH) / 2 : y + 3} width={Math.max(1, Math.abs(x(a) - x(b)))} height={BH} fill="none" stroke="currentColor" strokeOpacity={0.6} strokeDasharray="4 3" />
            <text x={W - 2} y={TY(y)} fontSize={FS2} textAnchor="end" fill="var(--muted)">{`뺌 — 지금 ${fmt(f.um, 1)} µm · ${fmt(Math.abs(f.pct), 1)} %p`}</text>
          </g>);
        return (
          <g key={f.key} data-testid={f.kind === 'group' ? 'cause-group' : 'cause-factor'} data-key={f.key} data-name={f.name}
            data-col={f.column} data-open={f.kind === 'group' ? (f.open ? 1 : 0) : undefined} style={{ cursor: 'pointer' }} onClick={click}>
            {onDrop && drop && (() => { const ck = drop.includes(f.key) || (!!f.group && drop.includes(f.group)), dis = !!f.group && drop.includes(f.group), cy = TY(y) - FS + 2, cx = f.kind === 'factor' ? 8 : 0;
              return <g data-testid="wf-check" data-key={f.key} data-on={ck ? 1 : 0} style={{ cursor: dis ? 'default' : 'pointer' }} onClick={(e) => { e.stopPropagation(); if (!dis) onDrop(f.key); }}>
                <rect x={cx} y={cy} width={14} height={14} rx={2} fill={ck ? 'var(--accent)' : 'none'} stroke="currentColor" strokeOpacity={dis ? 0.3 : 0.8} />
                {ck && <path d={`M${cx + 3} ${cy + 7} l3 3 l5 -6`} fill="none" stroke="#fff" strokeWidth={2} />}
                <rect x={cx - 6} y={cy - 7} width={26} height={28} fill="transparent" /><title>만약 — 이 요인을 빼 봄</title></g>; })()}
            <text x={(f.kind === 'factor' ? 8 : 0) + (onDrop && drop ? 20 : 0)} y={TY(y)} fontSize={f.kind === 'group' ? FS : FS2} fontWeight={on || f.kind === 'group' ? 700 : 400}>{label}</text>
            <rect x={x(Math.min(a, b))} y={hosted ? y + (RW - BH) / 2 : y + 3} width={Math.max(1, Math.abs(x(a) - x(b)))} height={BH}
              fill={gave ? '#2E7D32' : '#D9480F'} opacity={f.kind === 'group' ? (f.open ? 0.35 : 0.85) : on ? 1 : 0.7} stroke={on ? '#1C1F24' : 'none'} />
            <title>{`${f.kind === 'factor' ? Ltip(f.key) : f.name}: ${fmt(f.um, 2)} µm · ${gave ? '되돌림 ' : ''}${fmt(Math.abs(f.pct), 1)} %p · 변위의 ${fmt(f.share * 100, 0)} %${f.kind === 'group' ? ' — 눌러 세부 요인 펼치기' : ''}`}</title>
            {f.kind === 'factor' && levels[f.key]?.eqm != null && (() => { const L = levels[f.key]; const yy = hosted ? y + (RW - BH) / 2 : y + 3; // (R2: the equipment's usual — a tick and its 25 ~ 75 %)
              return <g data-testid="cause-factor-usual" data-eqm={L.eqm}>{L.q25 != null && L.q75 != null && <rect x={x(a - L.q75)} y={yy + BH - 3} width={Math.max(1, x(a - L.q25) - x(a - L.q75))} height={3} fill="currentColor" opacity={0.25} />}
                <line x1={x(a - L.eqm!)} x2={x(a - L.eqm!)} y1={yy - 2} y2={yy + BH + 2} stroke="currentColor" strokeWidth={1.5} /><title>{`설비 × 모델의 보통 ${fmt(L.eqm!, 1)} %p (25 ~ 75 %: ${fmt(L.q25 ?? 0, 1)} ~ ${fmt(L.q75 ?? 0, 1)} · bar ${L.n_eqm}) · 이 롤 ${L.roll == null ? '—' : `${fmt(L.roll, 1)} %p`}`}</title></g>; })()}
            <text x={W - 2} y={TY(y)} fontSize={FS2} textAnchor="end" fill="var(--muted)">{fmt(f.um, 1)} µm · {gave ? '+' : '−'}{fmt(Math.abs(f.pct), 1)} %p{f.kind === 'factor' && levels[f.key]?.chip ? ` · ${LEVEL_WORD[levels[f.key].chip!]}` : ''}</text>
          </g>
        );
      })}
      <text x={0} y={TY((rows.length + 1) * RW)} fontSize={FS} fontWeight={700}>결정 점 마진율</text>
      <rect x={x(lo)} y={EY((rows.length + 1) * RW)} width={Math.max(1, x(r.rate) - x(lo))} height={EH} fill={gradeColor((r.grade ?? null) as 'A' | null)} />
      <text x={x(r.rate) + 3} y={TY((rows.length + 1) * RW)} fontSize={FS} data-testid="cause-rate">{fmt(r.rate, 1)} %{rateNote && <tspan dx={14} fill="#fbbf24" fontWeight={600} data-testid="g14-gap">{rateNote}</tspan>}</text>
    </svg></div>
  );
}

/** K3 Datum 흐름: this roll's Datum moves (|이동| against the roll's median, bar order) with this bar marked. */
function DatumFlow({ f }: { f: NonNullable<BarContext['datum']> }) {
  const v = f.translation_md.map((x, i) => (x == null || f.translation_cd[i] == null ? null : Math.hypot(x, f.translation_cd[i] as number)));
  const ok = v.filter((x): x is number => x != null);
  if (ok.length < 2) return null;
  const W = 200, H = 34, P = 4, m = Math.max(...ok) || 1;
  const xs = (i: number) => P + (i / Math.max(1, v.length - 1)) * (W - 2 * P), ys = (y: number) => H - P - (y / m) * (H - 2 * P);
  return (
    <div className="small" data-testid="datum-flow">
      롤 안 Datum 흐름 (롤 중앙값과의 거리, bar 순서) — 이 bar {f.rank != null ? `${f.rank}/${f.n}번째로 큼` : ''}
      <svg width={W} height={H} role="img" aria-label="Datum 흐름">
        <polyline points={v.map((y, i) => (y == null ? '' : `${xs(i)},${ys(y)}`)).filter(Boolean).join(' ')} fill="none" stroke="#9AA3AF" />
        {v[f.index] != null && <circle cx={xs(f.index)} cy={ys(v[f.index] as number)} r={3.5} fill="#1F5FBF" />}
      </svg>
    </div>
  );
}
