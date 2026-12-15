import { useContext } from 'react';
import { AXIS } from '../../lib/palette';
import type { BarDetail, BaselineEntry, CamSeries, MarginCause, MarginSeries } from '../../api';
import { ShapeIcon } from '../../components/ShapeIcon';
import { fmt, num, SHAPE_KO, shapeName } from '../../lib/format';
import { L, L as label } from '../../lib/labels';
import { CORNER_COLORS, cornerArms, cornerLabel, CORNERS } from '../../lib/geometry';
import type { Cumulative, Pt } from '../../lib/stats';
import { camRows, strongCols } from '../../lib/coords';
import { isOdd, oddArray } from '../../lib/parity';
import { gradeColor, gradeMeaning, layerGrade } from '../../lib/grade';
import { boxHalf, boxScale, outside, pointGrade } from '../../lib/marginBox';
import { useUI } from '../../store';
import { shownLayer } from '../../lib/layerName';
import { useWinHosted, useWinOpt } from '../../lib/winOpt';
import { useWinWords } from '../../lib/winStore';
import { BarHostContext, useBarUI, useBarSet } from '../../lib/barHost';
import { LayerSplit } from './LayerSplit';
import { openFp } from '../../lib/fpWindows';
import { appSettings } from '../../lib/appSettings';
import { overlapAreaLoss, refNote, shareWords } from '../../lib/sizeRef';

const lab = () => appSettings().labels; // t 값 3 / 2 and the practical floors (GET /settings)

// ---------------------------------------------------------------- index cards

interface CardDef {
  key: string; title: string; color: string; unit: string; value: number; sub: string; hit: boolean;
  ci?: number; // 95% CI half-width (display units), symmetric scalar indices
  ciRange?: [number, number]; // asymmetric 95% CI (profile likelihood) for vector magnitudes
  tier?: 'confirmed' | 'weak' | 'none'; // two-tier label state; 'none' → greyed out
  extra?: React.ReactNode; // (검토 S8-9a Q-2: a second number at body size under the value — the overlap's area)
}

/** Significance of an engine index: |t| > t_min, and its 95% CI half-width scaled to display units. */
function sig(f: Record<string, unknown>, key: string, scale = 1): { ci: number; significant: boolean; t: number } {
  const t = num(f, `${key}_t`);
  return { ci: 1.96 * num(f, `${key}_se`) * scale, significant: Math.abs(t) > lab().t_min, t };
}

/** A9: the %p of the design margin a shape factor (key f_tilt …) used at the bar's cause layer (none below 0.05 %p). */
function marginNote(cause: MarginCause | null | undefined, ...keys: string[]): string {
  if (!cause || cause.status !== 'ok') return '';
  const p = cause.factors.filter((f) => keys.includes(f.key)).reduce((s, f) => s + (f.pct_p ?? 0), 0);
  return Math.abs(p) < 0.05 ? '' : ` · 마진 ${fmt(Math.abs(p), 1)} %p ${p > 0 ? '사용' : '되돌림'}`;
}

/** [MARGIN·GRADE] summary card (E2): the bar's last MARGIN / GRADE (the DB's, else ours); a click opens the
 *  cause panel. DB bars only. */
export function MarginCard({ detail, onPress, words }: { detail: BarDetail; onPress?: () => void; words?: (key: string) => string }) { // (words: the 2판 detail pane's terms — it has no window host) // (onPress: a 2판 detail pane — opens the cause window instead of rc8's panel)
  const open = useUI((s) => s.causeOpen) && !onPress, ww = useWinWords(), w = (k: string, s: Record<string, string | number>, old: string) => (words ? words(k) : ww(k, s, old)); // (검토 S7-103: its words from the terms in a 2판 window — rc8's in the old frame)
  const set = useUI((s) => s.set);
  const mg = detail.margin;
  if (!mg) return null;
  const k = detail.layers.layer_idx.length - 1;
  const m = mg.margin_db[k] ?? mg.margin_calc[k];
  const g = layerGrade(detail, k).grade;
  return (
    <button type="button" className={`card margin-card${open ? ' on' : ''}`} data-testid="card-margin" aria-pressed={open}
      style={{ borderLeftColor: gradeColor(g) }} onClick={() => (onPress ? onPress() : set({ causeOpen: !open }))}
      title={w('baro.mc.tip', {}, '누르면 원인 패널 — 등급이 바뀐 층, 결정 점, 요인 폭포')}>
      <div className="k"><span>{w('baro.mc.head', {}, 'MARGIN · GRADE (마지막 층)')}</span><span className="small muted">{open ? w('baro.mc.open', {}, '원인 ▴') : w('baro.mc.closed', {}, '원인 ▾')}</span></div>
      <div className="v">{fmt(m, 1)}<span className="u">%</span> <span className="grade-pill" style={{ background: gradeColor(g) }}>{g ?? '–'}</span></div>
      {mg.no_datum && <div className="small warn-txt" data-testid="margin-no-datum" title="1~20층(Datum)이 이 데이터셋에 없음 — DB 의 MARGIN·GRADE 는 그대로, 우리 마진율·원인 분해는 계산하지 않음">
        원인 분해 불가 — 앞 시간대를 추가 로드</div>}
    </button>
  );
}

