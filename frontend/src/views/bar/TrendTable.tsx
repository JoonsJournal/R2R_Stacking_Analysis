// ④ 구간 표 (PLAN bar 1.5, T5): the bar's trend segments (not the flat ones) in layer order — lane, layers,
// direction and slope, change, margin used, share of the index, pattern; a row = choose the segment (the same as a
// click on the rail). With a segment chosen: the other lanes' trends over the same layers (≥ 50 % overlap).
import type { BarDetail, BarSegments, TrendSegment } from '../../api';
import { fmt } from '../../lib/format';
import { L } from '../../lib/labels';
import { PATTERN_KO } from '../../lib/marks';
import { chooseSeg, isTrend, overlapping, releaseSeg, sameSeg } from '../../lib/trend';
import { useBarNow, useBarSet, useBarUI } from '../../lib/barHost';
import { Fold } from './Panels';

export function TrendTable({ detail, segs, open = false }: { detail: BarDetail; segs: BarSegments | null; open?: boolean }) {
  const selSeg = useBarUI('selSeg'); // (S7-56b §1-2 · B14: the window's host in a 2판 window — the old store otherwise)
  const set = useBarSet();
  const now = useBarNow();
  const rows = (segs?.segments ?? []).filter(isTrend).sort((a, b) => a.k_start - b.k_start || a.metric.localeCompare(b.metric));
  const z = detail.layers.layer_idx;
  const pick = (s: TrendSegment) => { const u = { sectionMode: now('sectionMode'), layerRange: now('layerRange'), selSeg: now('selSeg') }; set(sameSeg(u.selSeg, s) ? releaseSeg(u.selSeg) : chooseSeg(s, z, u)); };
  const others = selSeg ? overlapping(segs?.segments ?? [], selSeg) : [];
  const sg = (v: number | null, d = 1) => (v == null ? '–' : `${v >= 0 ? '+' : ''}${fmt(v, d)}`);
  return (
    <Fold id="trend-table" open={open} title={`추세 (Trend) — 구간 ${rows.length}개`}>
      {!rows.length ? <div className="small muted" data-testid="trend-none">추세 구간 없음 (모든 지표가 유지)</div> : (
        <table className="tbl small" data-testid="trend-table">
          <thead><tr><th>지표</th><th>층 범위</th><th>방향·기울기</th><th>변화량</th><th>마진 소모</th><th>지수 몫</th><th>모양</th></tr></thead>
          <tbody>
            {rows.map((s, i) => (
              <tr key={i} data-testid="trend-row" data-metric={s.metric} data-chosen={sameSeg(selSeg, s) ? 1 : 0}
                className={sameSeg(selSeg, s) ? 'sel' : undefined} style={{ cursor: 'pointer', opacity: s.class.startsWith('weak') ? 0.6 : 1 }} onClick={() => pick(s)}>
                <td>{L(s.metric)}</td>
                <td>{s.k_start}~{s.k_end}</td>
                <td>{s.class === 'jitter_up' ? '흔들림 ↑' : `${s.slope_um_per_100 >= 0 ? '▲' : '▼'} ${sg(s.slope_um_per_100)} µm/100층`}</td>
                <td>{sg(s.delta_um)} µm</td>
                <td>{s.margin_pp == null ? '–' : `${fmt(Math.abs(s.margin_pp), 1)} %p`}</td>
                <td>{s.index_share == null ? '–' : `${fmt(s.index_share, 0)} %`}</td>
                <td>{PATTERN_KO[s.pattern] ?? s.pattern}{s.pattern_cam ? ` (${s.pattern_cam})` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {selSeg && (
        <div className="small" data-testid="trend-overlap" style={{ marginTop: 6 }}>
          <b>같은 층 범위의 다른 추세</b> ({selSeg.k0}~{selSeg.k1}층):{' '}
          {others.length ? others.map((s, i) => (
            <button key={i} type="button" className="btn sm" data-testid="trend-overlap-item" onClick={() => pick(s)}>
              {L(s.metric)} {s.k_start}~{s.k_end} {sg(s.slope_um_per_100)}</button>
          )) : <span className="muted">없음</span>}
          <button type="button" className="btn sm" style={{ marginLeft: 6 }} data-testid="trend-release" onClick={() => set(releaseSeg(now('selSeg')))}>선택 해제</button>
        </div>
      )}
    </Fold>
  );
}
