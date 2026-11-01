// Bottom cards of ② (wire_02_roll): colour legend with floor / caution / warning ticks, cell markers,
// selected-roll profile comparison (up to 5 rolls).
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { RollMatrix } from '../../api';
import type { Limits } from '../../lib/colors';
import { fmt, SHAPE_KO } from '../../lib/format';
import { COMPARE_COLORS, DIV_STOPS, type Scale, SEQ_STOPS, shapeCss } from '../../lib/matrixColor';
import { axisLabel, FLAG } from './matrixUtil';

export function Legend({ m, scale, lim }: { m: RollMatrix; scale: Scale | null; lim: Limits | null }) {
  if (m.kind === 'categorical') {
    const kinds = [...new Set(m.cells.shape)].filter((k) => k !== 'unusable');
    return (
      <div className="panel">
        <span className="panel-title">색 범례 — 형상 유형 (범주)</span>
        <div className="row small" style={{ gap: 10 }}>
          {kinds.map((k) => <span key={k} className="row" style={{ gap: 4 }}><span className="sw" style={{ background: shapeCss(k) }} />{SHAPE_KO[k] ?? k}</span>)}
        </div>
      </div>
    );
  }
  const W = 300;
  const div = m.kind === 'diverging';
  const stops = div ? DIV_STOPS : SEQ_STOPS;
  const xs = (v: number) => (scale ? Math.max(0, Math.min(W, ((v - scale.lo) / (scale.hi - scale.lo)) * W)) : 0);
  const inv = (x: number) => (m.lower_is_worse ? W - x : x);
  const ticks: [number, string, string][] = [];
  const signs = div ? [-1, 1] : [1];
  if (m.floor != null) signs.forEach((s) => ticks.push([s * m.floor!, '#1C1F24', `하한 ${fmt(s * m.floor!, 2).replace(/\.?0+$/, '')}`]));
  if (lim) signs.forEach((s) => {
    ticks.push([s * lim.caution, '#B45309', `주의 ${s * lim.caution}`]);
    ticks.push([s * lim.warning, '#B91C1C', `경고 ${s * lim.warning}`]);
  });
  const inRange = ticks.filter(([v]) => scale && v >= scale.lo && v <= scale.hi);
  return (
    <div className="panel">
      <span className="panel-title">색 범례 — {m.label} ({div ? '발산형, 0 중심' : '순차'})</span>
      <svg viewBox={`0 0 ${W} 44`} style={{ width: '100%', height: 'auto' }} role="img" aria-label="색 막대와 기준값 눈금">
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
        {div ? '파랑 = −, 흰색 = 0, 빨강 = +' : m.lower_is_worse ? '낮을수록 진함(나쁨)' : '클수록 진함'} · 단위 {m.unit || '무차원'}
        {' · '}부호 있는 지수(Scale-profile, Parity, Tilt 성분)는 0 중심 발산형, 형상 유형은 범주색으로 자동 전환
      </span>
    </div>
  );
}

export function CellLegend({ m }: { m: RollMatrix }) {
  const ngOwn = m.col_mode === 'cum' && m.axis.ng_consumed;
  return (
    <div className="panel">
      <span className="panel-title">셀 표시</span>
      <div className="mx-celllegend">
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="#F2A65A" /><path d="M0 3 Q0 0 3 0 L11 0 L0 11 Z" fill="#5B6470" /></svg>
        <span>재시작 있었던 bar — 좌상단 삼각형. 셀 색은 완주분, 중단분(NG)은 툴팁 목록{ngOwn ? '' : ' · [누적 층수] 보기에서는 별도 회색 셀'}</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="rgba(156,163,175,0.35)" /><text x="13" y="13" fontSize="8" textAnchor="middle" fill="#5B6470">NG</text></svg>
        <span>NG 세그먼트 — {ngOwn ? '자기 층수 폭의 반투명 회색 셀 (웹 소비로 계산 중, 설정 count_ng_layers_as_consumed)' : '[누적 층수] 보기에서만 칸을 차지'}</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect x="1" y="1" width="24" height="18" rx="3" fill="#F2A65A" stroke="#1C1F24" strokeDasharray="3 2" /></svg>
        <span>층수 불일치 — 점선 테두리 (툴팁에 N/기준층)</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="#F2A65A" /><text x="20" y="9" fontSize="9" textAnchor="middle" fill="#1C1F24" fontWeight="700">?</text></svg>
        <span>epoch 불확실 — 우상단 ? · 보라 점선 = 행 사이 epoch 변경</span>
        <svg viewBox="0 0 26 20" aria-hidden="true"><rect width="26" height="20" rx="3" fill="#F2A65A" opacity="0.45" /></svg>
        <span>흐린 셀 — 약한 신호 / 유의하지 않음 (토글)</span>
      </div>
    </div>
  );
}

export function RollCompare({ m, rolls }: { m: RollMatrix; rolls: string[] }) {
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
      <span className="panel-title">선택 롤 프로파일 비교</span>
      {m.kind === 'categorical' ? <div className="small muted mx-cardempty">형상 유형은 선 비교 없음 — 연속 지수를 고르세요</div> : series.length ? (
        <div style={{ height: 140 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="#EEF0F3" />
              <XAxis dataKey="x" type="number" reversed domain={[0, m.axis.max]} tick={{ fontSize: 9 }} tickFormatter={(x) => axisLabel(m, m.col_mode === 'bar' ? Math.floor(x) : x)} />
              <YAxis tick={{ fontSize: 9 }} width={44} />
              <Tooltip formatter={(v) => fmt(Number(v), 2)} labelFormatter={(x) => `위치 ${axisLabel(m, m.col_mode === 'bar' ? Math.floor(Number(x)) : Number(x))}`} />
              {series.map((s) => (
                <Line key={s.rid} data={s.pts} dataKey="y" name={s.rid} stroke={COMPARE_COLORS[rolls.indexOf(s.rid) % 5]} strokeWidth={1.6}
                  dot={m.col_mode === 'bar' ? { r: 1.5 } : false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : <div className="small muted mx-cardempty">행 머리글을 클릭해 롤을 선택하세요 (최대 5개)</div>}
      <div className="row small" style={{ gap: 8 }}>
        {series.map((s) => <span key={s.rid} style={{ color: COMPARE_COLORS[rolls.indexOf(s.rid) % 5], fontWeight: 700 }}>{s.rid}</span>)}
        <span className="muted">행 머리글 클릭으로 선택(최대 5개) · 셀 클릭 → ③ Bar 뷰 · 오른쪽 = bar 1</span>
      </div>
    </div>
  );
}
