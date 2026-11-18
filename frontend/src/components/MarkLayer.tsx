// K6 공통 표시 층 (PLAN common 2.7): draws a list of marks (lib/marks) along one layer axis — vertical (the ④ event
// rail beside the 3D) or horizontal (an FP chart's layer axis) — each kind with its one symbol and colour; a click
// selects the mark's layer. The caller gives the axis: px(layer) and the cross position of each kind's lane.
import type { Mark, MarkKind } from '../lib/marks';

export interface Axis { orientation: 'vertical' | 'horizontal'; px: (layer: number) => number; lane: (kind: MarkKind, mark?: Mark) => number } // lane: by kind (and the mark: an event on its signal's lane)

export function MarkLayer({ marks, axis, onPick }: { marks: Mark[]; axis: Axis; onPick?: (layer: number, mark: Mark) => void }) {
  const at = (m: Mark): [number, number] => {
    const a = axis.px(m.layer), c = axis.lane(m.kind, m);
    return axis.orientation === 'vertical' ? [c, a] : [a, c];
  };
  return (
    <g data-testid="mark-layer">
      {marks.map((m, i) => {
        const [x, y] = at(m);
        const attrs: Record<string, unknown> = { 'data-testid': m.testid, style: onPick ? { cursor: 'pointer' } : undefined,
          onClick: onPick ? () => onPick(m.layer, m) : undefined, fill: m.color };
        Object.entries(m.data ?? {}).forEach(([k, v]) => { attrs[`data-${k}`] = v; });
        const t = <title>{m.title}</title>;
        const key = `${m.kind}${m.layer}${i}`;
        switch (m.kind) {
          case 'grade': return axis.orientation === 'vertical'
            ? <path key={key} d={`M${x + 3.5} ${y} l-7 -4 v8 z`} {...attrs}>{t}</path>
            : <path key={key} d={`M${x} ${y + 3.5} l-4 -7 h8 z`} {...attrs}>{t}</path>;
          case 'step': return <rect key={key} x={x - 3.5} y={y - 3.5} width={7} height={7} {...attrs}>{t}</rect>;
          case 'kink': return <circle key={key} cx={x} cy={y} r={3.8} {...attrs}>{t}</circle>;
          case 'spike': return <circle key={key} cx={x} cy={y} r={2} {...attrs}>{t}</circle>;
          case 'decisive': return <path key={key} d={`M${x} ${y - 4} l3.5 4 l-3.5 4 l-3.5 -4 z`} {...attrs}>{t}</path>;
          default: return null;
        }
      })}
    </g>
  );
}
