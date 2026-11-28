// ④ 상면 겹침 그림 (PLAN B7; D2 2.14): the all-layer intersection seen from above — the design rectangle (dashed)
// and the intersection, its deviation from the rectangle drawn enlarged (the same idea as the 3D's 편차 확대); each
// edge coloured by the layer that makes it, a click selects that layer on ④. Only fetched when the panel is open.
import { useState } from 'react';
import { api, type BarDetail } from '../../api';
import { useAsync } from '../../hooks';
import { fmt } from '../../lib/format';
import { useBarDataset, useBarSet, useBarUI } from '../../lib/barHost';
import { useWinHosted } from '../../lib/winOpt';

const S = 220, HALF = 90;

export function OverlapView({ detail }: { detail: BarDetail }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="overlap-fold" data-testid="overlap-view" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="small" style={{ cursor: 'pointer' }}><b>상면 겹침</b> (모든 층의 교집합 — 변을 누르면 그 층)</summary>
      {open && <OverlapBody detail={detail} />}
    </details>
  );
}

/** (6단계 상면 겹침: the drawing itself — a 2판 window hosts it open; the layer · the data set through the window's host) */
export function OverlapBody({ detail }: { detail: BarDetail }) {
  const ds = useBarDataset();
  const hosted = useWinHosted();
  const [r, err, loading] = useAsync(() => api.overlap(detail.uid, ds), [detail.uid, ds]);
  const set = useBarSet();
  const sel = useBarUI('selectedLayer');
  if (err) return <div className="small warn-txt">{err}</div>;
  if (loading) return <div className="small muted">계산 중…</div>;
  if (!r) return <div className="small muted" data-testid="overlap-none">층들이 겹치지 않음 (교집합 없음)</div>;
  const a = Math.max(...r.design.map((p) => Math.abs(p[0]))), b = Math.max(...r.design.map((p) => Math.abs(p[1])));
  // the deviation from the rectangle enlarged (the largest ≈ 12 % of the drawing): an axis is enlarged where the vertex
  // lies near that side (within 10 % of the half side), else drawn to scale along the side
  const nearX = (x: number) => Math.abs(Math.abs(x) - a) < 0.1 * a, nearY = (y: number) => Math.abs(Math.abs(y) - b) < 0.1 * b;
  const dev = Math.max(1e-6, ...r.polygon.flatMap(([x, y]) => [nearX(x) ? Math.abs(Math.abs(x) - a) : 0, nearY(y) ? Math.abs(Math.abs(y) - b) : 0]));
  // (6단계 걸음 12 — review S6-5 §4 ②: a 2판 window never shrinks the deviation (×1 at least — the drawing's point is to show it);
  //  rc8's own reckoning as it was)
  const k = hosted ? Math.max(1, (0.12 * 2 * HALF) / dev) : (0.12 * 2 * HALF) / dev;
  const map = ([x, y]: number[]): [number, number] => {
    const mx = nearX(x) ? Math.sign(x) * (HALF + k * (Math.abs(x) - a)) : (x / a) * HALF;
    const my = nearY(y) ? Math.sign(y) * (HALF + k * (Math.abs(y) - b)) : (y / b) * HALF;
    return [S / 2 + mx, S / 2 - my];
  };
  const z = detail.layers.layer_idx;
  const selLayer = sel != null ? z[sel] : null;
  const pts = r.polygon.map(map);
  const hue = (i: number) => `hsl(${(i * 67) % 360},65%,42%)`;
  return (
    <div className="small" data-testid="overlap-body" data-edges={r.edges.length} data-k={k} style={hosted ? { height: '100%', display: 'flex', flexDirection: 'column' } : undefined}>
      {/* (걸음 12 — S6-5 §4 ①: a 2판 window fits the drawing to its short side — the same viewBox, scaled; rc8's 220 px as it was) */}
      <svg width={hosted ? undefined : S} height={hosted ? undefined : S} viewBox={`0 0 ${S} ${S}`} style={hosted ? { flex: '1 1 auto', minHeight: 0, width: '100%' } : undefined} role="img" aria-label="상면 겹침">
        <rect x={S / 2 - HALF} y={S / 2 - HALF} width={2 * HALF} height={2 * HALF} fill="none" stroke="#9AA3AF" strokeDasharray="4 3" />
        <polygon points={pts.map((p) => p.join(',')).join(' ')} fill="rgba(31,95,191,0.08)" stroke="none" />
        {r.edges.map((e, i) => {
          const idx: number[] = [];
          for (let j = e.from; ; j = (j + 1) % pts.length) { idx.push(j); if (j === e.to) break; if (idx.length > pts.length) break; }
          const d = idx.map((j, q) => `${q ? 'L' : 'M'}${pts[j][0].toFixed(1)} ${pts[j][1].toFixed(1)}`).join(' ');
          const on = selLayer === e.layer;
          return (
            <path key={i} d={d} fill="none" stroke={hue(i)} strokeWidth={on ? 4 : 2.2} style={{ cursor: 'pointer' }} data-testid="overlap-edge" data-layer={e.layer}
              onClick={() => { const j = z.indexOf(e.layer); if (j >= 0) set({ selectedLayer: j }); }}>
              <title>{`${e.layer}층 — 이 변을 만든 층 (길이 ${fmt(e.length_um / 1000, 2)} mm) · 누르면 그 층`}</title></path>);
        })}
      </svg>
      <div className="muted">넓이 유지 {fmt(r.area_kept * 100, 2)} % · 편차 ×{fmt(k, k >= 10 ? 0 : 1)} (점선 = 설계 사각형) · 변 {r.edges.length}개를 만든 층:{' '}
        {hosted /* (6단계 걸음 12 — S6-5 §4: a 2판 window — each number presses as an edge does: the group's layer) */
          ? [...new Set(r.edges.map((e) => e.layer))].sort((x, y) => x - y).map((L, i) => (
            <span key={L}>{i ? ', ' : ''}<button type="button" className="linklike" data-testid="overlap-layer" data-layer={L}
              onClick={() => { const j = z.indexOf(L); if (j >= 0) set({ selectedLayer: j }); }}>{L}</button></span>))
          : [...new Set(r.edges.map((e) => e.layer))].sort((x, y) => x - y).join(', ')}층</div>
    </div>
  );
}
