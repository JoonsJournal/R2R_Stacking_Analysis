// ④ the 3D's colour legend — moved out of BarView as it was (6단계 3D 의 나머지 ①: the 2판 3D window shows the same legend).
import { colorAt, cssColor, type ColorSpec } from '../../lib/colors';
import { fmt } from '../../lib/format';
import { E_LEGEND, GRADE_COLORS, GRADES, marginRgb } from '../../lib/grade';

export function Legend({ spec }: { spec: ColorSpec }) {
  const q = spec.quality;
  if (spec.segLegend) {  // T4: one colour per trend segment of the lane
    return (
      <span className="badge" style={{ gap: 6 }} data-testid="legend-segment">
        {spec.label}
        {spec.segLegend.length ? spec.segLegend.map((g) => (
          <span key={g.label} className="row" style={{ gap: 2 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: g.color, display: 'inline-block' }} />{g.label}</span>
        )) : <span className="muted">추세 구간 없음 (회색 = 유지)</span>}
      </span>
    );
  }
  if (q?.kind === 'grade') {
    return (
      <span className="badge" style={{ gap: 6 }} data-testid="legend-grade">
        GRADE
        {GRADES.map((g) => (
          <span key={g} className="row" style={{ gap: 2 }} title={g === 'E' ? E_LEGEND : undefined}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: GRADE_COLORS[g], display: 'inline-block' }} />{g === 'E' ? E_LEGEND : g}
          </span>
        ))}
        <span className="row" style={{ gap: 2 }}><span style={{ width: 10, height: 10, borderRadius: 2, background: GRADE_COLORS.none, display: 'inline-block' }} />값 없음</span>
      </span>
    );
  }
  if (q?.kind === 'margin') {
    const [a, b, c] = q.limits ?? [97, 94, 90];
    const stops = Array.from({ length: 21 }, (_, i) => { const [r, g, bb] = marginRgb(i * 5, a, b, c); return `rgb(${r | 0},${g | 0},${bb | 0})`; });
    return (
      <span className="badge" style={{ gap: 6 }} data-testid="legend-margin">
        min 마진율
        <span style={{ position: 'relative', display: 'inline-block', width: 120, height: 10 }}>
          <span style={{ position: 'absolute', inset: 0, borderRadius: 3, background: `linear-gradient(90deg, ${stops.join(',')})` }} />
          {[c, b, a].map((x, i) => (
            <span key={i} data-testid="legend-band" title={`${'CBA'[i]} 하한 ${fmt(x, 0)} %`}
              style={{ position: 'absolute', left: `${x}%`, top: -2, bottom: -2, width: 1, background: '#1C1F24' }} />
          ))}
        </span>
        0…100 % · C {fmt(c, 0)} / B {fmt(b, 0)} / A {fmt(a, 0)}{q.limits ? '' : ' (하한 없음)'} · 0 % 미만 = 허용 상자 밖 · 회색 = 값 없음
      </span>
    );
  }
  const stops = Array.from({ length: 11 }, (_, i) => {
    const v = spec.diverging ? -spec.vmax + (2 * spec.vmax * i) / 10 : (spec.vmax * i) / 10;
    return cssColor(colorAt(spec, v));
  });
  return (
    <span className="badge legend-1" style={{ gap: 6 }} title={`${spec.label} — ${spec.note}`}>
      {spec.label}
      <span style={{ display: 'inline-block', width: 60, height: 8, borderRadius: 3, flex: '0 0 auto', background: `linear-gradient(90deg, ${stops.join(',')})` }} />
      {spec.diverging ? `−${fmt(spec.vmax, 0)}…+${fmt(spec.vmax, 0)} ${spec.unit}` : `0…${fmt(spec.vmax, 1)} ${spec.unit}`}
    </span>
  );
}
