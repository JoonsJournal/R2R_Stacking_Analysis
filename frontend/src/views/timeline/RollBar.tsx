// One roll on the ② time axis (fixed rules, 3-1): the bar spans the roll's first bar start to its last bar
// end; zoomed in (≥ TICK_PX per bar on average) the bar boundaries are ticks; pauses between bars over 15 min
// are pale hatching; a roll whose start is not in the data has a dashed ◁ end (앞 잘림), one still stacking
// a dashed ▷ end (진행 중); a restart inside a bar is a small ▲.
import type { TimelineRoll } from '../../api';
import { GRADE_COLORS } from '../../lib/grade';
import { usePaint } from '../../lib/chartPaint';
import { distSegments, ms, stripes, TICK_PX } from './rows';

const END_PX = 12; // the dashed ◁ / ▷ ends

export interface RollBarProps {
  roll: TimelineRoll; equip: string; xOf: (t: number) => number; h: number; fill: string; picked: boolean;
  gradeStripes?: boolean; // ② 최종 등급: each bar in its final grade's colour (merged into `fill` below STRIPE_PX per bar)
  bands?: boolean; // H13 층 등급 띠: inside each bar, from where its layer grade changes the next grade's colour
  dist?: boolean; // 7단계 차례 3 (S7-33 §2 ①): when the bars are too narrow for stripes — the roll's grade shares side by side
  onHover: (r: TimelineRoll, ev: React.MouseEvent<SVGRectElement>) => void; onLeave: () => void; onPick: (r: TimelineRoll) => void;
}

export function RollBar({ roll: r, equip, xOf, h, fill, picked, gradeStripes = false, bands = false, dist = false, onHover, onLeave, onPick }: RollBarProps) {
  const { pc } = usePaint(); // (the grade colours by name in the new frame — rank-1 … 5, lighter on dark paper; the old frame as it was)
  const t0 = ms(r.start);
  const x0 = xOf(t0), x1 = xOf(ms(r.end));
  const w = Math.max(3, x1 - x0);
  const pad = h >= 24 ? 5 : 3, bh = h - 2 * pad;
  const at = (sec: number) => xOf(t0 + sec * 1000);
  const ticks = r.bars.length > 1 && w / r.bars.length >= TICK_PX;
  const stroke = picked ? 'var(--accent)' : 'rgba(0,0,0,.28)';
  const mid = pad + bh / 2;
  const striped = gradeStripes && stripes(r, w);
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
      <rect data-testid="tl-roll-fill" x={x0} y={pad} width={w} height={bh} rx={2} fill={striped ? GRADE_COLORS.none : fill} stroke="none" pointerEvents="none" />
      {dist && !striped && (
        <g data-testid="tl-dist" data-n={r.grade_dist?.n ?? 0}>
          {distSegments(r.grade_dist, x0, w).map((s) => <rect key={s.g} x={s.x} y={pad} width={Math.max(0.5, s.w)} height={bh} fill={pc(`rank-${'ABCDE'.indexOf(s.g) + 1}`, GRADE_COLORS[s.g])} data-g={s.g} pointerEvents="none" />)}
        </g>
      )}
      {striped && (
        <g data-testid="tl-stripes" data-n={r.bars.length} data-cell={bands ? 'band' : 'final'}>
          {r.bars.map((b, i) => (bands && r.bands?.[i]?.length ? (
            r.bands[i]!.map(([f, g], j, all) => {  // [from, to) of the bar in its layer grade's colour
              const a = at(b[0]), wb = at(b[1]) - a, to = j + 1 < all.length ? all[j + 1][0] : 1;
              return <rect key={`s${b[0]}-${j}`} x={a + f * wb} y={pad} width={Math.max(0.5, (to - f) * wb)} height={bh}
                fill={GRADE_COLORS[g]} opacity={r.grade_ng?.[i] ? 0.4 : 1} pointerEvents="none" data-band={g} data-from={f} />;
            })
          ) : (
            <rect key={`s${b[0]}`} x={at(b[0])} y={pad} width={Math.max(0.5, at(b[1]) - at(b[0]))} height={bh}
              fill={GRADE_COLORS[r.grades?.[i] ?? 'none']} opacity={r.grade_ng?.[i] ? 0.4 : 1} pointerEvents="none"
              data-grade={r.grades?.[i] ?? ''} data-ng={r.grade_ng?.[i] ? 1 : undefined} />
          )))}
        </g>
      )}
      <rect x={x0} y={pad} width={w} height={bh} rx={2} fill="transparent" stroke={stroke} strokeWidth={picked ? 3 : 1}
        strokeDasharray={r.head_cut ? '5 2' : undefined} style={{ cursor: 'pointer' }}
        data-testid="tl-roll" data-equip={equip} data-roll={r.roll_id} data-striped={striped ? 1 : 0} data-fill={striped ? '' : fill}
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
