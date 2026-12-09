// Bottom cards of ③ (wire_02_roll): colour legend with floor / caution / warning ticks, cell markers,
// selected-roll profile comparison (up to 5 rolls).
import { useCardZoom } from '../../lib/cardZoom';
import { appSettings } from '../../lib/appSettings';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, type BarSummary, type ConclusionFragment, type RollMatrix } from '../../api';
import { useEffect, useRef, useState } from 'react';
import { useAsync } from '../../hooks';
import { useWinData } from '../../lib/winData';
import { useWinHost, useWinWords, useWinWordsNode } from '../../lib/winStore';
import { usePaint } from '../../lib/chartPaint';
import { FragmentLine } from '../../components/FragmentLine';
import { sumDist } from '../../lib/qualityMetrics';
import { GradeDistBar, GradeLegend } from '../../components/GradeLegend';
import { ShapeIcon } from '../../components/ShapeIcon';
import { type Limits, status } from '../../lib/colors';
import { fmt, num, rollLabel, SHAPE_COLOR, SHAPE_KO } from '../../lib/format';
import { linfit } from '../../lib/stats';
import { COMPARE_COLORS, limitsFor, type Scale, shapeCss } from '../../lib/matrixColor';
import { divStops, seqStops } from '../../lib/palette';
import { axisLabel, FLAG } from './matrixUtil';
import { LoadState } from '../../components/LoadState';
import { currentCut } from '../../lib/qualityCut';
import { L as catName } from '../../lib/labels';

