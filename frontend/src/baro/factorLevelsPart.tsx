// 7-나 걸음 3 (S7_rc6_걸음0_7나 §3-2 · R2): the detail pane's table of the bar's factors at their level — factor × (bar · roll ·
// equipment × model with its 25 ~ 75 % and the counts) and the chip. A mark, not a verdict (the threshold · the scope said).
import { api } from '../api';
import { t } from '../core/terms';
import type { BodyProps } from '../core/windows/kind';
import { useAsync } from '../hooks';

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
      <div className="t-label" style={{ color: 'var(--text-2)', marginTop: 4 }}>{t('baro.fl.note')}</div>
    </div>);
}
