// RC6 4-1 ③ 롤 경향 탭 (docs/RC6_MULTIWINDOW.md 3, RC6_DESIGN_ROLL_TREND.md 9.2): the roll-trend analyzer's main picture
// with the bars across — on the analysis tabs' common bar axis (a bar at the same x as on the FP run chart), thin rows
// stacked as the Datum trend: per mode (이동 MD · CD, 간격 Δx · Δy, 회전 · 전단, 사다리꼴) or per camera signal a point per
// bar with its error bar (growth slope µm/100층 = the now-layer colour, start value µm = the bar-start colour, or both),
// the trend line and the change point (dashed), the bars left out grey; below, ρ at each bar boundary, the jitter and
// the parity difference, the type band and the outlier row. Click = that bar, drag = a bar range (the state line),
// double click = ④, the zoom key + wheel = the shared zoom. GET /equipments/{eq}/roll-trend.
import { useCallback, useMemo, useRef, useState } from 'react';
import { type RollTrendRoll, type RtLine, type RtRow } from '../../api';
import { BarAxisHead } from '../../components/BarAxisHead';
import { LoadState } from '../../components/LoadState';
import { PositionLine } from '../../components/PositionLine';
import { AXIS_L, AXIS_R, type BarAxis } from '../../lib/barAxis';
import { barHref, fmt } from '../../lib/format';
import { keyName } from '../../lib/interaction';
import { L, Lko } from '../../lib/labels';
import { setPointer, usePointer } from '../../lib/link';
import { useAppNav } from '../../lib/nav';
import { LAYER, NONE_COLOR, WARNING_RED } from '../../lib/palette';
import { useAxisNav, useRollAxis } from '../../lib/useRollAxis';
import { useSessionState } from '../../lib/viewState';
import { condText, dropBars, setRtCond, useDiagnosis } from '../../lib/rollTrend';
import { DiagLine } from '../../components/DiagLine';
import { openAnimation } from '../../lib/animLink';
import { currentDataset } from '../../api';
import { useUI } from '../../store';

const MODE_ROWS = ['Tx', 'Ty', 'Sx', 'Sy', 'rot', 'shear', 'Kx', 'Ky'];
const ROW_H = 46;
type Value = 'g' | 'd' | 'both';
type Pt = { uid: string; v: number | null; se: number | null; used: boolean };
type Ln = { a: string; b: string; y0: number; y1: number };
type Cp = { at: string; before: number; after: number; from: string; to: string };
const OUT_MARK: Record<string, string> = { start: '▲', slope: '◆', shape: '●', jitter: '■' };
const OUT_NAME: Record<string, string> = { start: '시작값', slope: '기울기', shape: '모양', jitter: '흔들림' };

/** The chosen rolls' bars in the axis order, each with its roll's series index. */
function flat(rolls: RollTrendRoll[]) {
  const out: { uid: string; label: string; r: number; i: number }[] = [];
  rolls.forEach((ro, r) => ro.series?.uids.forEach((u, i) => out.push({ uid: u, label: ro.series!.labels[i], r, i })));
  return out;
}

