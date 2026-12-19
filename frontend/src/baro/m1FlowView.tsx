// rc10 판 8 §2-1: '함께 달라지는 것 — 롤의 흐름 두 선' — the two indices that move most inside the span, one strip each (their own
// units), x = the bars along the span's rolls (a faint rule between rolls · the matrix's short names) · now = faint thick orange ·
// assumed = blue dotted (as the margin line) · the head says their way together. Drawn from /assume/bars `twist` only.
import { useEffect, useRef, useState } from 'react';
import { t } from '../core/terms';
import { flowRange, together, type Flow } from './m1Flow';

const NOW = '#fb923c', ASSUMED = '#60a5fa', LEFT = 64, RIGHT = 12, STRIP = 104, TOP = 18;

export function M1Flow({ flow, allRolls }: { flow: Flow; allRolls: string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(320, Math.floor(el.clientWidth)))); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const two = flow.series.slice(0, 2), n = flow.uids.length, way = together(two);
  const X = (i: number) => LEFT + (n > 1 ? (i / (n - 1)) * (w - LEFT - RIGHT) : 0);
  const name = (k: string) => t(k === 'twist' ? 'baro.wi.m1bar.flowTwist' : 'baro.wi.m1bar.flowTilt');
  const short = (k: string) => t(k === 'twist' ? 'baro.wi7.m4.twist' : 'baro.wi.m1bar.flowTiltShort');
  const f = (v: number | null) => (v == null ? '—' : v.toFixed(2));
  const ax = (v: number, lo: number, hi: number) => { const k = hi - lo < 1 ? 2 : 1, x = Math.abs(v) < 0.5 * 10 ** -k ? 0 : v; return x.toFixed(k); }; // (never '-0.0')
  const H = TOP + two.length * (STRIP + 8) + 18;
  return (
    <div ref={box} data-testid="whatif-m1bar-flow" data-way={way} data-n={n} data-keys={two.map((s) => s.key).join(',')} style={{ marginTop: 10, width: '100%' }}>
      <div className="row" style={{ gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <b>{t('baro.wi.m1bar.flowHead')}</b>
        <span data-testid="whatif-m1bar-flow-way" style={{ fontSize: 14 }}>{t(`baro.wi.m1bar.flow.${way}`, { a: two[0] ? short(two[0].key) : '', b: two[1] ? short(two[1].key) : '' })}</span>
      </div>
      <svg width={w} height={H} role="img" aria-label={t('baro.wi.m1bar.flowHead')} style={{ display: 'block', marginTop: 4 }}>
        {flow.starts.map((s) => { const x = X(s.at) - (s.at ? 0.5 * (X(1) - X(0)) : 0), i = allRolls.indexOf(s.roll);
          return <g key={s.roll} data-testid="whatif-m1bar-flow-roll" data-roll={s.roll}>
            {s.at > 0 && <line x1={x} x2={x} y1={TOP - 4} y2={H - 18} stroke="currentColor" strokeOpacity={0.25} />}
            <text x={x + 4} y={12} fontSize={12} fill="currentColor" fillOpacity={0.7}>{i >= 0 ? `R${String(i + 1).padStart(2, '0')}` : s.roll}</text></g>; })}
        {two.map((s, k) => {
          const y0 = TOP + k * (STRIP + 8), [lo, hi] = flowRange(s), Y = (v: number) => y0 + 4 + (1 - (v - lo) / (hi - lo)) * (STRIP - 8);
          const path = (vs: (number | null)[]) => vs.map((v, i) => (v == null ? '' : `${i && vs[i - 1] != null ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`)).join('');
          return <g key={s.key} data-testid="whatif-m1bar-flow-strip" data-key={s.key} data-size={s.size ?? ''} data-dir={s.dir}>
            <rect x={LEFT} y={y0} width={w - LEFT - RIGHT} height={STRIP} fill="none" stroke="currentColor" strokeOpacity={0.15} />
            <text x={LEFT + 6} y={y0 + 14} fontSize={12} fill="currentColor">{`${name(s.key)} · ${t('baro.wi.m1bar.flowSize', { d: f(s.size) })}`}</text>
            <text x={LEFT - 4} y={y0 + 12} fontSize={12} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{ax(hi, lo, hi)}</text>
            <text x={LEFT - 4} y={y0 + STRIP - 2} fontSize={12} textAnchor="end" fill="currentColor" fillOpacity={0.7}>{ax(lo, lo, hi)}</text>
            <path d={path(s.now)} fill="none" stroke={NOW} strokeOpacity={0.45} strokeWidth={4} data-testid="whatif-m1bar-flow-now" data-n={s.now.filter((v) => v != null).length} />
            <path d={path(s.after)} fill="none" stroke={ASSUMED} strokeWidth={1.5} strokeDasharray="4 3" data-testid="whatif-m1bar-flow-after" data-n={s.after.filter((v) => v != null).length} />
          </g>; })}
        <text x={LEFT} y={H - 4} fontSize={12} fill="currentColor" fillOpacity={0.7}>{t('baro.wi.m1bar.flowX', { n })}</text>
      </svg>
      <div className="small" style={{ color: 'var(--text-2)' }}>{t('baro.wi.m1bar.flowKey')}</div>
    </div>);
}
