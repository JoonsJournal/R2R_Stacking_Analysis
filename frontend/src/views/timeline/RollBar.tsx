// One roll on the ② time axis (fixed rules, 3-1): the bar spans the roll's first bar start to its last bar
// end; zoomed in (≥ TICK_PX per bar on average) the bar boundaries are ticks; pauses between bars over 15 min
// are pale hatching; a roll whose start is not in the data has a dashed ◁ end (앞 잘림), one still stacking
// a dashed ▷ end (진행 중); a restart inside a bar is a small ▲.
import type { TimelineRoll } from '../../api';
import { ms, TICK_PX } from './rows';

const END_PX = 12; // the dashed ◁ / ▷ ends

export interface RollBarProps {
  roll: TimelineRoll; equip: string; xOf: (t: number) => number; h: number; fill: string; picked: boolean;
  onHover: (r: TimelineRoll, ev: React.MouseEvent<SVGRectElement>) => void; onLeave: () => void; onPick: (r: TimelineRoll) => void;
}

export function RollBar({ roll: r, equip, xOf, h, fill, picked, onHover, onLeave, onPick }: RollBarProps) {
  const t0 = ms(r.start);
  const x0 = xOf(t0), x1 = xOf(ms(r.end));
  const w = Math.max(3, x1 - x0);
  const pad = h >= 24 ? 5 : 3, bh = h - 2 * pad;
  const at = (sec: number) => xOf(t0 + sec * 1000);
  const ticks = r.bars.length > 1 && w / r.bars.length >= TICK_PX;
  const stroke = picked ? 'var(--accent)' : 'rgba(0,0,0,.28)';
  const mid = pad + bh / 2;
  return (
    <g data-testid="tl-roll-g">
      {r.head_cut && (
        <g data-testid="tl-headcut">
          <line x1={x0 - END_PX} x2={x0} y1={mid} y2={mid} stroke="var(--muted)" strokeDasharray="3 2" />
          <path d={`M${x0 - END_PX} ${mid} l5 -4 v8 z`} fill="var(--muted)" />
        </g>
      )}
      {r.in_progress && (
        <g data-testid="tl-inprogress">
          <line x1={x0 + w} x2={x0 + w + END_PX} y1={mid} y2={mid} stroke="var(--muted)" strokeDasharray="3 2" />
          <path d={`M${x0 + w + END_PX} ${mid} l-5 -4 v8 z`} fill="var(--muted)" />
        </g>
      )}
      <rect x={x0} y={pad} width={w} height={bh} rx={2} fill={fill} stroke={stroke} strokeWidth={picked ? 3 : 1}
        strokeDasharray={r.head_cut ? '5 2' : undefined} style={{ cursor: 'pointer' }}
        data-testid="tl-roll" data-equip={equip} data-roll={r.roll_id}
        onMouseMove={(e) => onHover(r, e)} onMouseLeave={onLeave} onClick={() => onPick(r)} />
      {r.gaps.map(([a, b]) => (
        <rect key={`g${a}`} x={at(a)} y={pad + 1} width={Math.max(1, at(b) - at(a))} height={bh - 2} fill="url(#tl-hatch)" opacity={0.85}
          pointerEvents="none" data-testid="tl-gap" />
      ))}
      {ticks && r.bars.slice(1).map((b) => (
        <line key={`t${b[0]}`} x1={at(b[0])} x2={at(b[0])} y1={pad} y2={pad + bh} stroke="rgba(0,0,0,.45)" strokeWidth={1} pointerEvents="none"
          data-testid="tl-tick" />
      ))}
      {r.bars.flatMap((b) => (b.length === 3 ? b[2] : []).map((s) => (
        <path key={`r${s}`} d={`M${at(s)} ${pad + bh} l-3.5 -5 h7 z`} fill="var(--st-warning)" pointerEvents="none" data-testid="tl-restart" />
      )))}
    </g>
  );
}
