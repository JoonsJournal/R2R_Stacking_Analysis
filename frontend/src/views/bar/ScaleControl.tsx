// ④ exaggeration controls: XY deviation ×1…×500 and layer pitch Z ×0.1…×20 (log sliders + numbers).
// Z ×1 = true layer thickness when pattern_nominal.layer_thickness_um is known ([실제 비율]),
// otherwise the display default (bar height = 3 × design width).
import { useEffect, useState } from 'react';
import { useUI } from '../../store';

const XY: [number, number] = [1, 500];
const Z: [number, number] = [0.1, 20];
const toPos = (v: number, [a, b]: [number, number]) => Math.round(((Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a))) * 1000);
const fromPos = (p: number, [a, b]: [number, number]) => Math.exp(Math.log(a) + (p / 1000) * (Math.log(b) - Math.log(a)));
const clamp = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v));
const nice = (v: number) => (v >= 10 ? Math.round(v) : v >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

function LogInput({ id, label, value, range, onChange, title }: {
  id: string; label: string; value: number; range: [number, number]; onChange: (v: number) => void; title: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => { const v = Number(text); if (Number.isFinite(v) && v > 0) onChange(nice(clamp(v, range))); else setText(String(value)); };
  return (
    <span className="row" style={{ gap: 4 }} title={title}>
      <label className="muted small" htmlFor={id}>{label}</label>
      <input type="range" min={0} max={1000} value={toPos(value, range)} style={{ width: 100 }} aria-label={`${label} 슬라이더`}
        onChange={(e) => onChange(nice(fromPos(Number(e.target.value), range)))} />
      <span className="small">×</span>
      <input id={id} type="number" className="select sm" style={{ width: 62 }} step="any" value={text}
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
    </span>
  );
}

export default function ScaleControl({ thickness }: { thickness: number | null }) {
  const xy = useUI((s) => s.exaggeration);
  const z = useUI((s) => s.zScale);
  const set = useUI((s) => s.set);
  return (
    <span className="row" style={{ gap: 10 }}>
      <LogInput id="xy" label="편차 확대" value={xy} range={XY} onChange={(v) => set({ exaggeration: v, xyFitBar: null, xyAuto: false })} title="3D = 표시용 설계 사각형 + 편차 × 확대(카메라 오프셋은 그리지 않음). 기본 = 자동 맞춤(최대 편차가 사각형 폭의 약 15 %), 눈금자가 실제 µm 크기" />
      <LogInput id="zs" label="층 간격 Z" value={z} range={Z} onChange={(v) => set({ zScale: v })}
        title={thickness ? `×1 = 실제 층 두께 ${thickness} µm` : '×1 = 표시 기본값(bar 높이 = 설계 폭의 3배) — 실제 층 두께 미확인 [확인필요]'} />
      <button type="button" className="btn sm" disabled={!thickness} onClick={() => set({ zScale: 1 })}
        title={thickness ? `층 두께 ${thickness} µm 실척 (Z ×1)` : 'pattern_nominal layer_thickness_um 이 없어 쓸 수 없습니다'}>실제 비율</button>
    </span>
  );
}
