// 7-나 걸음 3 (S7_rc6_걸음0_7나 §3-2 · R2): the detail pane's table of the bar's factors at their level — factor × (bar · roll ·
// equipment × model with its 25 ~ 75 % and the counts) and the chip. A mark, not a verdict (the threshold · the scope said).
import { useEffect, useRef, useState } from 'react';
import { api, type FactorLevels } from '../api';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { useAsync } from '../hooks';
import { bandRange, bandX } from './factorBand';

const f1 = (v: number | null | undefined) => { if (v == null) return '—'; const s = v.toFixed(1); return s === '-0.0' ? '0.0' : s; }; // (검토 S7-145 §2: no '−0.0')
const NW = { textAlign: 'right' as const, whiteSpace: 'nowrap' as const };

export function FactorLevelsPart({ resolved }: BodyProps) {
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, ds = ref?.root ?? null;
  const [lv] = useAsync(() => (uid ? api.factorLevels(uid, ds).catch(() => null) : Promise.resolve(null)), [uid, ds]);
  if (!lv || !lv.factors.length) return null;
  const nRoll = lv.factors[0]?.n_roll, nEqm = lv.factors[0]?.n_eqm; // (검토 S7-145 §2: the same on every row — said once in the head)
  return (
    <div data-testid="factor-levels" data-n={lv.factors.length} style={{ padding: '0 12px 8px' }}>
      <div className="t-label" style={{ fontWeight: 600, margin: '6px 0 4px' }}>{t('baro.fl.head', { th: lv.thresh, sc: t(`baro.fl.scope.${lv.scope}`) })}</div>
      <div className="t-label" data-testid="factor-levels-n" style={{ color: 'var(--text-2)', marginBottom: 2 }}>{lv.roll_told ? t('baro.fl.counts', { r: nRoll ?? '—', e: nEqm ?? '—' }) : t('baro.fl.countsEq', { e: nEqm ?? '—' })}</div>
      <FactorBands lv={lv} />{/* (rc10 #28 · U-187: the table's numbers as bands first — the table behind '자세히') */}
      <details data-testid="factor-levels-more" style={{ marginTop: 4 }}><summary className="t-label" style={{ cursor: 'pointer' }}>{t('baro.fl.more')}</summary>
        <table className="core-table t-body" style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr><th>{t('baro.fl.factor')}</th><th style={NW}>{t('baro.fl.bar')}</th><th style={NW}>{t('baro.fl.roll')}</th><th style={NW}>{t('baro.fl.eqm')}</th><th style={{ whiteSpace: 'nowrap' }}>{t('baro.fl.level')}</th></tr></thead>
          <tbody>{lv.factors.map((f) => (
            <tr key={f.key} data-testid="factor-level-row" data-key={f.key} data-chip={f.chip ?? ''}>
              <td>{f.name ?? f.key}</td><td style={NW}>{f1(f.bar)}</td>
              <td style={NW}>{lv.roll_told ? f1(f.roll) : t('baro.fl.rollNot')}</td>
              <td style={NW}>{`${f1(f.eqm)} [${f1(f.q25)} ~ ${f1(f.q75)}]`}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{f.chip ? <span className="chip" title={t(`baro.bc.level.${f.chip}`)}>{t(`baro.fl.chip.${f.chip}`)}</span> : ''}</td>
            </tr>))}</tbody>
        </table>
      </details>
      <div className="t-label" style={{ color: 'var(--text-2)', marginTop: 4 }}>{t('baro.fl.note')}</div>
    </div>);
}

const BX = 6, NAME = 86, CHIP = 40; // (rc10 #28: the band's left room · the name column · the chip column)

/** rc10 #28: a row per factor — the usual band (25 ~ 75 %) · its middle (a tick) · this bar (●) · this roll (◆) on one axis. */
function FactorBands({ lv }: { lv: FactorLevels }) {
  const box = useRef<HTMLDivElement | null>(null), [cw, setCw] = useState(300);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setCw(el.clientWidth)); ro.observe(el); setCw(el.clientWidth); return () => ro.disconnect(); }, []);
  const BW = Math.max(80, Math.min(320, cw - NAME - CHIP - 12 - 2 * BX)); // (the pane's width — the band takes what the name and the chip leave)
  const r = bandRange(lv.factors), X = (v: number) => bandX(v, r, BX, BW);
  return (
    <div ref={box} data-testid="factor-bands" data-lo={r[0]} data-hi={r[1]} data-x0={BX} data-w={BW} style={{ display: 'grid', gridTemplateColumns: `${NAME}px ${BW + 2 * BX}px minmax(0, 1fr)`, columnGap: 6, alignItems: 'center', margin: '2px 0 4px' }}>
      {lv.factors.map((f) => { const rl = lv.roll_told ? f.roll : null;
        return [
          <span key={`${f.key}n`} className="t-label" title={f.name ?? f.key} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name ?? f.key}</span>,
          <svg key={`${f.key}s`} width={BW + 2 * BX} height={16} data-testid="factor-band" data-key={f.key} data-q25={f.q25 ?? ''} data-q75={f.q75 ?? ''} data-bar={f.bar} data-roll={rl ?? ''}>
            <line x1={BX} x2={BX + BW} y1={8} y2={8} stroke="currentColor" strokeOpacity={0.15} />
            {r[0] < 0 && <line x1={X(0)} x2={X(0)} y1={1} y2={15} stroke="currentColor" strokeOpacity={0.3} />}
            {f.q25 != null && f.q75 != null && <rect data-testid="factor-band-iqr" x={X(f.q25)} y={3} width={Math.max(1, X(f.q75) - X(f.q25))} height={10} rx={2} fill="currentColor" fillOpacity={0.18} />}
            {f.eqm != null && <line x1={X(f.eqm)} x2={X(f.eqm)} y1={2} y2={14} stroke="currentColor" strokeOpacity={0.55} strokeWidth={1.5} />}
            {rl != null && <path data-testid="factor-band-roll" data-cx={X(rl)} d={`M${X(rl)},3 l4,5 l-4,5 l-4,-5 z`} fill="none" stroke="currentColor" strokeWidth={1.3} />}
            <circle data-testid="factor-band-bar" cx={X(f.bar)} cy={8} r={3.5} fill={f.chip ? 'var(--warn, #D97706)' : 'currentColor'} />
          </svg>,
          <span key={`${f.key}c`} style={{ whiteSpace: 'nowrap' }}>{f.chip ? <span className="chip" title={t(`baro.bc.level.${f.chip}`)}>{t(`baro.fl.chip.${f.chip}`)}</span> : ''}</span>];
      })}
      <span />
      <span className="t-label" style={{ display: 'flex', justifyContent: 'space-between', padding: `0 ${BX}px`, color: 'var(--text-2)' }}><span>{f1(r[0])}</span><span>{f1(r[1])} %p</span></span>
      <span />
      <span className="t-label" data-testid="factor-bands-read" style={{ gridColumn: '1 / -1', color: 'var(--text-2)' }}>{t('baro.fl.read')}</span>
    </div>);
}