export function RollTrend({ eq, product, rolls, selUid, onBar }: {
  eq: string; product: string | null; rolls: string[]; selUid?: string | null; onBar?: (uid: string) => void;
}) {
  const { d, err, retry, cond, outliers, diag } = useDiagnosis(eq, product, rolls);
  const focus = useUI((s) => s.rtFocus);
  const nav = useAppNav();
  const onlyOut = cond.out === 'only';
  const { axis, box } = useRollAxis(eq, product, rolls);
  const [view, setView] = useSessionState<'modes' | 'cams'>('roll', 'rt.view', 'modes');
  const [value, setValue] = useSessionState<Value>('roll', 'rt.value', 'g');
  const [show, setShow] = useSessionState<Record<string, boolean>>('roll', 'rt.show', { line: true, cp: true, err: true });
  const [span, setSpan] = useState<[string, string] | null>(null);
  const bars = useMemo(() => (d ? flat(d.rolls) : []), [d]);
  if (!rolls.length) return <div className="empty small">③ 매트릭스에서 롤을 고르세요</div>;
  if (!d || !axis) return <div ref={box}><LoadState err={err} onRetry={retry} label="롤 경향을 계산하는 중… (롤마다 처음 한 번 1~3초)" compact /></div>;
  const names = view === 'modes' ? MODE_ROWS : Object.keys(d.rolls.find((r) => r.series)?.series?.cams ?? {});
  const rowOf = (ro: RollTrendRoll, k: string): RtRow | undefined => (view === 'modes' ? ro.series?.rows[k] : ro.series?.cams[k]);
  const pts = (k: string, key: 'g' | 'd'): Pt[] => bars.map((b) => {
    const s = d.rolls[b.r].series!, row = rowOf(d.rolls[b.r], k);
    return { uid: b.uid, v: onlyOut && !outliers.has(b.uid) ? null : row?.[key][b.i] ?? null, se: key === 'g' ? row?.se[b.i] ?? null : null, used: s.used[b.i] };
  });
  const lines = (k: string, key: 'g' | 'd'): { ln: Ln[]; cp: Cp[] } => {
    const ln: Ln[] = [], cp: Cp[] = [];
    d.rolls.forEach((ro) => {
      const s = ro.series, l: RtLine | undefined = rowOf(ro, k)?.[key === 'g' ? 'g_line' : 'd_line'];
      if (!s || !l) return;
      if (l.line) ln.push({ a: s.uids[l.line.from], b: s.uids[l.line.to], y0: l.line.y0, y1: l.line.y1 });
      if (l.cp) cp.push({ at: s.uids[l.cp.at], before: l.cp.before, after: l.cp.after, from: s.uids[0], to: s.uids[s.uids.length - 1] });
    });
    return { ln, cp };
  };
  const name = (k: string) => (view === 'modes' ? Lko(`rtmode_${k}`) : k);
  const lab = (u: string) => bars.find((b) => b.uid === u)?.label ?? u;
  const spanUids = (s: [string, string]) => { const a = bars.findIndex((b) => b.uid === s[0]), e = bars.findIndex((b) => b.uid === s[1]); return a < 0 || e < 0 ? [] : bars.slice(Math.min(a, e), Math.max(a, e) + 1).map((b) => b.uid); };
  const misc = (key: 'rho' | 'jitter' | 'parity'): Pt[] => bars.map((b) => ({ uid: b.uid, v: onlyOut && !outliers.has(b.uid) ? null : d.rolls[b.r].series![key][b.i] ?? null, se: null, used: d.rolls[b.r].series!.used[b.i] }));
  const found = d.rolls.flatMap((ro) => ro.findings.filter((f) => f.show).map((f) => ({ ...f, roll: ro.roll })));
  return (
    <div className="roll-trend" data-testid="roll-trend" data-bars={bars.length} data-view={view} data-value={value} ref={box}>
      <DiagLine diag={diag} outliers={[...outliers]} testid="rt-diag" />
      <PositionLine eq={eq} product={product} rolls={rolls} testid="rt-position" />
      <div className="small chain-conclusion" data-testid="rt-found">  {/* (4-5 makes this the 진단 줄; here what was found, per roll) */}
        {d.rolls.map((ro) => (
          <span key={ro.roll} style={{ marginRight: 10 }} data-testid="rt-found-roll">
            <b>{ro.roll}</b>: {(ro.series?.uids.length ?? 0) > 0 && !(ro.series?.used ?? []).some(Boolean) ? ' 분석 조건 밖 — 이 롤의 bar 는 모두 뺌' : !ro.enough ? `판정 못 함 — ${ro.why ?? ''}` : ro.findings.some((f) => f.show)
              ? ro.findings.filter((f) => f.show).map((f) => <span key={f.id} className="chip" title={L(`case_${f.id}`)} data-testid={`rt-case-${f.id}`} style={{ marginLeft: 4 }}>{f.id} {Lko(`case_${f.id}`)}</span>)
              : ro.none ? ' 경향 없음' : ' 섞임 — 유형 없음'}
            {ro.enough && (ro.not_judged?.length ?? 0) > 0 && <span className="muted" data-testid="rt-not-judged" title={(ro.not_judged ?? []).map((k) => `${k} ${Lko(`case_${k}`)}`).join(' · ')}>
              {' '}· bar {ro.n_bars}개 — 롤 방향 유형 {ro.not_judged?.length}개는 판정하지 않음 (bar 가 더 필요 — 없다는 뜻이 아님)</span>}
          </span>))}
      </div>
      <div className="row small chart-tools" style={{ gap: 8, flexWrap: 'wrap' }} data-testid="rt-tools">
        <span className="seg" role="group" aria-label="줄">
          <button type="button" className={view === 'cams' ? 'on' : ''} data-testid="rt-view-cams" onClick={() => setView('cams')}>카메라별</button>
          <button type="button" className={view === 'modes' ? 'on' : ''} data-testid="rt-view-modes" onClick={() => setView('modes')}>모드별</button>
        </span>
        <span className="seg" role="group" aria-label="보는 값">
          {([['g', '성장 기울기'], ['d', '시작값'], ['both', '둘 다']] as [Value, string][]).map(([k, l]) => (
            <button key={k} type="button" className={value === k ? 'on' : ''} data-testid={`rt-value-${k}`} onClick={() => setValue(k)}>{l}</button>))}
        </span>
        <span className="seg" role="group" aria-label="이상 bar" title="이상 bar: 포함 = 그대로 분석 · 제외 = 빼고 다시 분석(모든 창) · 이상만 = 이상 bar 만 보기">
          {([['in', '이상 bar 포함'], ['out', '제외'], ['only', '이상만']] as const).map(([k, l]) => (
            <button key={k} type="button" className={cond.out === k ? 'on' : ''} data-testid={`rt-out-${k}`} onClick={() => setRtCond({ out: k })}>{l}</button>))}
        </span>
        <details className="menu-details" data-testid="rt-show">
          <summary className="btn sm">표시 ▾</summary>
          <div className="menu-pop">
            {([['line', '추세선'], ['cp', '변화점'], ['err', '오차 막대']] as const).map(([k, l]) => (
              <label key={k} className="row" style={{ gap: 4 }}><input type="checkbox" data-testid={`rt-show-${k}`} checked={show[k] !== false} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />{l}</label>))}
          </div>
        </details>
        <span className="muted" data-testid="rt-hint">휠 = 페이지 · {keyName()}+휠 = 확대 · 끌기 = bar 범위 · Shift+끌기 = 이동 · 클릭 = 선택 · 두 번 클릭 = ④</span>
      </div>
      <div className="row small chart-sel" style={{ minHeight: 30 }} data-testid="rt-state">  {/* the state line (no balloon); its room kept */}
        {span && (<span className="row" style={{ gap: 6 }} data-testid="rt-span">선택: <b>{lab(span[0])} ~ {lab(span[1])}</b>
          <button type="button" className="btn sm" data-testid="rt-span-only" onClick={() => { setRtCond({ only: spanUids(span), drop: [] }); setSpan(null); }}>{Lko('menu_rt_only')}</button>
          <button type="button" className="btn sm" data-testid="rt-span-drop" onClick={() => { dropBars(spanUids(span)); setSpan(null); }}>{Lko('menu_rt_drop')}</button>
          <button type="button" className="btn sm" data-testid="rt-span-bar" onClick={() => nav(barHref(span[0]))}>Bar 보기에서 열기</button>
          <button type="button" className="btn sm" data-testid="rt-span-anim" title="고른 bar 들을 애니메이션으로 재생 (새 창 — RC6_ANIMATION 8)"
            onClick={() => { const s = spanUids(span), a = bars.find((b) => b.uid === s[0]), z = bars.find((b) => b.uid === s[s.length - 1]); if (a && z) openAnimation({ eq, product, rolls, sel: null, dataset: currentDataset() }, { from: [a.uid, 1], to: [z.uid, 100000] }); }}>애니메이션 보기 (이 구간)</button>
          <button type="button" className="btn sm" data-testid="rt-span-cause" title="이 구간의 bar 만으로 원인 분석 (⑤ — 분석 조건을 넘겨줌)"
            onClick={() => { const s = spanUids(span), rs = [...new Set(bars.filter((b) => s.includes(b.uid)).map((b) => d!.rolls[b.r].roll))]; setRtCond({ only: s, drop: [] }); setSpan(null);
              nav(`/cause?eq=${encodeURIComponent(eq)}&rolls=${encodeURIComponent(rs.join(','))}`); }}>이 구간의 원인 분석</button>
          <button type="button" className="btn sm" aria-label="선택 해제" onClick={() => setSpan(null)}>해제</button></span>)}
        {condText(cond, lab, outliers.size) && <span className="chip accent row" style={{ gap: 4 }} data-testid="rt-cond">분석 조건: {condText(cond, lab, outliers.size)}
          <button type="button" className="btn sm" data-testid="rt-cond-reset" onClick={() => setRtCond({ out: 'in', only: null, drop: [] })}>모든 bar 로</button></span>}
      </div>
      <div className="small panel-title">
        {value === 'd' ? '시작값 (µm, 롤 중앙값 기준)' : value === 'g' ? '성장 기울기 (µm/100층)' : '성장 기울기 (µm/100층, 진한 점) · 시작값 (µm, 옅은 점)'} — bar 순서, 점 = bar 하나, 막대 = ±2 오차</div>
      <BarAxisHead axis={axis} selUid={selUid} testid="rt-head" />
      <div className="rt-rows" data-testid="rt-rows">
        {names.map((k) => {
          const g = value !== 'd' ? { p: pts(k, 'g'), ...lines(k, 'g') } : null, s = value !== 'g' ? { p: pts(k, 'd'), ...lines(k, 'd') } : null;
          return <Row key={`${view}-${k}`} testid={`rt-row-${k.replace(' ', '')}`} label={name(k)} axis={axis} sel={selUid ?? null} show={show} onPick={onBar} onSpan={(a, b) => setSpan([a, b])} span={span} focus={focus?.bars}
            main={g ?? s!} second={g && s ? s : null} unit={value === 'd' ? 'µm' : 'µm/100층'} color={value === 'd' ? LAYER.barStart : LAYER.now} />;
        })}
        <Row testid="rt-row-rho" label="되돌아감" axis={axis} sel={selUid ?? null} show={{}} onPick={onBar} onSpan={(a, b) => setSpan([a, b])} span={span} focus={focus?.bars}
          main={{ p: misc('rho'), ln: [], cp: [] }} unit={`${Lko(`rtmode_${d.rolls[0]?.series?.main ?? 'Tx'}`)} · %`} color="#5B6470" bars kind="rho"
          empty="계산 못 함 — bar 안에서 자란 양이 작음 (앞 bar 가 자라야 다음 bar 가 돌아갔는지 셈)" />
        <Row testid="rt-row-jitter" label="흔들림" axis={axis} sel={selUid ?? null} show={{}} onPick={onBar} onSpan={(a, b) => setSpan([a, b])} span={span} focus={focus?.bars}
          main={{ p: misc('jitter'), ln: [], cp: [] }} unit="µm" color="#5B6470" />
        <Row testid="rt-row-parity" label="홀짝 차 변화" axis={axis} sel={selUid ?? null} show={{}} onPick={onBar} onSpan={(a, b) => setSpan([a, b])} span={span} focus={focus?.bars}
          main={{ p: misc('parity'), ln: [], cp: [] }} unit="µm" color="#5B6470" />
        <Band d={d.rolls} bars={bars} axis={axis} sel={selUid ?? null} onPick={onBar} />
      </div>
      {found.length === 0 && d.rolls.some((r) => r.findings.some((f) => !f.show)) && <div className="small muted" data-testid="rt-none">
        찾았지만 보이지 않는 유형: {[...new Set(d.rolls.flatMap((r) => r.findings.filter((f) => !f.show).map((f) => f.id)))].join(' · ')} — 합성 검증 95 % 에 못 미쳐 이름은 붙이지 않음 (이상 bar 줄은 그대로)</div>}
    </div>
  );
}