export function IndexCards({ detail, cum, head, cause, baseline = null }: {
  detail: BarDetail; cum: Cumulative; head: number | null; cause?: MarginCause | null; baseline?: Record<string, BaselineEntry> | null; // K3 평소 값
}) {
  const story = useBarUI('storyIndex'); // (6단계 설명 사슬: the group's in a 2판 window)
  const setUI = useBarSet();
  const wd = useWinWords(), hosted = useContext(BarHostContext) != null; // (검토 S8-9a Q-1: in a 2판 window the story is in the detail pane — the tip says where)
  const pressTip = hosted ? wd('baro.bi.cardPress', {}, '누르면 오른쪽 상세 창에 이 지수의 풀이') : '누르면 이 지수의 결론';
  const f = detail.features;
  const live = head != null;
  const k = head ?? 0;
  const tilt = live ? cum.tilt100[k] : num(f, 'tilt_um_per_layer') * 100;
  const bow = live ? cum.bow[k] : num(f, 'bow_um');
  const zz = live ? NaN : num(f, 'zigzag_um_per_100');
  const sp = live ? cum.scaleProfile[k] : num(f, 'scale_profile_um');
  const ov = live ? cum.overlap[k] : num(f, 'overlap_loss_um');
  const size = detail.size_mm;
  const kinds = detail.shape_kinds;
  // CI / significance are for the full bar; during the animation only the cumulative value is shown.
  const sS = sig(f, 'scale_profile_um');
  const tierOf = (...ks: string[]): CardDef['tier'] =>
    ks.some((k) => kinds.includes(k)) ? 'confirmed' : ks.some((k) => detail.weak_kinds.includes(k)) ? 'weak' : 'none';
  const st = (s: ReturnType<typeof sig>, ...ks: string[]) => (live ? {} : { ci: s.ci, tier: tierOf(...ks) });
  // vector magnitudes (Tilt, Bow): asymmetric CI, Wald χ²(2) significance, direction ± or "불확실"
  const vec = (key: string, scale: number, ...ks: string[]) =>
    live ? {} : { ciRange: [num(f, `${key}_ci95_lo`) * scale, num(f, `${key}_ci95_hi`) * scale] as [number, number], tier: tierOf(...ks) };
  const dir = (key: string) =>
    f[`${key}_uncertain`] ? '방향 불확실' : `방향 ${fmt(num(f, key), 0)}° ± ${fmt(num(f, `${key}_ci95`), num(f, `${key}_ci95`) < 1 ? 1 : 0)}°`;
  const cards: CardDef[] = [
    { key: 'tilt', title: L('tilt'), color: 'var(--c-tilt)', unit: 'µm/100층', value: tilt, ...vec('tilt_um_per_layer', 100, 'tilt'),
      sub: `${dir('tilt_dir_deg')} (0°=+MD) · W ${fmt(num(f, 'tilt_um_per_layer_wald'), 0)}${live ? '' : marginNote(cause, 'f_tilt')}`,
      hit: live ? tilt >= lab().tilt_um_per_100 : kinds.includes('tilt') },
    { key: 'bow', title: L('bow'), color: 'var(--c-bow)', unit: 'µm', value: bow, ...vec('bow_um', 1, 'bow'),
      sub: `중간층 처짐 · ${dir('bow_dir_deg')} · W ${fmt(num(f, 'bow_um_wald'), 1)}${live ? '' : marginNote(cause, 'f_bow')}`,
      hit: live ? bow >= lab().bow_um : kinds.includes('bow') },
    { key: 'zigzag', title: L('zigzag'), color: 'var(--c-zigzag)', unit: 'µm/100층', value: zz,
      ...vec('zigzag_um_per_100', 1, 'zigzag'),
      sub: live ? '애니메이션 중 미표시' : detail.mode !== 'all' ? '전체 모드에서만 계산'
        : `짝−홀 차의 층 방향 변화 · ${dir('zigzag_dir_deg')}`,
      hit: !live && kinds.includes('zigzag') },
    { key: 'scale', title: L('scale_profile'), color: 'var(--c-scale)', unit: 'µm', value: sp, ...st(sS, 'waist', 'barrel'),
      sub: `${sp < 0 ? '호리병(−)' : '배럴(+)'} · 간격 변화 Δ̄ 가운데 − 양 끝 · t ${fmt(sS.t, 1)}${refNote(sp, 'ppm', size)}${live ? '' : marginNote(cause, 'f_scale_profile')}`,
      hit: !live && (kinds.includes('waist') || kinds.includes('barrel')) },
    { key: 'overlap', title: L('overlap_loss'), color: 'var(--accent)', unit: 'µm', value: ov,
      // (S8-9a Q-2: a 2판 window — the area as a second number with its picture · the old frame keeps its height (bar_layout): the area in the small line)
      sub: live ? '전 층 교집합이 설계보다 좁아진 폭' : `MD ${fmt(num(f, 'overlap_loss_md_um'), 1)} · CD ${fmt(num(f, 'overlap_loss_cd_um'), 1)} µm${hosted ? '' : (() => { const x = overlapAreaLoss(num(f, 'overlap_loss_md_um'), num(f, 'overlap_loss_cd_um'), detail.nominal.a_um, detail.nominal.b_um); return x == null ? '' : ` · 겹치는 면적 −${shareWords(x)}`; })()}`,
      extra: live || !hosted ? undefined : <OverlapArea md={num(f, 'overlap_loss_md_um')} cd={num(f, 'overlap_loss_cd_um')} a={detail.nominal.a_um} b={detail.nominal.b_um} />,
      hit: ov >= (appSettings().metrics.Overlap?.caution ?? 5) },
  ];
  return (
    <div className="panel side-cards">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="panel-title">형상 · 핵심 지수</span>
        <span className="small muted" data-testid="cards-ref">{detail.reference.label}</span>
        {live ? <span className="badge accent">누적 {detail.layers.layer_idx[k]}층까지</span>
          : <span className={`badge${detail.mode !== 'all' ? ' accent' : ''}`}>{detail.mode === 'odd' ? '홀수층만' : detail.mode === 'even' ? '짝수층만' : '전체'} {detail.mode === 'all' ? detail.layers.layer_idx.length : oddArray(detail.layers).filter((o) => o === (detail.mode === 'odd')).length}층</span>}
      </div>
      {detail.datum && (
        <div className="small row" style={{ gap: 6, fontSize: 11, flexWrap: 'nowrap', whiteSpace: 'nowrap' }} data-testid="datum-info">
          <span className={detail.datum.unstable ? 'warn-txt' : 'muted'}
            title={`처음 ${detail.datum.n}층에서 홀수층 ${detail.datum.odd}개 · 짝수층 ${detail.datum.even}개 평균`}>
            {detail.datum.unstable ? `기준 불안정(홀 ${detail.datum.odd}/짝 ${detail.datum.even})` : `Datum 홀 ${detail.datum.odd}·짝 ${detail.datum.even}`}
          </span>
          {detail.datum.deviation_mean_um && (
            <span data-testid="datum-deviation" title={`(짝수층 Datum − 홀수층 Datum) − 설계 엇갈림, 모서리 평균 — 처음 ${detail.datum.n}층만 사용. 전체 층의 '홀짝 오프셋 오차(공통 기준)' 는 상세 지수에`}>
              설계 엇갈림 대비 편차(처음 {detail.datum.n}층) x {detail.datum.deviation_mean_um[0].toFixed(1)}·y {detail.datum.deviation_mean_um[1].toFixed(1)} µm
            </span>
          )}
        </div>
      )}
      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
        <ShapeIcon kind={detail.shape_label === 'mixed' ? kinds[0] : detail.shape_label} size={34} />
        {detail.shape_label === 'mixed' && kinds.slice(1, 3).map((kk) => <ShapeIcon key={kk} kind={kk} size={34} />)}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{shapeName(detail.shape_label, kinds)} <span className="small muted" title="가중합 (TODO: Mahalanobis)">· BSI {fmt(detail.bsi, 2)}</span></div>
          <div className="small muted">규칙 기반 라벨 (확정: t 값 &gt; {lab().t_min})</div>
          {detail.weak_kinds.length > 0 && (
            <div className="small" style={{ color: 'var(--muted)' }} title={`${lab().t_weak} < t 값 ≤ ${lab().t_min}`}>
              약한 신호: {detail.weak_kinds.map((k) => SHAPE_KO[k] ?? k).join(', ')}
            </div>
          )}
        </div>
      </div>
      <div className="cards cards-2">
        {cards.map((c) => {
          const ns = c.tier === 'none';
          const weak = c.tier === 'weak';
          const d = c.key === 'overlap' ? 1 : 2;
          const tip = weak ? `약한 신호: ${lab().t_weak} < t 값 ≤ ${lab().t_min} (Tilt·Bow 는 같은 꼬리확률의 χ²(2) Wald) — 확정 라벨 아님` : ns ? `유의하지 않음 (t 값 ≤ ${lab().t_weak}) 또는 실무 하한 미만` : undefined;
          const on = story === c.key;
          return (
            <div key={c.key} data-testid={`card-${c.key}`} className={`card clickable${c.hit ? ' hit' : ''}${ns ? ' ns' : ''}${weak ? ' weak' : ''}${on ? ' on' : ''}`}
              style={{ borderLeftColor: ns ? 'var(--border)' : c.color, ['--tier' as string]: c.color }}
              title={`${tip ? `${tip} · ` : ''}${pressTip}`} role="button" tabIndex={0} aria-pressed={on}
              onClick={() => setUI(on ? { storyIndex: null } : { storyIndex: c.key, showAnalysis: true, explain: null })}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setUI(on ? { storyIndex: null } : { storyIndex: c.key, showAnalysis: true, explain: null }); } }}>
              <div className="k"><span>{c.title}</span>
                {baseline?.[c.key]?.ratio != null && head == null && (  // K3: against the usual of this equipment × model
                  <span className={`usual${baseline[c.key].few ? ' muted' : ''}`} data-testid="card-usual" data-few={baseline[c.key].few ? 1 : undefined}
                    title={`이 설비·제품 모델 평소(중앙값 ${fmt(baseline[c.key].median, 3)}, bar ${baseline[c.key].n}개)의 배수 · 백분위 ${fmt(baseline[c.key].percentile, 0)}${baseline[c.key].few ? ' — 표본 적음(bar 30개 미만), 참고만' : ''}`}>
                    {baseline[c.key].few ? '참고' : '평소'} {fmt(baseline[c.key].ratio, 1)}배</span>)}
                {c.hit && <span style={{ color: c.color }}>●</span>}</div>
              <div className="v">
                {fmt(c.value, d)}
                <span className="u">{c.unit}</span>
              </div>
              {c.extra}
              {c.ciRange ? <div className="ci" title="95% CI (프로파일 우도)">CI [{fmt(c.ciRange[0], d)}, {fmt(c.ciRange[1], d)}]</div>
                : c.ci != null && isFinite(c.ci) ? <div className="ci" title="95% CI (HAC)">± {fmt(c.ci, d)} (95%)</div> : <div className="ci">&nbsp;</div>}
              <div className="s" title={c.sub}>{c.sub}{weak ? ' · 약한 신호' : ns ? ' · 유의하지 않음' : ''}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 검토 S8-9a Q-2: the overlap's area lost — a second number at body size ('겹치는 면적 −x' · ppm under 0.1 %) and a 40 px picture: the
 *  design rectangle (faint edge) and the all-layer overlap (filled) — the narrowed side drawn exaggerated, the true numbers in the tip. */
function OverlapArea({ md, cd, a, b }: { md: number; cd: number; a: number; b: number }) {
  const wd = useWinWords();
  const x = overlapAreaLoss(md, cd, a, b);
  if (x == null) return null;
  const W = 40, H = Math.max(16, Math.min(40, Math.round((40 * b) / Math.max(1, a)))), k = 600; // (exaggeration — the picture says which side, not how much)
  const sx = Math.min(W / 2 - 2, (W * k * md) / (2 * a) / 2), sy = Math.min(H / 2 - 2, (H * k * cd) / (2 * b) / 2);
  const tip = wd('baro.ov.tip', { md: fmt(md, 1), cd: fmt(cd, 1) }, `모든 층이 겹치는 영역이 설계보다 MD ${fmt(md, 1)} · CD ${fmt(cd, 1)} µm 좁음 — 큰 쪽이 카드의 수`);
  return (
    <div className="row t-body" data-testid="card-overlap-area" data-share={x} title={tip} style={{ gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
      <span>{wd('baro.ov.area', { x: shareWords(x) }, `겹치는 면적 −${shareWords(x)}`)}</span>
      <svg width={W} height={H} data-testid="card-overlap-pic" role="img" aria-label={tip}>
        <rect x={0.5} y={0.5} width={W - 1} height={H - 1} fill="none" stroke="currentColor" strokeOpacity={0.45} />
        <rect x={0.5 + sx} y={0.5 + sy} width={Math.max(2, W - 1 - 2 * sx)} height={Math.max(2, H - 1 - 2 * sy)} fill="var(--accent)" fillOpacity={0.7} />
      </svg>
    </div>);
}

/** Secondary indices (collapsible "상세 지수"). */
export function DetailIndices({ detail }: { detail: BarDetail }) {
  const f = detail.features;
  const kinds = detail.shape_kinds;
  return (
    <table className="kv">
        <tbody>
          <tr className={kinds.includes('twist') ? '' : 'muted'} title={detail.weak_kinds.includes('twist') ? '약한 신호' : undefined}>
            <td>Twist (회전 변위 기울기)</td><td>{fmt(num(f, 'twist_um_per_100'), 2)} ± {fmt(sig(f, 'twist_um_per_100').ci, 2)} µm/100층{refNote(num(f, 'twist_um_per_100'), 'µrad/100층', detail.size_mm, 2)}</td>
          </tr>
          <tr><td>Periodicity</td><td>{fmt(num(f, 'period_amp_um'), 2)} µm @ {fmt(num(f, 'period_wavelength_mm'), 0)} mm</td></tr>
          <tr><td>Scale-drift (간격 변화 기울기)</td><td>{fmt(num(f, 'scale_drift_um_per_100'), 2)} µm/100층{refNote(num(f, 'scale_drift_um_per_100'), 'ppm/100층', detail.size_mm, 2)}</td></tr>
          <tr><td>Anisotropy 기울기 · 프로파일</td><td>{fmt(num(f, 'anisotropy_drift_um_per_100'), 2)} µm/100층 · {fmt(num(f, 'anisotropy_profile_um'), 2)} µm</td></tr>
          <tr><td>Shear 기울기</td><td>{fmt(num(f, 'shear_drift_um_per_100'), 2)} µm/100층</td></tr>
          <tr><td>겹침 확장(합집합)</td><td>{fmt(num(f, 'union_gain_um'), 1)} µm</td></tr>
          <tr title={detail.feature_notes.anisotropy_mean_um}><td>Anisotropy·Shear 평균</td><td className="muted">관측 불가 (캘리브레이션 전)</td></tr>
          {Number.isFinite(num(f, 'edge_bow_um')) && (  // B11: 5 · 6 cameras only
            <tr data-testid="edge-bow" className={Math.abs(num(f, 'edge_bow_um_t')) > lab().t_min ? '' : 'muted'}
              title="가운데 카메라가 같은 쪽 위·아래 모서리 카메라를 잇는 직선에서 벗어난 양 (바깥 +), 층 평균과 층 추세 — 5·6대 카메라만">
              <td>변 휨 (Edge bow) {String(f.edge_bow_side ?? '')}</td>
              <td>{fmt(num(f, 'edge_bow_um'), 2)} ± {fmt(1.96 * num(f, 'edge_bow_um_se'), 2)} µm · 추세 {fmt(num(f, 'edge_bow_per_100'), 2)} µm/100층</td>
            </tr>)}
          <tr><td>Envelope RMS</td><td>{fmt(num(f, 'envelope_rms_um'), 2)} µm</td></tr>
          <tr><td>국부 변형·측정 RMS (Residual)</td><td>{fmt(num(f, 'residual_rms_um'), 2)} µm</td></tr>
          {/* the odd/even stagger is designed (removed before every index): its deviation is only a number here */}
          <tr data-testid="stagger-deviation"
            title="공통 기준(bar 전체 층의 공통 원점)으로 로드 때 계산한 값. 짝수층 − 홀수층 변위의 차에서 설계 홀짝 오프셋을 뺀 나머지(전체 층). Datum 은 홀짝을 따로 빼므로 이 값을 흡수한다 — 처음 20층만 쓰는 '설계 엇갈림 대비 편차(처음 20층)' 는 지수 카드 위에 (전체 층 모드에서만)">
            <td>홀짝 오프셋 오차(공통 기준)</td>
            <td>{detail.mode !== 'all' ? '—' : `${fmt(num(f, 'parity_offset_error_um'), 2)} µm (Δx ${fmt(num(f, 'parity_offset_error_x_um'), 2)} · Δy ${fmt(num(f, 'parity_offset_error_y_um'), 2)})`}</td>
          </tr>
        </tbody>
      </table>
  );
}

/** Collapsible sidebar section; open state remembered per key (localStorage). */
export function Fold({ id, title, children, open: first = false }: { id: string; title: string; children: React.ReactNode; open?: boolean }) { // (`open`: open at first unless closed before — S7-56b: a 2판 window shows what was switched on)
  const key = `r2r.fold.${id}`;
  const init = (() => { try { const v = localStorage.getItem(key); return v == null ? first : v === '1'; } catch { return first; } })();
  return (
    <details className="panel fold" open={init}
      onToggle={(e) => { try { localStorage.setItem(key, (e.currentTarget as HTMLDetailsElement).open ? '1' : '0'); } catch { /* private mode */ } }}>
      <summary className="panel-title">{title}</summary>
      {children}
    </details>
  );
}

const DIFF_ROWS: [string, string, string, number, number][] = [
  ['tilt', 'Tilt', 'tilt_um_per_layer', 100, 2], ['bow', 'Bow', 'bow_um', 1, 2],
  ['waist_barrel', 'Scale-profile', 'scale_profile_um', 1, 2], ['twist', 'Twist', 'twist_um_per_100', 1, 2],
];
const DIFF_UNIT: Record<string, string> = { tilt: 'µm/100층', bow: 'µm', waist_barrel: 'µm', twist: 'µm/100층' };

/** Even − odd layer differences (D2 §3): a one-sided defect (e.g. only even layers tilt) shows here. */
export function ParityDiff({ detail }: { detail: BarDetail }) {
  const d = detail.diff;
  if (!d || d.tilt_um_per_layer == null) return null;
  const hits = String(d.kinds ?? '').split(',').filter(Boolean);
  return (
    <>
      <span className="panel-sub">한쪽 층만의 이상(예: 짝수층만 기울어짐 → 한쪽 인쇄·헤드 문제 의심). 확정 = 등가 t 값 &gt; {lab().t_min} + 실무 하한{hits.length ? '' : ' · 현재 확정된 차이 없음'}</span>
      <table className="kv">
        <tbody>
          {DIFF_ROWS.map(([kind, title, key, scale, dg]) => (
            <tr key={kind} className={hits.includes(kind) ? 'diff-hit' : 'muted'}>
              <td>{title} 차</td>
              <td>{fmt(num(d, key) * scale, dg)} {DIFF_UNIT[kind]} · t 값 {fmt(Math.abs(num(d, `${key}_t`)), 1)}{hits.includes(kind) ? ' · 확정' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ---------------------------------------------------------------- layer detail (4-point 2D)

const GROUP_COLOR: Record<string, string> = { group_trend: '#D9480F', group_jitter: '#7048E8', group_datum: '#1F5FBF' };

export function LayerDetail({ detail, cause = null }: { detail: BarDetail; cause?: MarginCause | null }) {
  const sel = useBarUI('selectedLayer'); // the detail follows the selected layer k only (hover = tooltip) — (6단계 층 상세: the window's host in a 2판 window)
  const [splitView, setSplit] = useWinOpt('bar', 'ld.split', false); // (6단계 걸음 7: the window's option in a 2판 window — rc8's session key otherwise)
  const hosted = useWinHosted();
  const L = detail.layers;
  const k = sel != null && sel < L.layer_idx.length ? sel : null;
  const nom = detail.nominal;
  const S = 70; // half box in px
  // design positions of the engine corners (pattern_nominal mapping), SVG y down
  const pos: Pt[] = cornerArms(nom).map(([x, y]) => [(x / nom.a_um) * S, (-y / nom.b_um) * S]);
  const d = k == null ? null : CORNERS.map((c) => [L.d[`${c}_x`][k], L.d[`${c}_y`][k]] as Pt);
  const oc = k == null ? -1 : L.outlier_corner[k];
  const cams = nom.cameras ?? null;
  const offCorner = (i: number) => !!cams?.points.find((p) => p.off && p.channel === nom.corners[i]?.channel);
  const coord = useBarUI('coord'); // (6단계 걸음 7: the window's option in a 2판 window)
  const cs = detail.cams ?? null;
  const camOf = (ch: string | undefined) => (ch ? cs?.points.find((q) => q.channel === ch) ?? null : null);
  const lg = k == null ? null : layerGrade(detail, k);
  const mg = detail.margin;
  const marginV = k == null || !mg ? null : mg.margin_db[k] ?? mg.margin_calc[k] ?? null;
  // what is drawn: the four engine corners (d = engine displacement, LOO / OFF-estimated included) and
  // the side-middle cameras of 5 / 6-camera DB bars (d from the camera table)
  // a camera OFF for the whole bar is drawn below by the OFF display mode (lib/camoff), not here
  const marks: { key: string; channel: string; label: string; pos: Pt; d: Pt | null; color: string; mid: boolean }[] = pos.map((p, i) => ({
    key: `c${i}`, channel: nom.corners[i]?.channel ?? '', label: cornerLabel(nom, i), pos: p,
    d: d ? d[i] : null, color: i === oc ? '#6B7280' : CORNER_COLORS[i], mid: false,
  })).filter((_, i) => !offCorner(i));
  const offMode = useBarUI('offMode'); // (6단계 걸음 7: the window's option in a 2판 window)
  for (const p of cs?.points ?? []) {
    if (p.corner !== 'mid' || cams?.points.find((q) => q.channel === p.channel && q.off)) continue;
    const dd: Pt | null = k != null && p.dx[k] != null && p.dy[k] != null ? [p.dx[k]!, p.dy[k]!] : null;
    marks.push({ key: p.channel, channel: p.channel, label: p.channel, pos: [(p.design_xy[0] / nom.a_um) * S, (-p.design_xy[1] / nom.b_um) * S], d: dd, color: '#5B6470', mid: true });
  }
  const maxD = Math.max(2, ...marks.map((m) => (m.d ? Math.hypot(m.d[0], m.d[1]) : 0)));
  // margin boxes (DB bars with L / W and an axis assignment): one exaggeration for boxes and arrows
  const half = k == null || !mg ? null : boxHalf(cs?.variant ?? mg.variant, mg.L_um[k], mg.W_um[k]);
  const sc = half ? boxScale(Math.max(...half), maxD, S, nom.a_um, S * 0.4) : null;
  const arrowScale = sc ? sc.pxPerUm : (S * 0.55) / maxD;
  const split = splitView;
  return (
    <div className="panel layer-detail" data-testid="layer-detail">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 }}>
        <span className="panel-title">{k == null ? '층 상세' : `층 ${hosted ? shownLayer(L.layer_idx[k], detail.dummy) : L.layer_idx[k]} 상세`}</span>{/* (6단계 걸음 12 — S6-4 §3 ③: a 2판 window names the layer as the conclusion does — the machine's number past the dummies, U-133 · the old frame k as it was) */}
        {!hosted && <span className="seg ld-view" role="group" aria-label="층 그림">  {/* X3: the allowance box | the layer split · (a 2판 window: the frame's tool row) */}
          <button type="button" className={split ? '' : 'on'} data-testid="ld-box" onClick={() => setSplit(false)}>상자</button>
          <button type="button" className={split ? 'on' : ''} data-testid="ld-split" onClick={() => setSplit(true)}>분해</button>
        </span>}
        {k != null && (
          <span className="row" style={{ gap: 4 }}>
            <span className="badge">{isOdd(L, k) ? '홀수층' : '짝수층'}</span>
            {mg?.outside?.[k] && <span className="badge warn" data-testid="outside-badge" title="어느 카메라의 마진율이 0 % 미만 — 화살표가 허용 상자 밖 (GRADE 와 별도)">허용 상자 밖</span>}
            {lg?.grade && (
              <span className={`badge grade-badge g-${lg.grade}`} data-testid="grade-badge" style={{ background: gradeColor(lg.grade) }}
                title={lg.source === 'db' ? 'DB GRADE 열 (1~5 = A~E)' : '우리 계산: MARGIN 을 이 bar 의 A/B/C 하한으로 판정 (C 하한 미만은 음수여도 D — E 는 DB 만)'}>
                GRADE {gradeMeaning(lg.grade, lg.source!)}
              </span>
            )}
            {marginV != null && (
              <span className="badge" data-testid="margin-badge" title="MARGIN = 이 층까지 점별 L·W 마진율 최소의 누적 최소 (%)">
                MARGIN {fmt(marginV, 1)} %{mg!.margin_db[k] == null ? ' (계산)' : ''}
              </span>
            )}
          </span>
        )}
      </div>
      {split ? <LayerSplit detail={detail} /> : (
      <svg /* (6단계 걸음 12 — S6-3 §5: a 2판 window gives the words room — the side labels ran past rc8's tight view (cut) and
          the legend sat on the bottom labels → a wider view · the axis names and the legend under the labels · a label's two
          lines 13 apart (11 touched) · the old frame as it was) */
        viewBox={hosted ? '-215 -108 430 258' : '-165 -100 330 209'} style={{ width: '100%', maxWidth: 240, alignSelf: 'center' }} role="img" aria-label="층 변위와 마진 상자 확대" data-testid="ld-drawing">
        <defs><marker id="arrowhead" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill="#555" /></marker></defs>
        <rect x={-S} y={-S} width={2 * S} height={2 * S} fill="none" stroke="#9AA3AF" strokeDasharray="4 3" />
        {/* axis names in the axis colours of the 3D and the profiles (lib/palette) */}
        <g data-testid="detail-axes" fontSize={9} fontWeight={600}>
          <text x={hosted ? -210 : -160} y={hosted ? 128 : 104} fill={AXIS.md}>MD →</text>
          <text x={hosted ? -210 : -160} y={hosted ? 116 : -90} fill={AXIS.cd}>↑ CD</text>
        </g>
        {marks.map((m) => {
          const [x, y] = m.pos;
          const right = x > 0;
          const lx = x + (right ? 6 : -6), anchor = right ? 'start' : 'end';
          const ly = y + (y < 0 ? -8 : y > 0 ? 14 : -8);
          if (!m.d || k == null) {
            return m.mid ? null : (
              <text key={m.key} x={lx} y={ly} fontSize={10} textAnchor={anchor} fill="#9AA3AF" data-testid="fp-label">{m.label}</text>
            );
          }
          const [dx, dy] = m.d;
          const ex = x + dx * arrowScale, ey = y - dy * arrowScale;
          const cp = camOf(m.channel);
          const lp = cp?.l_pct?.[k] ?? null, wp = cp?.w_pct?.[k] ?? null;
          const j = mg ? mg.points.indexOf(m.channel) : -1;
          const pg = half && mg ? pointGrade(lp, wp, mg.A[k], mg.B[k], mg.C[k]) : null;
          const out = half ? outside([dx, dy], half) : false;
          const act = cp && cp.x[k] != null && cp.y[k] != null ? [cp.x[k]!, cp.y[k]!] as Pt : null;
          const dat = cp ? (isOdd(L, k) ? cp.datum_odd : cp.datum_even) : null;
          const tip = [`${m.label}`, act ? `보정값 (${fmt(act[0], 1)}, ${fmt(act[1], 1)}) µm` : null,
            dat && dat[0] != null ? `Datum (${fmt(dat[0], 1)}, ${fmt(dat[1], 1)}) µm` : null, `d (${fmt(dx, 2)}, ${fmt(dy, 2)}) µm`,
            lp != null || wp != null ? `우리 L ${fmt(lp, 2)} % · W ${fmt(wp, 2)} %` : null,
            j >= 0 ? `DB L ${fmt(mg!.l_db[k]?.[j] ?? null, 2)} % · W ${fmt(mg!.w_db[k]?.[j] ?? null, 2)} %` : null,
            half ? `허용 상자 반폭 x ${fmt(half[0], 0)} · y ${fmt(half[1], 0)} µm` : null].filter(Boolean).join('\n');
          return (
            <g key={m.key} data-testid={m.mid ? 'fp-mid' : 'fp-point'}>
              <title>{tip}</title>
              {half && (
                <rect x={x - half[0] * arrowScale} y={y - half[1] * arrowScale} width={2 * half[0] * arrowScale} height={2 * half[1] * arrowScale}
                  fill={gradeColor(pg?.grade ?? null)} fillOpacity={0.28} stroke={gradeColor(pg?.grade ?? null)} strokeWidth={out ? 3 : 1}
                  data-testid="margin-box" data-grade={pg?.grade ?? ''} data-outside={out ? '1' : '0'} />
              )}
              {m.mid ? <rect x={x - 3} y={y - 3} width={6} height={6} fill="#9AA3AF" /> : <circle cx={x} cy={y} r={3} fill="#9AA3AF" />}
              <line x1={x} y1={y} x2={ex} y2={ey} stroke={m.color} strokeWidth={2} />
              <circle cx={ex} cy={ey} r={half ? 2.5 : 4} fill={m.color} />
              <text x={lx} y={ly} fontSize={10} textAnchor={anchor} fill="#5B6470" data-testid="fp-label">
                {m.label} {coord === 'abs' && act ? `보정값 (${fmt(act[0], 1)}, ${fmt(act[1], 1)})` : `(${fmt(dx, 1)}, ${fmt(dy, 1)})`}
              </text>
              {half && (lp != null || wp != null) && (
                <text x={lx} y={ly + (y < 0 ? -1 : 1) * (hosted ? 13 : 11)} fontSize={9} textAnchor={anchor} fill="#1C1F24" data-testid="box-label">
                  L {fmt(lp, 0)}% · W {fmt(wp, 0)}%
                </text>
              )}
            </g>
          );
        })}
        {/* A7: the decisive camera — the A / B / C limit boxes (where its rate meets each limit) and its displacement as a
            chain of group arrows (형상·추세 → 층별 흔들림 → 초기), the same split as the cause panel, at this layer */}
        {(() => {
          const ap = cause?.status === 'ok' ? cause.arrow_path : null;
          if (!ap || k == null || !half || !mg) return null;
          const mk = marks.find((m) => m.channel === ap.point);
          const row = ap.layer_idx.indexOf(L.layer_idx[k]);
          if (!mk || row < 0) return null;
          const [x0, y0] = mk.pos;
          let cx = x0, cy = y0;
          const lims = (['A', 'B', 'C'] as const).map((g) => [g, g === 'A' ? mg.A[k] : g === 'B' ? mg.B[k] : mg.C[k]] as const).filter(([, v]) => v != null);
          return (
            <g data-testid="cause-arrows" data-point={ap.point} data-layer={L.layer_idx[k]}>
              {lims.map(([g, v]) => {
                const f = 1 - (v as number) / 100;
                return <rect key={g} x={x0 - half[0] * f * arrowScale} y={y0 - half[1] * f * arrowScale} width={2 * half[0] * f * arrowScale}
                  height={2 * half[1] * f * arrowScale} fill="none" stroke={gradeColor(g)} strokeDasharray="3 2" strokeWidth={1} data-testid="limit-box" data-grade={g}>
                  <title>{`${g} 하한 ${v} % — 이 상자 밖이면 ${g} 미만`}</title></rect>;
              })}
              {Object.entries(ap.groups).map(([g, v]) => {
                const p = v[row];
                if (!p) return null;
                const ax = cx, ay = cy;
                cx += p[0] * arrowScale; cy -= p[1] * arrowScale;
                return <line key={g} x1={ax} y1={ay} x2={cx} y2={cy} stroke={GROUP_COLOR[g] ?? '#333'} strokeWidth={2.5} markerEnd="url(#arrowhead)"
                  data-testid="group-arrow" data-group={g}><title>{`${label(g)} (${fmt(p[0], 2)}, ${fmt(p[1], 2)}) µm`}</title></line>;
              })}
            </g>
          );
        })()}
        {cams && cams.points.filter((p) => p.off).map((p) => {
          // DB bar: a camera OFF for the whole bar, drawn by the OFF display mode — never in any calculation
          const x = (p.xy_um[0] / nom.a_um) * S, y = (-p.xy_um[1] / nom.b_um) * S;
          const ci = nom.corners.findIndex((c) => c.channel === p.channel);
          const name = ci >= 0 ? cornerLabel(nom, ci) : p.channel;
          const right = x > 0, lx = x + (right ? 8 : -8), anchor = right ? 'start' : 'end';
          const cross = (cx: number, cy: number, op: number) => (
            <path d={`M${cx - 5},${cy - 5}L${cx + 5},${cy + 5}M${cx - 5},${cy + 5}L${cx + 5},${cy - 5}`} stroke="#9AA3AF" strokeWidth={2} opacity={op} />
          );
          const cp = camOf(p.channel);
          const raw = k != null && cp && cp.x[k] != null && cp.y[k] != null ? [cp.x[k]!, cp.y[k]!] as Pt : null;
          if (offMode === 'raw' && raw) {
            // the DB value (junk while off) on the drawing's scale, clipped to the panel
            let ex = raw[0] * arrowScale, ey = -raw[1] * arrowScale;
            const len = Math.hypot(ex, ey), cap = S * 0.9, clipped = len > cap;
            if (clipped) { ex *= cap / len; ey *= cap / len; }
            return (
              <g key={p.channel} data-testid="fp-off" data-mode="raw">
                <title>{`${name} OFF — DB 값 그대로 (${fmt(raw[0], 1)}, ${fmt(raw[1], 1)}) µm. 계산(지수·Datum·마진율)에서는 제외`}</title>
                <line x1={x} y1={y} x2={x + ex} y2={y + ey} stroke="#9AA3AF" strokeWidth={1.5} strokeDasharray="3 2" />
                {cross(x + ex, y + ey, 1)}
                <text x={Math.max(-95, Math.min(95, x))} y={y + 16} fontSize={9} textAnchor="middle" fill="#6B7280">{p.channel} OFF 측정값 ({fmt(raw[0], 0)}, {fmt(raw[1], 0)}){clipped ? ' · 축척 밖' : ''}</text>
              </g>
            );
          }
          return (
            <g key={p.channel} data-testid="fp-off" data-mode={offMode}>
              <title>{`${name} OFF — ${offMode === 'zero' ? '설계 위치(변위 0,0)에 고정' : '3D 는 나머지 카메라로 추정한 위치'}. 계산(지수·Datum·마진율)에서는 제외`}</title>
              {offMode === 'zero' ? <circle cx={x} cy={y} r={4} fill="#9AA3AF" opacity={0.45} /> : cross(x, y, 0.5)}
              <text x={lx} y={y + 4} fontSize={10} textAnchor={anchor} fill="#9AA3AF">{p.channel} OFF{offMode === 'zero' ? ' (0,0)' : ci >= 0 ? '·추정' : ''}</text>
            </g>
          );
        })}
        {k == null ? <text x={0} y={4} fontSize={12} textAnchor="middle" fill="#5B6470">층을 선택하세요</text>
          : sc ? <text x={0} y={hosted ? 144 : 106} fontSize={8.5} textAnchor="middle" fill="#5B6470" data-testid="box-legend">상자 = 허용 마진 L·W (채움 = 등급), 화살표 = d · 상자·화살표 ×{fmt(sc.times, sc.times < 10 ? 1 : 0)}</text>
            : <text x={0} y={hosted ? 144 : 100} fontSize={9} textAnchor="middle" fill="#5B6470">화살표 = 변위 d_i (최대 {fmt(maxD, 1)} µm 기준 확대)</text>}
      </svg>
      )}
      {cams && (
        <span className="small muted" data-testid="cam-layout">
          카메라 {cams.layout}대{cams.points.some((p) => p.off) ? ` · ${cams.points.filter((p) => p.off).map((p) => p.channel).join(', ')} OFF (나머지로 계산)` : ''}
          {Object.entries(cams.off_layers).map(([ch, ls]) => ` · ${ch} OFF ${ls.length}개 층(${ls[0]}–${ls[ls.length - 1]}) 계산 제외`).join('')}
        </span>
      )}
      {oc >= 0 && <span className="badge suspect">측정의심: {cornerLabel(nom, oc)} 마크 오검출 → LOO 예측값으로 대체</span>}
      {k != null && (
        <table className="kv">
          <tbody>
            <tr><td>t_x, t_y · 잔차</td><td>{fmt(L.tx[k], 2)}, {fmt(L.ty[k], 2)} µm · {fmt(L.residual[k], 2)} µm</td></tr>
            <tr><td>회전 변위 · 전단 변위</td><td>{fmt(L.rot[k], 2)} · {fmt(L.shear[k], 2)} µm</td></tr>
            <tr><td>간격 변화 Δx, Δy</td><td>{fmt(L.dx[k], 2)}, {fmt(L.dy[k], 2)} µm{refNote((L.dx[k] + L.dy[k]) / 2, 'ppm', detail.size_mm, 0)}</td></tr>
          </tbody>
        </table>
      )}
      {k != null && cs && <CamTable cams={cs} mg={detail.margin ?? null} k={k} odd={isOdd(L, k)} />}
      {k != null && detail.margin && <MarginTable mg={detail.margin} k={k} dbGrade={L.grade?.[k] ?? null} />}
    </div>
  );
}

const xy = (p: [number, number] | null, dg = 1) => (p ? `${fmt(p[0], dg)}, ${fmt(p[1], dg)}` : '—');

/** Per camera of layer k: [보정값 (x, y) | Datum (x̄, ȳ) | 변위 d] (the coordinate mode's columns bold)
 *  and, for DB bars, L / W margin rates — the DB's, ours (from d, the current N) and the difference. */
function CamTable({ cams, mg, k, odd }: { cams: CamSeries; mg: MarginSeries | null; k: number; odd: boolean }) {
  const coord = useBarUI('coord'); // (6단계 걸음 7: the window's option in a 2판 window)
  const strong = strongCols(coord);
  const rows = camRows(cams, k, odd);
  const margin = !!mg || cams.variant != null;
  const cls = (on: boolean) => (on ? 'hl' : coord === 'both' ? undefined : 'dim');
  const none = `1~${cams.n}층 없음`;
  return (
    <div className="cam-wrap">
      <table className="cam-tbl" data-testid="cam-table">
        <thead>
          <tr>
            <th>점</th><th className={cls(strong.actual)} title={cams.fp_raw ? '측정값 = DB·파일 값 그대로' : '보정값 = 측정값에서 엇갈림 보정과 측정 의심 정리를 거친 값'}>{cams.fp_raw ? '측정값' : '보정값'} (x, y)</th><th className={cls(strong.datum)}>Datum (x̄, ȳ)</th>
            <th className={cls(strong.d)}>d (dx, dy)</th>
            {margin && <><th>L DB</th><th>L 우리</th><th>W DB</th><th>W 우리</th><th>차이</th></>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const j = mg ? mg.points.indexOf(r.channel) : -1;
            const lDb = j >= 0 ? mg!.l_db[k]?.[j] ?? null : null, wDb = j >= 0 ? mg!.w_db[k]?.[j] ?? null : null;
            const diffs = [lDb != null && r.lCalc != null ? Math.abs(r.lCalc - lDb) : null, wDb != null && r.wCalc != null ? Math.abs(r.wCalc - wDb) : null]
              .filter((v): v is number => v != null);
            const diff = diffs.length ? Math.max(...diffs) : null;
            const ours = (v: number | null, db: number | null) => (v != null ? fmt(v, 3) : db != null ? none : '—');
            return (
              <tr key={r.channel} data-testid="cam-row" title={`${r.channel} ${r.corner === 'mid' ? '중간' : r.corner}`}>
                <td><button type="button" className="linklike" data-testid="cam-row-fp" title={`${r.channel} FP 차트 창 열기`}
                  onClick={() => openFp(r.channel)}>{r.channel}</button>{r.corner === 'mid' ? '' : ` ${r.corner}`}</td>
                <td className={cls(strong.actual)} data-testid="cam-actual">{xy(r.actual)}</td>
                {r.off ? <td colSpan={2} className="dim" data-testid="cam-off" title="bar 전체 ENABLE = 0 — 실제 = DB 값(쓰레기값), 지수·Datum·마진율 계산에서 제외">OFF — 계산 제외</td> : (
                  <>
                    <td className={cls(strong.datum)}>{xy(r.datum)}</td>
                    <td className={cls(strong.d)} data-testid="cam-d">{xy(r.d, 2)}</td>
                  </>
                )}
                {margin && r.off && <td colSpan={5} className="dim">OFF — 계산 제외</td>}
                {margin && !r.off && (
                  <>
                    <td className="dim">{fmt(lDb, 3)}</td><td>{ours(r.lCalc, lDb)}</td>
                    <td className="dim">{fmt(wDb, 3)}</td><td>{ours(r.wCalc, wDb)}</td>
                    <td className={diff != null && diff > 0.01 ? 'warn-txt' : 'dim'}>{diff == null ? '—' : fmt(diff, 3)}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const GRADE_ABC = ['', 'A', 'B', 'C', 'D', 'E'];
const gradeText = (g: number | string | null | undefined) => {
  const n = g == null || g === '' ? NaN : Number(g);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? GRADE_ABC[n] : '–';
};

/** DB bar, one layer: the company's margin rates per point next to ours (Datum-based, barshape.margin),
 *  MARGIN (cumulative minimum) and GRADE A–E. A difference over 0.01 %p is marked. */
function MarginTable({ mg, k, dbGrade }: { mg: MarginSeries; k: number; dbGrade: string | null }) {
  // MARGIN is an integer column: ours is compared rounded (as the load's 마진율 재현 does)
  const cell = (a: number | null | undefined, b: number | null | undefined, asInt = false) => {
    const round = asInt && b != null && Number.isInteger(b) && a != null;
    const off = a != null && b != null && Math.abs((round ? Math.round(a) : a) - b) > 0.01;
    return (
      <>
        <td className={off ? 'warn-txt' : undefined}>{fmt(a ?? null, 3)}{round ? ` (→${Math.round(a!)})` : ''}</td>
        <td className="muted">{fmt(b ?? null, 3)}</td>
      </>
    );
  };
  return (
    <div data-testid="margin-table">
      <div className="row small" style={{ justifyContent: 'space-between' }}>
        <b>MARGIN·GRADE 재현 — 우리 계산 | DB 값</b>
        <span className="badge">{mg.variant === 'Y' ? 'Y 적층' : mg.variant === 'X' ? 'X 적층' : '적층 방식 없음'}{mg.auto ? ' · 자동 판정' : ''}</span>
      </div>
      <table className="kv margin-tbl">
        <thead><tr><th></th><th>우리 (로드, N=20)</th><th>DB</th><th colSpan={2}></th></tr></thead>
        <tbody>
          <tr><td>MARGIN</td>{cell(mg.margin_calc[k], mg.margin_db[k], true)}<td colSpan={2} className="small muted">누적 최소</td></tr>
          <tr data-testid="margin-grade"><td>GRADE</td><td><b>{gradeText(mg.grade_calc[k])}</b></td><td className="muted">{gradeText(dbGrade)}</td>
            <td colSpan={2} className="small muted">{gradeText(dbGrade) === 'E' ? 'E = 경사 불량 (규칙 미공개, 비교 제외)' : ''}</td></tr>
        </tbody>
      </table>
      {mg.l_calc.every((row) => row.every((v) => v == null)) && (
        <span className="small warn-txt" data-testid="margin-no-datum">
          우리 계산 없음 — 이 bar 의 1~20층(표준 Datum)이 데이터셋에 없습니다 (1~20층 없는 bar — 기간 시작이 bar 중간). 앞 기간을 추가하면 계산됩니다.
        </span>
      )}
      <span className="small muted">설계 L {fmt(mg.L_um[k] ?? null, 0)} · W {fmt(mg.W_um[k] ?? null, 0)} µm · 하한 A {fmt(mg.A[k] ?? null, 0)} / B {fmt(mg.B[k] ?? null, 0)} / C {fmt(mg.C[k] ?? null, 0)} % (DB 행 값)</span>
    </div>
  );
}
