// 6단계 형상 지수 — first light (PRECHECK_6 §1 · §4 · U-140): one bar of the group at a time (paged as the FP chart), its shape
// indices from the app's question 'barnorm' (app/barnorm — not the engine's labels): per index the value · how far from its
// equipment x model's usual (MADs, signed — the colour) · its percentile among the data set's clean bars (the words) · the
// group used (widened under 20 — said). No judgement words (weak · clear) until the user sets k and the percentiles (U-140).
// Several bars at once — one table, a row per bar — comes with the next step.
import { useMemo } from 'react';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import { keyOf } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';

type NormIndex = { key: string; words: string; scale: number; value: number; signed: boolean; level: 'model' | 'equip' | 'all' | null; n: number; median: number | null; mad: number | null; z: number | null; pct: number | null };
type Norm = { uid: string; equip_id: string; product: string; min_group: number; indices: NormIndex[] };

const fmt = (v: number, d = 3) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(d));
/** The colour of a distance from the usual: below (chart-neg) · above (chart-pos), stronger as it goes — 4 MADs full. */
const wash = (z: number | null) => (z == null ? undefined : `color-mix(in srgb, var(--${z < 0 ? 'chart-neg' : 'chart-pos'}) ${Math.round(Math.min(1, Math.abs(z) / 4) * 55)}%, transparent)`);

export function BarIndexBody({ resolved, win }: BodyProps) {
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const q = useMemo<Question | null>(() => (uid && dataset ? { what: 'barnorm', root: dataset, target } : null), [uid, dataset, target]);
  const r = useResult(win, q, 'sum');
  const d = (r.cell?.state === 'ready' ? r.cell.data : null) as Norm | null;
  const groupWords = (x: NormIndex) => (x.level === 'model' ? t('baro.bi.levelModel', { n: x.n }) : x.level === 'equip' ? t('baro.bi.levelEquip', { n: x.n, min: d?.min_group ?? 20 }) : x.level === 'all' ? t('baro.bi.levelAll', { n: x.n, min: d?.min_group ?? 20 }) : t('baro.bi.levelNone'));
  return (
    <div className="baro-index-body" data-testid="barindex-body" data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-n={d?.indices.length ?? undefined} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {d && (
        <table className="core-table t-body baro-index-table" data-testid="barindex-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr className="t-label">
            <th style={{ textAlign: 'left' }}>{t('baro.bi.index')}</th><th style={{ textAlign: 'right' }}>{t('baro.bi.value')}</th>
            <th style={{ textAlign: 'right' }} title={t('baro.bi.zTip')}>{t('baro.bi.z')}</th><th style={{ textAlign: 'right' }} title={t('baro.bi.pctTip')}>{t('baro.bi.pct')}</th>
            <th style={{ textAlign: 'left' }}>{t('baro.bi.group')}</th>
          </tr></thead>
          <tbody>{d.indices.map((x) => (
            <tr key={x.key} data-key={x.key} data-z={x.z ?? ''} data-pct={x.pct ?? ''} data-level={x.level ?? ''}>
              <td>{x.words}</td>
              <td style={{ textAlign: 'right' }} className="t-value">{fmt(x.value * x.scale)}</td>
              <td style={{ textAlign: 'right', background: wash(x.z) }} title={x.median != null && x.mad != null ? t('baro.bi.usual', { m: fmt(x.median * x.scale), mad: fmt(x.mad * x.scale) }) : undefined}>
                {x.z == null ? '—' : `${x.z > 0 ? '+' : ''}${x.z.toFixed(1)}`}</td>
              <td style={{ textAlign: 'right' }}>{x.pct == null ? '—' : `${x.pct.toFixed(0)} %`}</td>
              <td className="t-label">{groupWords(x)}</td>
            </tr>))}</tbody>
        </table>
      )}
      {d && <div className="t-label" style={{ marginTop: 6 }} data-testid="barindex-note">{t('baro.bi.note')}</div>}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
    </div>
  );
}