function Row({ label, axis, main, second, unit, color, sel, show, onPick, onSpan, testid, bars: asBars = false, kind, span, empty, focus }: {
  label: string; axis: BarAxis; main: { p: Pt[]; ln: Ln[]; cp: Cp[] }; second?: { p: Pt[]; ln: Ln[]; cp: Cp[] } | null; unit: string; color: string;
  sel: string | null; show: Record<string, boolean>; onPick?: (uid: string) => void; onSpan: (a: string, b: string) => void; testid: string; bars?: boolean; kind?: string;
  span?: [string, string] | null; empty?: string; focus?: string[];
}) {
  const nav = useAppNav();
  const svgEl = useRef<SVGSVGElement | null>(null);
  const { ref: navRef } = useAxisNav(axis, 'rolltrend', () => (svgEl.current?.getBoundingClientRect().left ?? 0) + AXIS_L,
    { onPick: (u) => onPick?.(u), onOpen: (u) => nav(barHref(u)), onSpan });
  const setSvg = useCallback((el: SVGSVGElement | null) => { svgEl.current = el; navRef(el as unknown as HTMLElement | null); }, [navRef]);
  const W = AXIS_L + axis.plotW + AXIS_R, H = ROW_H;
  const cx = (u: string) => { const s = axis.slot(u); return s ? AXIS_L + (s[0] + s[1]) / 2 : -1e6; };
  const x0 = (u: string) => AXIS_L + (axis.slot(u)?.[0] ?? -1e6), x1 = (u: string) => AXIS_L + (axis.slot(u)?.[1] ?? -1e6);
  const scale = (p: Pt[]) => {
    const v = p.flatMap((q) => (q.v == null || !q.used ? [] : show.err !== false && q.se != null ? [q.v - 2 * q.se, q.v + 2 * q.se] : [q.v]));
    if (kind === 'rho') return { lo: 0, hi: 1, y: (y: number) => H - 5 - Math.max(0, Math.min(1, y)) * (H - 10) };
    // the usual bars fill the row (5–95 %, widened by a quarter, 0 kept in view); a far bar sits on the edge, hollow
    const s = [...v].sort((a, b) => a - b), q = (f: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(f * (s.length - 1))))];
    const a = s.length ? q(0.05) : -1, b = s.length ? q(0.95) : 1, w = (b - a) * 0.25 || Math.abs(a) * 0.1 || 0.5;
    const lo = Math.min(0, Math.max(s[0] ?? -1, a - w)), hi = Math.max(0, Math.min(s[s.length - 1] ?? 1, b + w)) + (b - a === 0 && a === 0 ? 0.5 : 0);
    return { lo, hi, y: (y: number) => H - 5 - ((Math.max(lo, Math.min(hi, y)) - lo) / (hi - lo)) * (H - 10) };
  };
  const A = scale(main.p), B = second ? scale(second.p) : null;
  const far = (S: typeof A, v: number) => v < S.lo || v > S.hi;
  const vis = (u: string) => cx(u) >= AXIS_L - 0.5 && cx(u) <= W - AXIS_R + 0.5;
  const draw = (set: { p: Pt[]; ln: Ln[]; cp: Cp[] }, S: typeof A, c: string, faint: boolean) => (<g data-set={faint ? 'second' : 'main'}>
    {show.line !== false && set.ln.map((l, j) => <line key={`l${j}`} x1={cx(l.a)} x2={cx(l.b)} y1={S.y(l.y0)} y2={S.y(l.y1)} stroke={c} strokeWidth={1} opacity={0.6} data-testid="rt-trend" />)}
    {show.cp !== false && set.cp.map((p, j) => (<g key={`c${j}`} data-testid="rt-cp">
      <line x1={x0(p.at)} x2={x0(p.at)} y1={2} y2={H - 2} stroke="#1C1F24" strokeDasharray="3 2" />
      <line x1={x0(p.from)} x2={x0(p.at)} y1={S.y(p.before)} y2={S.y(p.before)} stroke={c} strokeDasharray="2 2" opacity={0.7} />
      <line x1={x0(p.at)} x2={x1(p.to)} y1={S.y(p.after)} y2={S.y(p.after)} stroke={c} strokeDasharray="2 2" opacity={0.7} /></g>))}
    {set.p.map((q) => (q.v == null || !vis(q.uid) ? null : asBars ? (
      <rect key={q.uid} x={cx(q.uid) - 2} width={4} y={S.y(q.v)} height={Math.max(0.5, S.y(0) - S.y(q.v))} fill={q.used ? c : NONE_COLOR} data-testid="rt-pt" data-uid={q.uid}>
        <title>{`${Math.round(q.v * 100)} % — 앞 bar 에서 자란 만큼 다음 bar 가 처음으로 돌아갔나`}</title></rect>
    ) : (<g key={q.uid}>
      {show.err !== false && q.se != null && <line x1={cx(q.uid)} x2={cx(q.uid)} y1={S.y(q.v - 2 * q.se)} y2={S.y(q.v + 2 * q.se)} stroke={q.used ? c : NONE_COLOR} opacity={faint ? 0.35 : 0.6} />}
      <circle cx={cx(q.uid)} cy={S.y(q.v)} r={q.uid === sel ? 4 : 2.5} fill={!q.used || far(S, q.v) ? '#fff' : q.uid === sel ? '#1F5FBF' : c} stroke={!q.used ? NONE_COLOR : far(S, q.v) ? c : undefined}
        opacity={faint ? 0.45 : 1} data-testid={faint ? 'rt-pt2' : 'rt-pt'} data-uid={q.uid} data-out={q.used ? undefined : 1} data-beyond={far(S, q.v) ? 1 : undefined}>
        <title>{`${fmt(q.v, 2)} ${faint ? 'µm' : unit}${q.se != null ? ` ± ${fmt(2 * q.se, 2)}` : ''}${far(S, q.v) ? ' (축 밖 — 가장자리에 표시)' : ''}${q.used ? '' : ' — 분석에서 뺀 bar'}`}</title></circle></g>)))}
  </g>);
  return (
    <svg ref={setSvg} width={W} height={H} className="datum-spark" data-testid={testid} data-cps={main.cp.length} role="img" aria-label={label}
      style={{ display: 'block', borderTop: '1px solid var(--border)', touchAction: 'none' }}
      onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), b = axis.bars[Math.floor(axis.u(e.clientX - r.left - AXIS_L))]; setPointer(b && e.clientX - r.left >= AXIS_L ? b.uid : null); }}
      onMouseLeave={() => setPointer(null)}>
      <text x={2} y={12} fontSize={10} fill="#1C1F24" fontWeight={700}>{label}</text>
      <text x={2} y={24} fontSize={9} fill="#8A93A0">{unit}</text>
      <g fontSize={8} fill="#8A93A0" textAnchor="end" data-testid="rt-axis">
        <text x={AXIS_L - 4} y={A.y(A.hi) + 3}>{kind === 'rho' ? '100 %' : fmt(A.hi, Math.abs(A.hi) < 10 ? 2 : 1)}</text>
        <text x={AXIS_L - 4} y={A.y(A.lo) + 3}>{kind === 'rho' ? '0' : fmt(A.lo, Math.abs(A.lo) < 10 ? 2 : 1)}</text>
        {B && <text x={W - 2} y={10} fontSize={8}>{`시작값 ${fmt(B.lo, 1)} ~ ${fmt(B.hi, 1)} µm`}</text>}
      </g>
      {span && axis.slot(span[0]) && axis.slot(span[1]) && <rect x={x0(span[0])} width={Math.max(1, x1(span[1]) - x0(span[0]))} y={0} height={H} fill="#1F5FBF" opacity={0.08} data-testid="rt-span-shade" />}
      {(focus ?? []).map((u) => axis.slot(u) && <rect key={`f${u}`} x={x0(u)} width={Math.max(1, x1(u) - x0(u))} y={0} height={H} fill="#DD6B20" opacity={0.12} data-testid="rt-focus" />)}
      <line x1={AXIS_L} x2={W - AXIS_R} y1={A.y(0)} y2={A.y(0)} stroke="var(--border)" />
      {empty && main.p.every((q) => q.v == null) && <text x={AXIS_L + 8} y={H / 2 + 3} fontSize={10} fill="#8A93A0" data-testid="rt-empty">{empty}</text>}
      <Hover axis={axis} H={H} />
      {B && second && draw(second, B, LAYER.barStart, true)}
      {draw(main, A, color, false)}
    </svg>
  );
}