export function Legend({ m, scale, lim }: { m: RollMatrix; scale: Scale | null; lim: Limits | null }) {
  const w = useWinWords(); // (밤 12/3 가름 · matrix_words: rc5 #6 shows this legend as text in '결과' — the terms' words there; the old frame's as they were)
  if (m.kind === 'grade') {
    return (
      <div className="panel">
        <span className="panel-title">{w('baro.mxleg.titleGrade', { label: m.label }, `색 범례 — ${m.label} (A~E, 셀 = bar)`)}</span>
        <GradeLegend />
        <div className="small muted">{w('baro.mxleg.gradeNote', {}, '층 등급 = DB GRADE, 없으면 우리 계산(A~D). 최종 등급 = 그 bar 의 마지막 층 등급. 층 등급 띠 = 아래부터 A·B·C·D·E 층 비율')}</div>
      </div>
    );
  }
  if (m.kind === 'categorical') {
    const kinds = [...new Set(m.cells.shape)].filter((k) => k !== 'unusable');
    return (
      <div className="panel">
        <span className="panel-title">{w('baro.mxleg.titleCat', { label: m.metric === 'main_factor' ? m.label : w('baro.mxleg.shapeType', {}, '형상 유형') }, `색 범례 — ${m.metric === 'main_factor' ? m.label : '형상 유형'} (범주)`)}</span>
        <div className="row small" style={{ gap: 10 }}>
          {kinds.map((k) => <span key={k} className="row" style={{ gap: 4 }}><span className="sw" style={{ background: shapeCss(k) }} />{k === 'none' ? w('baro.mxleg.noSplit', {}, '분해 없음') : SHAPE_KO[k] ?? catName(k)}</span>)}
        </div>
      </div>
    );
  }
  const W = 300;
  const div = m.kind === 'diverging';
  const stops = div ? divStops() : seqStops();
  const xs = (v: number) => (scale ? Math.max(0, Math.min(W, ((v - scale.lo) / (scale.hi - scale.lo)) * W)) : 0);
  const inv = (x: number) => (m.lower_is_worse ? W - x : x);
  const ticks: [number, string, string][] = [];
  const signs = div ? [-1, 1] : [1];
  if (m.floor != null) signs.forEach((s) => ticks.push([s * m.floor!, '#1C1F24', w('baro.mxleg.floor', { v: fmt(s * m.floor!, 2).replace(/\.?0+$/, '') }, `하한 ${fmt(s * m.floor!, 2).replace(/\.?0+$/, '')}`)]));
  if (lim) signs.forEach((s) => {
    ticks.push([s * lim.caution, '#B45309', w('baro.mxleg.caution', { v: s * lim.caution }, `주의 ${s * lim.caution}`)]);
    ticks.push([s * lim.warning, '#B91C1C', w('baro.mxleg.warning', { v: s * lim.warning }, `경고 ${s * lim.warning}`)]);
  });
  const inRange = ticks.filter(([v]) => scale && v >= scale.lo && v <= scale.hi);
  return (
    <div className="panel">
      <span className="panel-title">{div ? w('baro.mxleg.titleDiv', { label: m.label }, `색 범례 — ${m.label} (발산형, 0 중심)`) : w('baro.mxleg.titleSeq', { label: m.label }, `색 범례 — ${m.label} (순차)`)}</span>
      <svg viewBox={`0 0 ${W} 44`} style={{ width: '100%', height: 'auto' }} role="img" aria-label={w('baro.mxleg.bar', {}, '색 막대와 한계값 눈금')}>
        <defs>
          <linearGradient id="mxg" x1={m.lower_is_worse ? 1 : 0} x2={m.lower_is_worse ? 0 : 1}>
            {stops.map((c, k) => <stop key={c} offset={k / 2} stopColor={c} />)}
          </linearGradient>
        </defs>
        <rect x={0} y={4} width={W} height={14} rx={3} fill="url(#mxg)" stroke="#D9DCE1" />
        {inRange.map(([v, c], k) => <line key={k} x1={inv(xs(v))} x2={inv(xs(v))} y1={2} y2={22} stroke={c} />)}
        {inRange.map(([v, c, t], k) => (
          <text key={`t${k}`} x={Math.min(W - 40, Math.max(0, inv(xs(v)) - 12))} y={k % 2 ? 42 : 33} fontSize={9} fill={c} fontFamily="system-ui">{t}</text>
        ))}
        {scale && <text x={0} y={33} fontSize={9} fill="#5B6470" fontFamily="system-ui">{fmt(m.lower_is_worse ? scale.hi : scale.lo, 1)}</text>}
        {scale && <text x={W} y={33} textAnchor="end" fontSize={9} fill="#5B6470" fontFamily="system-ui">{fmt(m.lower_is_worse ? scale.lo : scale.hi, 1)}</text>}
      </svg>
      <span className="small muted">
        {div ? w('baro.mxleg.divNote', {}, '파랑 = −, 흰색 = 0, 빨강 = +') : m.lower_is_worse ? w('baro.mxleg.lowWorse', {}, '낮을수록 진함(나쁨)') : w('baro.mxleg.highDark', {}, '클수록 진함')}{w('baro.mxleg.unit', { u: m.unit || w('baro.mxleg.noUnit', {}, '무차원') }, ` · 단위 ${m.unit || '무차원'}`)}
        {w('baro.mxleg.autoNote', {}, ' · 부호 있는 지수(Scale-profile, Tilt 성분)는 0 중심 발산형, 형상 유형은 범주색으로 자동 전환')}
      </span>
    </div>
  );
}

