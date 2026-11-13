// ④ 사건 띠 (PLAN B2; bar doc 1.2 · 1.3, rc3 = points only): a narrow band between the 3D and the profiles on the
// same layer axis — the grade-change layers (▶ in the grade colour) always, and with [분석 표시] on the events of the
// trend segmentation (● 꺾임 (Kink), ■ 계단 (Step), · 튐 (Spike)). A click selects the layer; `[` `]` move to the
// previous / next event (the layer slider gets the same ticks). rc4: the decisive layers as ◆ (B5); the numbers come
// with the bar's result bundle (K1, GET /bars/u/{uid}/results) and are drawn by the common marks (K6, MarkLayer).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BarDetail, BarSegments, DecisiveLayer } from '../../api';
import { decisiveMarks, eventMarks, gradeMarks, type MarkKind, stopLayers } from '../../lib/marks';
import { MarkLayer } from '../../components/MarkLayer';
import { useUI } from '../../store';
import type { LayerYMap } from './LayerProfiles';

const RAIL_W = 30;

export function EventRail(props: { detail: BarDetail; segs: BarSegments | null; yMap: LayerYMap | null; on: boolean; decisive?: DecisiveLayer[] | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(400);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  return <div ref={box} className="event-rail-box">{h > 0 && <Rail {...props} height={h} />}</div>;
}

function Rail({ detail, segs, yMap, height, on, decisive = null }: {
  detail: BarDetail; segs: BarSegments | null; yMap: LayerYMap | null; height: number; on: boolean; decisive?: DecisiveLayer[] | null;
}) {
  const set = useUI((s) => s.set);
  const sel = useUI((s) => s.selectedLayer);
  const z = detail.layers.layer_idx;
  const n = z.length;
  const y1 = yMap?.y1 ?? height - 12, yN = yMap?.yN ?? 12;
  const yOf = (layer: number) => (n > 1 ? y1 + ((layer - z[0]) / (z[n - 1] - z[0] || 1)) * (yN - y1) : y1);
  const go = (layer: number) => { const i = z.indexOf(layer); if (i >= 0) set({ selectedLayer: i }); };
  // K6: the common marks — grade changes always, events and decisive layers with [분석 표시]
  const marks = useMemo(() => [...gradeMarks(detail), ...(on ? [...decisiveMarks(decisive), ...eventMarks(segs)] : [])],
    [detail, on, segs, decisive]);
  const stops = useMemo(() => stopLayers(marks), [marks]);
  useEffect(() => {  // [ ] = the previous / next event or decisive layer (the analysis display on)
    if (!on || !stops.length) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key !== '[' && e.key !== ']') return;
      const cur = sel != null ? z[sel] : e.key === ']' ? -Infinity : Infinity;
      const t = e.key === ']' ? stops.find((l) => l > cur) : [...stops].reverse().find((l) => l < cur);
      if (t != null) { go(t); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const lane = (k: MarkKind) => (k === 'grade' ? RAIL_W - 4.5 : k === 'decisive' ? 4.5 : RAIL_W / 2 - 3);
  const nEvents = marks.filter((m) => m.kind === 'kink' || m.kind === 'step' || m.kind === 'spike').length;
  return (
    <svg width={RAIL_W} height={height} className="event-rail" data-testid="event-rail" data-on={on ? 1 : 0} data-events={nEvents}
      role="img" aria-label="사건 띠 — 등급 변화와 사건">
      <line x1={RAIL_W / 2} x2={RAIL_W / 2} y1={Math.min(y1, yN)} y2={Math.max(y1, yN)} stroke="var(--line)" />
      {sel != null && sel < n && <line x1={0} x2={RAIL_W} y1={yOf(z[sel])} y2={yOf(z[sel])} stroke="#1F5FBF" strokeWidth={1} />}
      <MarkLayer marks={marks} axis={{ orientation: 'vertical', px: yOf, lane }} onPick={go} />
    </svg>
  );
}
