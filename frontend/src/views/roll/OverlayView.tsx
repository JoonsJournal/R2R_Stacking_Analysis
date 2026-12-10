// RC6 7-1 겹쳐 보기 (RC6_DESIGN_ROLL_TREND 9.2): every bar on one layer axis — the layer within its bar across, the value up
// — one thin line a bar (light → dark in their order), the repeat component (the median of all bars at each layer) thick,
// the outlier bars in colour. Rows follow the run chart's [카메라별 | 모드별]. The values are Datum-relative (each bar's own
// first layers, per parity — the shapes laid on each other). A click on a line selects that bar (with the other windows), a
// double click opens it in ④.
import { detailOnDouble } from '../../shell/detailState';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type FpLayers } from '../../api';
import { LoadState } from '../../components/LoadState';
import { useAsync } from '../../hooks';
import { modesOf } from '../../lib/animDraw';
import { barHref, fmt } from '../../lib/format';
import { Lko } from '../../lib/labels';
import { useAppNav } from '../../lib/nav';
import { LAYER, WARNING_RED } from '../../lib/palette';
import { useCanvasEpoch } from '../../lib/canvasKeep';

type Row = { key: string; name: string; v: (number | null)[][] }; // v[bar][layer index]
const MODES = ['Tx', 'Ty', 'Sx', 'Sy', 'Ax', 'By', 'Kx', 'Ky'];
const ROW_H = 110, AXIS_L = 92;

function rowsOf(d: FpLayers, kind: 'cams' | 'modes'): Row[] {
  if (kind === 'modes') {
    const per = d.bars.map((b) => b.layer.map((_, k) => modesOf(d, d.cams.map((_c, c) => { const m = b.rel[k]?.[c]; return m && m[0] != null && m[1] != null ? [m[0], m[1]] as [number, number] : null; }))));
    return MODES.map((m, j) => ({ key: m, name: Lko(`rtmode_${m}`), v: per.map((bar) => bar.map((x) => (x ? x[j] : null))) }));
  }
  return d.cams.flatMap((c, ci) => (['x', 'y'] as const).map((ax, ai) => ({ key: `${c.name}${ax}`, name: `${c.name} ${ax.toUpperCase()}`, v: d.bars.map((b) => b.layer.map((_, k) => b.rel[k]?.[ci]?.[ai] ?? null)) })));
}

function median(xs: number[]): number | null { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; }

export function OverlayView({ eq, product, rolls, kind, outliers, selUid, onBar, W }: {
  eq: string; product: string | null; rolls: string[]; kind: 'cams' | 'modes'; outliers: Set<string>; selUid: string | null; onBar: (uid: string) => void; W: number;
}) {
  const [d, err, , retry] = useAsync(() => (rolls.length ? api.fpLayers(eq, { product, rolls }) : Promise.resolve(null)), [eq, product, rolls.join(',')]);
  const rows = useMemo(() => (d ? rowsOf(d, kind) : []), [d, kind]);
  const nL = useMemo(() => (d ? Math.max(1, ...d.bars.map((b) => b.layer.length)) : 1), [d]);
  const [hover, setHover] = useState<{ row: string; bar: number } | null>(null);
  if (!d) return <LoadState err={err} onRetry={retry} label="겹쳐 보기 — 층별 값을 읽는 중…" />;
  return (
    <div data-testid="overlay" data-bars={d.bars.length} data-rows={rows.length} data-kind={kind}>
      <div className="small muted" style={{ margin: '2px 0 6px' }}>
        가로 = bar 안의 층(1 ~ {nL}) · 세로 = Datum 상대값(µm) · 가는 선 = bar(먼저 쌓은 것 옅게 → 나중 진하게) · <b style={{ color: LAYER.now }}>굵은 선</b> = 반복 성분(층마다 모든 bar 의 가운데 값) · <b style={{ color: WARNING_RED }}>빨강</b> = 이상 bar · 누름 = 그 bar 선택 · 두 번 = ④
      </div>
      {rows.map((r) => <OverlayRow key={r.key} r={r} d={d} nL={nL} W={W} outliers={outliers} selUid={selUid} hover={hover?.row === r.key ? hover.bar : null}
        setHover={(b) => setHover(b == null ? null : { row: r.key, bar: b })} onBar={onBar} />)}
    </div>
  );
}