export function CellLegend({ m }: { m: RollMatrix }) {
  const ngOwn = m.col_mode === 'cum' && m.axis.ng_consumed;
  const w = useWinWords(); // (밤 12/3 가름 · matrix_words — as Legend)
  return (
    <div className="panel">
      <span className="panel-title">{w('baro.mxleg.cells', {}, '셀 표시')}</span>
      <div className="mx-celllegend">
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="#F2A65A" /><path d="M0 3 Q0 0 3 0 L11 0 L0 11 Z" fill="#5B6470" /></svg>
        <span>{ngOwn ? w('baro.mxleg.restart', {}, '재시작 있었던 bar — 좌상단 삼각형. 셀 색은 완주분, 중단분(NG)은 툴팁 목록') : w('baro.mxleg.restartCum', {}, '재시작 있었던 bar — 좌상단 삼각형. 셀 색은 완주분, 중단분(NG)은 툴팁 목록 · [누적 층수] 보기에서는 별도 회색 셀')}</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="rgba(156,163,175,0.35)" /><text x="13" y="13" fontSize="8" textAnchor="middle" fill="#5B6470">NG</text></svg>
        <span>{ngOwn ? w('baro.mxleg.ngOwn', {}, 'NG 세그먼트 — 자기 층수 폭의 반투명 회색 셀 (웹 소비로 계산 중, 설정 count_ng_layers_as_consumed)') : w('baro.mxleg.ngCum', {}, 'NG 세그먼트 — [누적 층수] 보기에서만 칸을 차지')}</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect x="1" y="1" width="24" height="18" rx="3" fill="#F2A65A" stroke="#1C1F24" strokeDasharray="3 2" /></svg>
        <span>{w('baro.mxleg.layers', {}, '층수 불일치 — 점선 테두리 (툴팁에 N/기준층)')}</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="#F2A65A" /><text x="20" y="9" fontSize="9" textAnchor="middle" fill="#1C1F24" fontWeight="700">?</text></svg>
        <span>{w('baro.mxleg.epoch', {}, 'epoch 불확실 — 우상단 ? · 보라 점선 = 행 사이 epoch 변경')}</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="#F2A65A" opacity="0.45" /></svg>
        <span>{w('baro.mxleg.weak', {}, '흐린 셀 — 약한 신호 / 유의하지 않음 (토글)')}</span>
      </div>
    </div>
  );
}

