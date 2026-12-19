// rc10 #29 · 차례 20 (U-187): Bar 성분 '결과' — above rc8's 추세 표 the same rows as bars on one layer strip: a lane per metric ·
// a bar from k_start to k_end · colour = the rail's (red up · blue down · faint = weak · grey dashed = jitter — lib/trend segStyle)
// · height = the margin used (|margin_pp| — the tallest = the largest of the rows) · pressed → the segment chosen (as a row).
import { useEffect, useRef, useState } from 'react';
import type { BarDetail, BarSegments, TrendSegment } from '../api';
import { t } from '../core/terms';
import { useBarNow, useBarSet, useBarUI } from '../lib/barHost';
import { fmt } from '../lib/format';
import { L } from '../lib/labels';
import { chooseSeg, releaseSeg, sameSeg, segStyle } from '../lib/trend';
import { layerX, marginH, trendLanes, trendRows } from './trendStrip';

const NAME_W = 120, LANE_H = 16, BAR_MAX = 12, SX = 4;

export function TrendStrip({ detail, segs }: { detail: BarDetail; segs: BarSegments | null }) {
  const box = useRef<HTMLDivElement | null>(null), [cw, setCw] = useState(300);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setCw(el.clientWidth)); ro.observe(el); setCw(el.clientWidth); return () => ro.disconnect(); }, []);
  const selSeg = useBarUI('selSeg'), set = useBarSet(), now = useBarNow();
  const rows = trendRows(segs?.segments ?? []), lanes = trendLanes(rows);
  if (!rows.length) return null;
  const z = detail.layers.layer_idx;
  let lo = Infinity, hi = -Infinity;
  for (const v of z) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) { lo = 1; hi = 1; }
  const W = Math.max(80, cw - NAME_W - 8 - 2 * SX), X = (k: number) => layerX(k, lo, hi, SX, W);
  const mMax = rows.reduce((a, s) => Math.max(a, s.margin_pp == null ? 0 : Math.abs(s.margin_pp)), 0);
  const pick = (s: TrendSegment) => { const u = { sectionMode: now('sectionMode'), layerRange: now('layerRange'), selSeg: now('selSeg') }; set(sameSeg(u.selSeg, s) ? releaseSeg(u.selSeg) : chooseSeg(s, z, u)); };
  return (
    <div ref={box} data-testid="trend-strip" data-n={rows.length} data-lo={lo} data-hi={hi} data-x0={SX} data-w={W} data-mmax={mMax} style={{ margin: '4px 0 8px' }}>
      <div style={{ display: 'grid', gridTemplateColumns: `${NAME_W}px auto`, columnGap: 8, alignItems: 'center' }}>
        {lanes.map((m) => [
          <span key={`n${m}`} className="t-label" title={L(m)} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{L(m)}</span>,
          <svg key={`l${m}`} width={W + 2 * SX} height={LANE_H} data-testid="trend-strip-lane" data-metric={m} style={{ display: 'block' }}>
            <line x1={SX} x2={SX + W} y1={LANE_H - 1} y2={LANE_H - 1} stroke="currentColor" strokeOpacity={0.2} />
            {rows.filter((s) => s.metric === m).map((s) => { const st = segStyle(s, true), h = marginH(s.margin_pp, mMax, BAR_MAX), x1 = X(s.k_start), x2 = Math.max(x1 + 2, X(s.k_end)), on = sameSeg(selSeg, s);
              return <rect key={s.k_start} data-testid="trend-strip-seg" data-metric={s.metric} data-from={s.k_start} data-to={s.k_end} data-class={s.class} data-slope={s.slope_um_per_100} data-margin={s.margin_pp ?? ''}
                data-color={st?.color ?? ''} data-h={h} x={x1} y={LANE_H - 1 - h} width={x2 - x1} height={h} fill={st?.color ?? '#9AA3AF'} fillOpacity={st?.opacity ?? 1}
                stroke={on ? 'var(--text-1, currentColor)' : st?.dash ? (st?.color ?? '#9AA3AF') : 'none'} strokeWidth={on ? 1.5 : 1} strokeDasharray={!on && st?.dash ? st.dash : undefined} style={{ cursor: 'pointer' }} onClick={() => pick(s)}>
                <title>{`${L(s.metric)} · ${s.k_start}~${s.k_end} · ${s.slope_um_per_100 >= 0 ? '+' : ''}${fmt(s.slope_um_per_100, 1)} µm/100 · ${s.margin_pp == null ? '–' : `${fmt(Math.abs(s.margin_pp), 1)} %p`}`}</title></rect>; })}
          </svg>])}
        <span />
        <div className="t-label" style={{ display: 'flex', justifyContent: 'space-between', padding: `0 ${SX}px`, color: 'var(--text-2)' }}><span>{t('baro.tstrip.layer', { n: lo })}</span><span>{t('baro.tstrip.layer', { n: hi })}</span></div>
      </div>
      <div className="t-label" data-testid="trend-strip-read" style={{ color: 'var(--text-2)' }}>{t('baro.tstrip.read')}</div>
    </div>);
}