function OverlayRow({ r, d, nL, W, outliers, selUid, hover, setHover, onBar }: {
  r: Row; d: FpLayers; nL: number; W: number; outliers: Set<string>; selUid: string | null; hover: number | null; setHover: (b: number | null) => void; onBar: (uid: string) => void;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const nav = useAppNav();
  const CW = Math.max(200, W - AXIS_L - 28), H = ROW_H; // (the label column, the gap, the border and a scroll bar beside it)
  const med = useMemo(() => Array.from({ length: nL }, (_, k) => median(r.v.map((b) => b[k]).filter((x): x is number => x != null && Number.isFinite(x)))), [r, nL]);
  const [lo, hi] = useMemo(() => {  // (the 1st … 99th percentile of all values: a few wild layers do not flatten the rest — 80 % of the height)
    const all = r.v.flat().filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
    if (!all.length) return [-1, 1];
    const a = all[Math.floor(all.length * 0.01)], b = all[Math.floor(all.length * 0.99)], pad = Math.max(0.5, (b - a) * 0.125);
    return [a - pad, b + pad];
  }, [r]);
  const x = (k: number) => ((k + 0.5) / nL) * CW, y = (v: number) => H - ((v - lo) / (hi - lo || 1)) * H;
  const cvEpoch = useCanvasEpoch(); // (검토 S7-163d B: drawn again after the GPU lost the canvas · the page shown again)
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(CW * dpr); c.height = Math.round(H * dpr); c.style.width = `${CW}px`; c.style.height = `${H}px`;
    const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, CW, H);
    const n = r.v.length;
    const line = (vs: (number | null)[], color: string, width: number, alpha: number) => {
      g.strokeStyle = color; g.lineWidth = width; g.globalAlpha = alpha; g.beginPath();
      let on = false;
      vs.forEach((v, k) => { if (v == null || !Number.isFinite(v)) { on = false; return; } if (on) g.lineTo(x(k), y(v)); else { g.moveTo(x(k), y(v)); on = true; } });
      g.stroke(); g.globalAlpha = 1;
    };
    r.v.forEach((vs, b) => { if (!outliers.has(d.bars[b].uid)) line(vs, '#5B6470', 0.8, 0.15 + 0.6 * (n > 1 ? b / (n - 1) : 1)); });
    r.v.forEach((vs, b) => { if (outliers.has(d.bars[b].uid)) line(vs, WARNING_RED, 1.2, 0.9); });
    line(med, LAYER.now, 3, 0.95);
    const sel = selUid ? d.bars.findIndex((b) => b.uid === selUid) : -1;
    if (sel >= 0) line(r.v[sel], '#1F5FBF', 2, 1);
    if (hover != null && hover !== sel) line(r.v[hover], '#1C1F24', 2, 1);
  }, [cvEpoch, r, d, nL, CW, H, lo, hi, med, outliers, selUid, hover]); // eslint-disable-line react-hooks/exhaustive-deps
  const nearest = (e: React.MouseEvent) => {  // the bar whose line passes closest to the mouse (at that layer, within 8 px)
    const b = cv.current!.getBoundingClientRect(), k = Math.max(0, Math.min(nL - 1, Math.floor(((e.clientX - b.left) / CW) * nL))), py = e.clientY - b.top;
    let best = -1, bd = 8;
    r.v.forEach((vs, i) => { const v = vs[k]; if (v != null && Number.isFinite(v)) { const dd = Math.abs(y(v) - py); if (dd < bd) { bd = dd; best = i; } } });
    return best >= 0 ? best : null;
  };
  const hb = hover != null ? d.bars[hover] : null;
  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 6, marginBottom: 4, flexWrap: 'nowrap' }} data-testid="overlay-row" data-key={r.key}>{/* (never wrapped: the canvas stays put when the hover name shows) */}
      <div className="small" style={{ width: AXIS_L, flex: 'none' }}><b>{r.name}</b><div className="muted">{fmt(hi, 1)}</div><div className="muted" style={{ marginTop: H - 44 }}>{fmt(lo, 1)} µm</div>
        {hb && <div data-testid="overlay-hover">{hb.label}</div>}</div>
      <canvas ref={cv} data-testid="overlay-canvas" style={{ border: '1px solid var(--border, #C8CDD3)', cursor: 'pointer' }}
        onMouseMove={(e) => setHover(nearest(e))} onMouseLeave={() => setHover(null)}
        onClick={(e) => { const b = nearest(e); if (b != null) onBar(d.bars[b].uid); }}
        onDoubleClick={(e) => { const b = nearest(e); if (b != null && !detailOnDouble()) nav(barHref(d.bars[b].uid)); }} />
    </div>
  );
}