export function RollCompare({ m, rolls }: { m: RollMatrix; rolls: string[] }) {
  const w = useWinWords(); // (5단계 차례 2 걸음 13: the terms' words in a 2판 window — rc8's in the old frame, its JSX as it was)
  const { pc } = usePaint(); // (5단계 차례 2 걸음 12: colours by name in a 2판 window — the old frame: rc8's)
  const col = (i: number) => pc(`baro-compare-${i % 5}`, COMPARE_COLORS[i % 5]);
  // (차례 2 걸음 8: a 2판 window — the pointed values in the frame's tooltip at the pointer; the old frame: Recharts' own box)
  const host = useWinHost();
  const at = useRef({ x: 0, y: 0 });
  const pos = (x: unknown) => w('baro.cards.pos', { x: axisLabel(m, m.col_mode === 'bar' ? Math.floor(Number(x)) : Number(x)) }, `위치 ${axisLabel(m, m.col_mode === 'bar' ? Math.floor(Number(x)) : Number(x))}`);
  const c = m.cells;
  const series = rolls.map((rid) => {
    const r = m.rows.findIndex((x) => x.roll_id === rid);
    const pts: { x: number; y: number }[] = [];
    if (r >= 0) {
      c.row.forEach((rr, i) => {
        if (rr === r && !(c.flags[i] & FLAG.NG) && c.value[i] != null) pts.push({ x: (c.x0[i] + c.x1[i]) / 2, y: c.value[i]! });
      });
    }
    return { rid, pts: pts.sort((a, b) => a.x - b.x) };
  }).filter((s) => s.pts.length);
  return (
    <div className="panel">
      <span className="panel-title">{w('baro.cards.cmpTitle', {}, '선택 롤 프로파일 비교')}</span>
      {m.kind === 'categorical' ? <div className="small muted mx-cardempty">{w('baro.cards.cmpCategorical', {}, '형상 유형은 선 비교 없음 — 연속 지수를 고르세요')}</div> : series.length ? (
        <div style={{ height: 140 }} onPointerMove={(e) => { at.current = { x: e.clientX, y: e.clientY }; }} onPointerLeave={() => host?.tip?.(null, 0, 0)}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke={pc('chart-rule-faint', '#EEF0F3')} />
              <XAxis dataKey="x" type="number" domain={[0, m.axis.max]} tick={{ fontSize: 9 }} tickFormatter={(x) => axisLabel(m, m.col_mode === 'bar' ? Math.floor(x) : x)} />
              <YAxis tick={{ fontSize: 9 }} width={44} />
              {host?.tip ? <Tooltip content={<FrameTip tip={host.tip} at={at} head={pos} />} />
                : <Tooltip formatter={(v) => fmt(Number(v), 2)} labelFormatter={(x) => pos(x)} />}
              {series.map((s) => (
                <Line key={s.rid} data={s.pts} dataKey="y" name={rollLabel(s.rid, m.rows.map((x) => x.roll_id))} stroke={col(rolls.indexOf(s.rid))} strokeWidth={1.6}
                  dot={m.col_mode === 'bar' ? { r: 1.5 } : false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : <div className="small muted mx-cardempty">{w('baro.cards.cmpEmpty', {}, '행 머리글을 클릭해 롤을 선택하세요 (최대 5개)')}</div>}
      <div className="row small" style={{ gap: 8 }}>
        {series.map((s) => <span key={s.rid} style={{ color: col(rolls.indexOf(s.rid)), fontWeight: 700 }}>{rollLabel(s.rid, m.rows.map((x) => x.roll_id))}</span>)}
        <span className="muted">{w('baro.cards.cmpHelp', {}, '행 머리글 클릭으로 선택(최대 5개) · 셀 클릭 → ④ Bar 뷰 · 왼쪽 = bar 1 (먼저 쌓음)')}</span>
      </div>
    </div>
  );
}

/** 차례 2 걸음 8: Recharts' tooltip content in a 2판 window — draws nothing; says its lines in the frame's tooltip. */
function FrameTip({ active, payload, label, tip, at, head }: { active?: boolean; payload?: { name?: string; value?: unknown }[]; label?: unknown;
  tip: (lines: string[] | null, x: number, y: number) => void; at: { current: { x: number; y: number } }; head: (x: unknown) => string }) {
  const key = active && payload?.length ? `${String(label)}|${payload.map((p) => `${p.name}:${String(p.value)}`).join(',')}` : '';
  useEffect(() => {
    tip(key ? [head(label), ...(payload ?? []).map((p) => `${p.name ?? ''}: ${fmt(Number(p.value), 2)}`)] : null, at.current.x, at.current.y);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Summary of the selected rolls (≤ 5), or of every roll shown in the period when none is selected
 * (format of the former ④ roll-summary card). Trend = start↔end difference of the current index. */
export function RollSummary({ m, rolls, bars, from, to, err = null, onRetry, onLink }: {
  m: RollMatrix; rolls: string[]; bars: BarSummary[] | null; from: string | null; to: string | null;
  err?: string | null; onRetry?: () => void; onLink?: (l: NonNullable<ConclusionFragment['link']>) => void;
}) {
  const w = useWinWords(), wn = useWinWordsNode(); // (5단계 차례 2 걸음 13: the terms' words in a 2판 window — rc8's in the old frame, its JSX as it was)
  const target = rolls.length ? rolls.filter((r) => m.rows.some((x) => x.roll_id === r)) : m.rows.map((r) => r.roll_id);
  const names = target.map((r) => rollLabel(r, m.rows.map((x) => x.roll_id))).join('·') || w('baro.cards.outPeriod', {}, '(기간 밖)');
  const title = rolls.length ? w('baro.cards.sumPicked', { names }, `선택 롤 ${names}`) : w('baro.cards.sumShown', { n: target.length }, `표시 중 롤 ${target.length}개`);
  const rowIdx = new Set(target.map((r) => m.rows.findIndex((x) => x.roll_id === r)));
  const c = m.cells;
  const cells = c.uid.map((_, i) => i).filter((i) => rowIdx.has(c.row[i]));
  const shown = new Set(cells.map((i) => c.uid[i]));
  const lim = limitsFor(m.metric);
  const gradeDist = sumDist(target.map((r) => m.rows.find((x) => x.roll_id === r)?.grade_dist));
  // bars of the target rolls inside the period: valid ones from the matrix cells, NG segments by roll + time
  const tset = new Set(target);
  const inPeriod = (b: BarSummary) => !!b.start_time && (!from || b.start_time >= from) && (!to || b.start_time <= to);
  const valid = (bars ?? []).filter((b) => shown.has(b.uid) && b.status === 'valid' && b.usable);
  const ng = (bars ?? []).filter((b) => b.status === 'ng' && tset.has(b.roll_id) && inPeriod(b));
  const restartBars = (bars ?? []).filter((b) => shown.has(b.uid) && b.restarts > 0).length;
  const mismatch = (bars ?? []).filter((b) => shown.has(b.uid) && b.layer_mismatch);
  const refs = [...new Set((bars ?? []).filter((b) => shown.has(b.uid)).map((b) => b.ref_layers).filter((x): x is number => x != null))];
  const st = { ok: 0, caution: 0, warning: 0 };
  const isGrade = m.kind === 'grade'; // fix 13: the final grade — A = 정상, B = 주의, C 이하 = 경고
  if (isGrade) {
    cells.forEach((i) => {
      const v = c.value[i];
      if (!c.use[i] || v == null) return;
      if (v <= 1) st.ok++; else if (v <= 2) st.caution++; else st.warning++;
    });
  } else if (lim && m.kind !== 'categorical') {
    cells.forEach((i) => {
      if (!c.use[i] || c.value[i] == null) return;
      const s = status(c.sig[i] >= 0 && c.sig[i] < 2 ? 0 : c.value[i], lim);
      if (s !== 'na') st[s]++;
    });
  }
  const overlap = valid.map((b) => num(b.features, 'overlap_loss_um')).filter(Number.isFinite);
  const trends = target.map((rid) => {
    const r = m.rows.findIndex((x) => x.roll_id === rid);
    const vs = cells.filter((i) => c.row[i] === r && c.use[i] && c.value[i] != null).sort((a, b) => c.x0[a] - c.x0[b]).map((i) => c.value[i]!);
    if (m.kind === 'categorical' || vs.length < 3) return { rid, n: vs.length, diff: null, p90: null };
    const { slope } = linfit(vs.map((_, i) => i), vs);
    const s = [...vs].sort((a, b) => a - b);
    return { rid, n: vs.length, diff: slope * (vs.length - 1), p90: s[Math.min(s.length - 1, Math.floor(0.9 * s.length))] };
  });
  const counts: Record<string, number> = {};
  valid.forEach((b) => { (b.shape_kinds.length ? b.shape_kinds : ['normal']).forEach((k) => { counts[k] = (counts[k] ?? 0) + 1; }); });
  const order = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  return (
    <div className="panel" data-testid="roll-summary">
      <span className="panel-title" data-testid="roll-summary-title">{wn('baro.cards.sumTitle', { what: title }, <>{title} 요약</>)}</span>
      <RollConclusion m={m} rolls={target} onLink={onLink} />
      {!bars ? <LoadState err={err} onRetry={onRetry} compact /> : (
        <>
          <div className="cards">
            <div className="card" data-testid="sum-status"><div className="k">{wn('baro.cards.status', { label: m.label }, <>정상 / 주의 / 경고 ({m.label})</>)}</div><div className="v">{isGrade || (lim && m.kind !== 'categorical') ? `${st.ok} / ${st.caution} / ${st.warning}` : '–'}</div><div className="s">{isGrade ? w('baro.cards.statusGrade', { n: st.ok + st.caution + st.warning }, `A / B / C 이하 · bar ${st.ok + st.caution + st.warning}`) : <>확정(t 값 &gt; {appSettings().t_min})만 색 반영 · bar {valid.length}</>}</div></div>
            <div className="card" data-testid="sum-ng"><div className="k">{w('baro.cards.ng', {}, 'NG 세그먼트 · 재시작 bar')}</div><div className="v" style={{ color: ng.length ? 'var(--ng)' : undefined }}>{ng.length} · {restartBars}</div><div className="s">{w('baro.cards.ngOut', {}, '통계·추세 제외')}</div></div>
            <div className="card"><div className="k">{w('baro.cards.mismatch', {}, '층수 불일치')}</div><div className="v" style={{ color: mismatch.length ? 'var(--st-caution)' : undefined }}>{mismatch.length}</div><div className="s">{wn('baro.cards.mismatchRef', { n: refs.join('/') || '–' }, <>정상 층수 {refs.join('/') || '–'}층 · 풀링 제외</>)}</div></div>
            <div className="card" data-testid="sum-grade"><div className="k">{w('baro.cards.grades', {}, '최종 등급 분포 · 품질 점수')}</div>
              <div className="v"><GradeDistBar dist={gradeDist} width={90} height={10} cut={currentCut()} /></div>
              <div className="s">{gradeDist?.n ? `bar ${gradeDist.n} · A ${gradeDist.counts.A} · B ${gradeDist.counts.B} · C ${gradeDist.counts.C} · D ${gradeDist.counts.D}${gradeDist.counts.E ? ` · E ${gradeDist.counts.E}` : ''} · ${w('baro.cards.score', { v: fmt(gradeDist.score, 0) }, `점수 ${fmt(gradeDist.score, 0)}`)}` : w('baro.cards.noGrade', {}, '등급 없음')}</div></div>
            <div className="card"><div className="k">{w('baro.cards.overlap', {}, '겹침 손실 최대')}</div><div className="v">{overlap.length ? fmt(Math.max(...overlap), 1) : '–'}<span className="u">µm</span></div></div>
            {trends.map((t) => (
              <div className="card" key={t.rid} data-testid="sum-trend">
                <div className="k">{wn('baro.cards.trend', { roll: rollLabel(t.rid, m.rows.map((x) => x.roll_id)), label: m.label }, <>{rollLabel(t.rid, m.rows.map((x) => x.roll_id))} 시작↔끝 추세 차 · {m.label}</>)}</div>
                <div className="v">{t.diff == null ? (m.kind === 'categorical' ? '–' : w('baro.cards.fewBars', {}, 'bar 부족(n<3)')) : `${t.diff >= 0 ? '+' : ''}${fmt(t.diff, 2)}`}{t.diff != null && <span className="u">{m.unit}</span>}</div>
                <div className="s">{t.p90 != null ? `p90 ${fmt(t.p90, 2)} · n=${t.n}` : `n=${t.n}`}</div>
              </div>
            ))}
          </div>
          <span className="panel-title" style={{ marginTop: 6 }}>{w('baro.cards.shapes', {}, '형상 유형 분포 (bar 수, 복합은 중복 집계)')}</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11 }}>
            {order.map(([k, n]) => (
              <div key={k} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <ShapeIcon kind={k} size={18} />
                <span style={{ minWidth: 84, whiteSpace: 'nowrap' }} className="muted">{w(`baro.shape.${k}`, {}, SHAPE_KO[k] ?? catName(k))}</span>
                <div className="bar-h"><div style={{ width: `${(100 * n) / Math.max(1, valid.length)}%`, background: SHAPE_COLOR[k] }} /></div>
                <span style={{ width: 20, textAlign: 'right' }}>{n}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** G9: the rolls' one-line conclusion (L rules; up to CONCL_MAX rolls — each reads its bars' events). */
const CONCL_MAX = 5;
function RollConclusion({ m, rolls, onLink }: { m: RollMatrix; rolls: string[]; onLink?: (l: NonNullable<ConclusionFragment['link']>) => void }) {
  const wn = useWinWordsNode(); // (5단계 차례 2 걸음 13: the terms' words in a 2판 window — rc8's in the old frame, its JSX as it was)
  const on = rolls.length > 0 && rolls.length <= CONCL_MAX && !!m.equip_id;
  const host = useWinData(); // (5단계 차례 2: a 2판 window gives the answer — the frame's store asked it; the old frame asks as before)
  const [own] = useAsync(() => (on && !host ? api.rollConclusion(m.equip_id, { product: m.product, rolls }) : Promise.resolve(null)), [m.equip_id, m.product, rolls.join(','), on, !!host]);
  const r = host ? ((host.concl?.data ?? null) as typeof own) : own;
  if (!on) return rolls.length > CONCL_MAX ? <div className="small muted" data-testid="roll-conclusion-many">{wn('baro.cards.conclMany', { n: CONCL_MAX }, <>롤을 {CONCL_MAX}개까지 고르면 한 줄 결론</>)}</div> : null;
  return r ? <FragmentLine frags={r.fragments} onLink={onLink} testid="roll-conclusion" /> : null;
}

/** C9 롤 비교: each roll's mean of the matrix value ± 95 % CI (bars of the period, NG and unusable left out) and how
 *  the bar-to-bar variance splits into 롤 (between the roll means) and bar (within the rolls). One model on ③ —
 *  the 설비 · 제품 모델 shares are in ② 설비 비교. */
/** The rolls' means ± 95 % CI, the roll share and their range (pure — RollStats's numbers; rc5 #4: 롤 비교's blocks share one scale). */
export function rollStatsOf(m: RollMatrix) {
  const c = m.cells;
  const per = m.rows.map((row, r) => {
    const v: number[] = [];
    for (let i = 0; i < c.uid.length; i++) if (c.row[i] === r && c.use[i] && c.value[i] != null && !(c.flags[i] & FLAG.NG)) v.push(c.value[i]!);
    const n = v.length, mean = n ? v.reduce((a, b) => a + b, 0) / n : NaN;
    const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : NaN;
    return { roll: row.roll_id, n, mean, ci: n > 1 ? (1.96 * sd) / Math.sqrt(n) : NaN, v };
  }).filter((x) => x.n > 0);
  const all = per.flatMap((x) => x.v), g = all.length ? all.reduce((a, b) => a + b, 0) / all.length : NaN;
  const ssT = all.reduce((a, b) => a + (b - g) ** 2, 0), ssR = per.reduce((a, x) => a + x.n * (x.mean - g) ** 2, 0);
  const lo = per.reduce((a, x) => Math.min(a, x.mean - (Number.isFinite(x.ci) ? x.ci : 0)), Infinity), hi = per.reduce((a, x) => Math.max(a, x.mean + (Number.isFinite(x.ci) ? x.ci : 0)), -Infinity);
  return { per, all, g, shareR: ssT > 0 ? ssR / ssT : 0, lo, hi };
}

export function RollStats({ m, fill = false, domain, dot }: { m: RollMatrix; fill?: boolean; /** rc5 #4: the scale shared by 롤 비교's blocks (none: its own — the old frame) */ domain?: [number, number];
  /** rc5 #4: the group's colour for its means (none: rc8's) */ dot?: string }) {
  const w = useWinWords(), wn = useWinWordsNode(); // (5단계 차례 2 걸음 13: the terms' words in a 2판 window — rc8's in the old frame, its JSX as it was)
  const { pc } = usePaint(); // (차례 2 걸음 12 — the old frame: rc8's colours)
  // (차례 2 걸음 12 · `fill` — a 2판 window: drawn at the box's own size, not rc8's 360 × 120 picture scaled — its words stay 12 px)
  const box = useRef<HTMLDivElement | null>(null);
  const [sz, setSz] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!fill || !el) return undefined;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSz({ w: Math.max(240, Math.floor(r.width)), h: Math.max(120, Math.floor(r.height)) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fill]);
  // (차트 조작 대조표 '롤 비교' 빠짐 → 됨: cardZoom — the rolls across · the value axis on its left (Shift + wheel · the zoom key there) · Home)
  const st0 = m.kind === 'categorical' ? null : rollStatsOf(m), nPer = st0?.per.length ?? 0;
  const W = sz?.w ?? 360, H = sz?.h ?? 120, P = fill ? 48 : 28;
  const z = useCardZoom({ full: [0, Math.max(1, nPer - 1)], plotX: P, plotW: W - 2 * P, valueW: P, name: 'rollstats', minSpan: 1 });
  if (!st0) return null;
  const st = st0, { per, all, g, shareR } = st;
  if (per.length < 2) return null;
  const base = domain ?? [st.lo, st.hi], [lo, hi] = z.zoomV(base[0], base[1]); // (K-1: no spread call)
  const X = (i: number) => P + ((i - z.a) / Math.max(1e-9, z.b - z.a)) * (W - 2 * P), inX = (i: number) => i >= z.a - 1e-9 && i <= z.b + 1e-9;
  const Y = (v: number) => H - 18 - ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo || 1)) * (H - 30);
  const ids = m.rows.map((x) => x.roll_id);
  const pic = (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={fill ? { display: 'block' } : { maxWidth: '100%', height: 'auto' }} role="img" aria-label={w('baro.cards.statsAria', {}, '롤 평균과 신뢰구간')}> {/* (narrows with its card at 1366) */}
      <text x={2} y={Y(hi) + 3} fontSize={8} fill={pc('chart-note', '#8A93A0')}>{fmt(hi, 2)}</text><text x={2} y={Y(lo) + 3} fontSize={8} fill={pc('chart-note', '#8A93A0')}>{fmt(lo, 2)}</text>
      <line x1={P} x2={W - P} y1={Y(g)} y2={Y(g)} stroke="var(--border)" strokeDasharray="3 2" />
      {per.map((x, i) => !inX(i) ? null : (
        <g key={x.roll} data-testid="roll-stats-pt">
          {Number.isFinite(x.ci) && <line x1={X(i)} x2={X(i)} y1={Y(x.mean - x.ci)} y2={Y(x.mean + x.ci)} stroke={pc('chart-mark-muted', '#5B6470')} strokeWidth={2} />}
          <circle cx={X(i)} cy={Y(x.mean)} r={3.5} fill={dot ?? pc('baro-compare-0', '#1F5FBF')}><title>{`${rollLabel(x.roll, ids)}: ${fmt(x.mean, 3)} ± ${fmt(x.ci, 3)} ${m.unit} (bar ${x.n})`}</title></circle>
          <text x={X(i)} y={H - 4} fontSize={8} textAnchor="middle" fill={pc('chart-tick', '#5B6470')}>{rollLabel(x.roll, ids).split(' ')[0]}</text>
        </g>))}
    </svg>
  );
  return (
    <div className="panel" data-testid="roll-stats" data-share-roll={shareR.toFixed(3)}>
      <span className="panel-title">{wn('baro.cards.statsTitle', { label: m.label }, <>롤 비교 — {m.label} 롤 평균 ± 95 % CI</>)}</span>
      <div className="small muted">{wn('baro.cards.statsShare', { r: Math.round(shareR * 100), b: Math.round((1 - shareR) * 100), nb: all.length, nr: per.length }, <>변동 몫: 롤 {Math.round(shareR * 100)} % · bar {Math.round((1 - shareR) * 100)} % (bar {all.length}개, 롤 {per.length}개 · 설비·제품 모델 몫은 ② 설비 비교)</>)}</div>
      {fill ? <div ref={(el) => { box.current = el; z.ref(el); }} data-zoom-guard data-testid="roll-stats-nav" data-range={z.rangeAttr} data-vz={z.vz} style={{ flex: '1 1 auto', minHeight: 120, overflow: 'hidden', touchAction: 'none' }}>{sz && pic}</div> : pic}
    </div>
  );
}
