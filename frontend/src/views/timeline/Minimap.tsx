// ② minimap: every equipment row × the whole period, shrunk; the rectangle is what the list shows. Click or
// drag moves the list there.
import { useRef } from 'react';
import { ms, type Row } from './rows';

const W = 220, H = 72;

export interface MinimapProps {
  rows: Row[]; t0: number; t1: number;
  view: { left: number; top: number; width: number; height: number; fullW: number; fullH: number };
  onMove: (fx: number, fy: number) => void; // the new centre, as fractions of the full width / height
}

export function Minimap({ rows, t0, t1, view, onMove }: MinimapProps) {
  const ref = useRef<SVGSVGElement>(null);
  const drag = useRef(false);
  const rh = H / Math.max(1, rows.length);
  const x = (t: number) => ((t - t0) / (t1 - t0)) * W;
  const move = (e: React.PointerEvent) => {
    const b = ref.current!.getBoundingClientRect();
    onMove(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)));
  };
  const vx = (view.left / view.fullW) * W, vw = Math.min(W, (view.width / view.fullW) * W);
  const vy = (view.top / view.fullH) * H, vh = Math.min(H, (view.height / view.fullH) * H);
  return (
    <svg ref={ref} width={W} height={H} className="tl-minimap" data-testid="tl-minimap" role="img" aria-label="전체 보기 (클릭·드래그로 이동)"
      onPointerDown={(e) => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); move(e); }}
      onPointerMove={(e) => { if (drag.current) move(e); }} onPointerUp={() => { drag.current = false; }}>
      <rect width={W} height={H} fill="var(--bg, #f4f5f7)" />
      {rows.map((r, i) => (r.kind === 'group'
        ? <rect key={`g${r.model}`} x={0} y={i * rh} width={W} height={Math.max(0.5, rh)} fill="var(--border)" />
        : r.rolls.map((o, k) => (  // (the same roll name can come under two models: the row and the place in it make the key)
          <rect key={`${i}:${k}:${o.roll_id}`} x={x(ms(o.start))} y={i * rh} width={Math.max(0.8, x(ms(o.end)) - x(ms(o.start)))}
            height={Math.max(0.6, rh - 0.3)} fill="var(--muted)" />
        ))))}
      <rect x={vx} y={vy} width={Math.max(3, vw)} height={Math.max(3, vh)} fill="none" stroke="var(--accent)" strokeWidth={1.5} data-testid="tl-minimap-view" />
    </svg>
  );
}