/** The type band and the outlier row: per bar what it does (grows — the largest mode; one bar — the kinds; nothing). */
function Band({ d, bars, axis, sel, onPick }: { d: RollTrendRoll[]; bars: { uid: string; label: string; r: number; i: number }[]; axis: BarAxis; sel: string | null; onPick?: (u: string) => void }) {
  const W = AXIS_L + axis.plotW + AXIS_R;
  const nav = useAppNav();
  const box = (u: string) => axis.slot(u);
  return (
    <svg width={W} height={34} data-testid="rt-band" role="img" aria-label="유형 띠 · 이상 bar" style={{ display: 'block', borderTop: '1px solid var(--border)' }}>
      <defs><pattern id="rt-dots" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.9" fill="#fff" /></pattern></defs>
      <text x={2} y={12} fontSize={10} fill="#1C1F24" fontWeight={700}>유형 띠</text>
      <text x={2} y={29} fontSize={10} fill="#1C1F24" fontWeight={700}>이상 bar</text>
      {bars.map((b) => {
        const s = box(b.uid), c = d[b.r].series!.cell[b.i];
        if (!s || AXIS_L + s[1] < AXIS_L) return null;
        const x = AXIS_L + s[0] + 0.5, w = Math.max(1, s[1] - s[0] - 1);
        const fill = c.kind === 'grow' ? LAYER.now : c.kind === 'bar' ? WARNING_RED : '#ECEEF1';
        const tip = c.kind === 'grow' ? `${b.label} · 자람 — ${Lko(`rtmode_${c.mode}`)} ${fmt(c.E, 2)} µm` : c.kind === 'bar' ? `${b.label} · 이상 bar — ${c.what.map((k) => OUT_NAME[k] ?? k).join(' · ')}` : `${b.label} · 경향 없음`;
        return (<g key={b.uid} style={{ cursor: 'pointer' }} onClick={() => onPick?.(b.uid)} onDoubleClick={() => nav(barHref(b.uid))} data-testid="rt-cell" data-uid={b.uid} data-kind={c.kind}>
          <rect x={x} y={3} width={w} height={11} fill={fill} opacity={c.kind === 'grow' ? 0.75 : 1} stroke={b.uid === sel ? '#1F5FBF' : undefined} strokeWidth={b.uid === sel ? 2 : 0} />
          {c.kind === 'bar' && <rect x={x} y={3} width={w} height={11} fill="url(#rt-dots)" />}
          {c.kind === 'bar' && <text x={x + w / 2} y={30} fontSize={9} textAnchor="middle" fill={WARNING_RED} data-testid="rt-out">{c.what.map((k) => OUT_MARK[k] ?? '·').join('')}</text>}
          <title>{tip}</title></g>);
      })}
    </svg>
  );
}

/** The pointer's bar (MULTIWINDOW 4.1 표시 겹): only this line re-renders when the pointer moves. */
function Hover({ axis, H }: { axis: BarAxis; H: number }) {
  const hover = usePointer((p) => p.uid);
  const s = hover ? axis.slot(hover) : null;
  return s ? <line x1={AXIS_L + (s[0] + s[1]) / 2} x2={AXIS_L + (s[0] + s[1]) / 2} y1={0} y2={H} stroke="#1C1F24" strokeWidth={1} data-testid="rt-hover" /> : null;
}
