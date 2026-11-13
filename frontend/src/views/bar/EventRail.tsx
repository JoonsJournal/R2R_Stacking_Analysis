// ④ 사건 띠 (PLAN B2; bar doc 1.2 · 1.3, rc3 = points only): a narrow band between the 3D and the profiles on the
// same layer axis — the grade-change layers (▶ in the grade colour) always, and with [분석 표시] on the events of the
// trend segmentation (● 꺾임 (Kink), ■ 계단 (Step), · 튐 (Spike)). A click selects the layer; `[` `]` move to the
// previous / next event (the layer slider gets the same ticks). The numbers: GET /bars/u/{uid}/segments (stored at
// load, barshape.segments_trend). rc4 B5: the decisive layers as ◆ (GET /bars/u/{uid}/decisive).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { BarDetail, BarSegments, DecisiveLayer } from '../../api';
import { fmt } from '../../lib/format';
import { gradeColor } from '../../lib/grade';
import { L } from '../../lib/labels';
import { useUI } from '../../store';
import type { LayerYMap } from './LayerProfiles';
import { eventLayers } from '../../lib/events';

const RAIL_W = 30;
const SIGNAL_KEY: Record<string, string> = { tilt_md: 'tilt_md', tilt_cd: 'tilt_cd', scale: 'scale', twist: 'twist', zigzag: 'zigzag', jitter: 'jitter' };
const PATTERN_KO: Record<string, string> = {
  translation: '전체 이동', scale: '간격', rotation: '회전', shear: '전단', single_cam: '한 카메라', mixed: '섞임',
};


const DECISIVE_KO: Record<string, string> = { overlap: '교집합 변', margin: 'MARGIN 갱신', tilt: '경사 영향 상위', bow: '휨 영향 상위' };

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
  const drops = useMemo(() => {
    const out: { layer: number; to: string }[] = [];
    const g = detail.layers.grade;
    const mg = detail.margin?.grade_calc;
    for (let i = 1; i < n; i++) {
      const a = g?.[i] ?? mg?.[i] ?? null, b = g?.[i - 1] ?? mg?.[i - 1] ?? null;
      if (a != null && b != null && Number(a) > Number(b)) out.push({ layer: z[i], to: 'ABCDE'[Number(a) - 1] ?? '?' });
    }
    return out;
  }, [detail, n, z]);
  const evs = on ? segs?.events ?? [] : [];
  const stops = useMemo(() => eventLayers(segs), [segs]);
  useEffect(() => {  // [ ] = the previous / next event (the analysis display on)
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
  return (
    <svg width={RAIL_W} height={height} className="event-rail" data-testid="event-rail" data-on={on ? 1 : 0} data-events={evs.length}
      role="img" aria-label="사건 띠 — 등급 변화와 사건">
      <line x1={RAIL_W / 2} x2={RAIL_W / 2} y1={Math.min(y1, yN)} y2={Math.max(y1, yN)} stroke="var(--line)" />
      {sel != null && sel < n && <line x1={0} x2={RAIL_W} y1={yOf(z[sel])} y2={yOf(z[sel])} stroke="#1F5FBF" strokeWidth={1} />}
      {drops.map((d) => (
        <path key={`d${d.layer}`} d={`M${RAIL_W - 1} ${yOf(d.layer)} l-7 -4 v8 z`} fill={gradeColor(d.to as 'A')} data-testid="rail-drop"
          style={{ cursor: 'pointer' }} onClick={() => go(d.layer)}><title>{`${d.layer}층 → ${d.to}`}</title></path>
      ))}
      {on && Object.entries((decisive ?? []).reduce<Record<number, DecisiveLayer[]>>((m, d) => { (m[d.layer] ??= []).push(d); return m; }, {}))
        .map(([layer, ds]) => {  // B5 결정 층 ◆ (left edge of the rail)
          const y = yOf(Number(layer)), x = 4.5;
          const tip = `${layer}층 결정 층 · ${ds.map((d) => `${DECISIVE_KO[d.kind] ?? d.kind}${d.side ? ` ${d.side}` : ''}${d.drop_pp ? ` −${fmt(d.drop_pp, 1)} %p` : ''}`).join(' · ')}`;
          return (
            <path key={`k${layer}`} d={`M${x} ${y - 4} l3.5 4 l-3.5 4 l-3.5 -4 z`} fill="#7A4FD0" data-testid="rail-decisive" data-layer={layer}
              style={{ cursor: 'pointer' }} onClick={() => go(Number(layer))}><title>{tip}</title></path>
          );
        })}
      {evs.map((e, i) => {
        const y = yOf(e.layer), x = RAIL_W / 2 - 3;
        const tip = `${e.layer}층 ${e.kind === 'step' ? L('step') : e.kind === 'kink' ? L('kink') : L('spike')} · ${L(SIGNAL_KEY[e.signal] ?? e.signal)} ${fmt(e.size, 2)}${e.kind === 'kink' ? ' µm/100층' : ' µm'}`
          + ` · ${PATTERN_KO[e.pattern] ?? e.pattern}${e.pattern_cam ? ` (${e.pattern_cam})` : ''}`;
        const common = { 'data-testid': 'rail-event', 'data-kind': e.kind, 'data-layer': e.layer, style: { cursor: 'pointer' }, onClick: () => go(e.layer) };
        return e.kind === 'step' ? <rect key={i} x={x - 3.5} y={y - 3.5} width={7} height={7} fill="#1C1F24" {...common}><title>{tip}</title></rect>
          : e.kind === 'kink' ? <circle key={i} cx={x} cy={y} r={3.8} fill="#1C1F24" {...common}><title>{tip}</title></circle>
            : <circle key={i} cx={x} cy={y} r={2} fill="#9AA3AF" {...common}><title>{tip}</title></circle>;
      })}
    </svg>
  );
}
