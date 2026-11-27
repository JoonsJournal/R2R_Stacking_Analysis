// ④ 층 분해 그림 (PLAN bar 2.3, X3): the selected layer (or the playback head) drawn six times side by side —
// [실제] = [이동] + [간격] + [회전] + [전단] + [국부] — each the design rectangle with an arrow at every corner (that
// component's displacement), one arrow scale for all six and its ruler; the numbers under each.
import type { BarDetail } from '../../api';
import { type Component, COMPONENTS, cornerXi, part } from '../../lib/components';
import { fmt } from '../../lib/format';
import { cornerArms, CORNERS } from '../../lib/geometry';
import { useBarUI } from '../../lib/barHost';
import { useUI } from '../../store';

const NAME: Record<'actual' | Component, string> = { actual: 'Datum 상대값', translation: '이동', scale: '간격', rotation: '회전', shear: '전단', residual: '국부' };

export function LayerSplit({ detail }: { detail: BarDetail }) {
  const sel = useBarUI('selectedLayer'); // (6단계: 층 상세's 분해 — the window's host in a 2판 window)
  const play = useUI((s) => s.playLayer);
  const L = detail.layers;
  const n = L.layer_idx.length;
  const k = play ?? sel;
  if (k == null || k >= n) return <div className="small muted">층을 고르면 그 층의 분해가 보입니다</div>;
  const xi = cornerXi(cornerArms(detail.nominal));
  const actual = CORNERS.map((c) => [L.d[`${c}_x`][k], L.d[`${c}_y`][k]] as [number, number]);
  const panels: { key: 'actual' | Component; v: [number, number][] }[] = [
    { key: 'actual', v: actual }, ...COMPONENTS.map((c) => ({ key: c, v: [0, 1, 2, 3].map((i) => part(L, xi, c, i, k)) })),
  ];
  const m = Math.max(1e-9, ...panels.flatMap((p) => p.v.map(([x, y]) => Math.hypot(x, y))).filter(Number.isFinite));
  const W = 74, pad = 16, scale = (W / 2 - pad + 6) / m;
  const ruler = niceRuler(m);
  const text = (p: (typeof panels)[number]) => {
    switch (p.key) {
      case 'translation': return `MD ${fmt(L.tx[k], 2)} · CD ${fmt(L.ty[k], 2)}`;
      case 'scale': return `Δx ${fmt(L.dx[k], 2)} · Δy ${fmt(L.dy[k], 2)}`;
      case 'rotation': return `R ${fmt(L.rot[k], 2)}`;
      case 'shear': return `S ${fmt(L.shear[k], 2)}`;
      default: return `최대 ${fmt(Math.max(...p.v.map(([x, y]) => Math.hypot(x, y))), 2)}`;
    }
  };
  return (
    <div data-testid="layer-split" data-layer={L.layer_idx[k]}>
      <div className="row small" style={{ gap: 2, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {panels.map((p, j) => (
          <div key={p.key} style={{ textAlign: 'center', width: W }} data-testid="split-panel" data-key={p.key}>
            <div className="small"><b>{NAME[p.key]}</b>{j === 0 ? ' =' : j < panels.length - 1 ? ' +' : ''}</div>
            <svg width={W} height={W} role="img" aria-label={`${NAME[p.key]} 성분`}>
              <rect x={pad} y={pad} width={W - 2 * pad} height={W - 2 * pad} fill="none" stroke="var(--border)" />
              {p.v.map(([dx, dy], i) => {
                const cx = W / 2 + xi[i][0] * (W / 2 - pad), cy = W / 2 - xi[i][1] * (W / 2 - pad);
                return Number.isFinite(dx) && Number.isFinite(dy)
                  ? <line key={i} x1={cx} y1={cy} x2={cx + dx * scale} y2={cy - dy * scale} stroke={p.key === 'actual' ? '#1C1F24' : '#C2410C'} strokeWidth={1.8} />
                  : null;
              })}
            </svg>
            <div className="small muted" style={{ fontSize: 10 }}>{text(p)}</div>
          </div>
        ))}
      </div>
      <div className="row small muted" style={{ gap: 4 }}>
        {L.layer_idx[k]}층 · 화살표 축척 공통
        <svg width={ruler * scale + 4} height={8}><line x1={2} x2={2 + ruler * scale} y1={4} y2={4} stroke="#1C1F24" /></svg> {fmt(ruler, ruler < 1 ? 2 : 0)} µm
      </div>
    </div>
  );
}

function niceRuler(m: number): number {
  const t = m / 2;
  const p = 10 ** Math.floor(Math.log10(t));
  return [1, 2, 5, 10].map((q) => q * p).find((v) => v >= t) ?? p * 10;
}
