// 6단계 형상 지수 — first light (PRECHECK_6 §1 · §4 · U-140): one bar of the group at a time (paged as the FP chart), its shape
// indices from the app's question 'barnorm' (app/barnorm — not the engine's labels): per index the value · how far from its
// equipment x model's usual (MADs, signed — the colour) · its percentile among the data set's clean bars (the words) · the
// group used (widened under 20 — said). No judgement words (weak · clear) until the user sets k and the percentiles (U-140).
// Several bars (the window pages them): one table — a row per bar, a column per index (MADs from the usual, coloured), the
// current bar's row marked, a last row of the median and the range of each column (PRECHECK_6 §2 ②).
import { useMemo } from 'react';
import { CellSay } from '../core/frame';
import { useResult, type Question } from '../core/results';
import { t } from '../core/terms';
import { keyOf } from '../core/targets/types';
import type { BodyProps } from '../core/windows/kind';

type NormIndex = { key: string; words: string; scale: number; value: number; signed: boolean; level: 'model' | 'equip' | 'all' | null; n: number; median: number | null; mad: number | null; z_mad: number | null; pct: number | null };
type Norm = { uid: string; equip_id: string; product: string; min_group: number; clean: boolean; why: 'ng' | 'unusable' | 'dummy_unknown' | null; indices: NormIndex[] };
type Norms = { bars: Norm[]; missing: string[]; min_group: number };
/** A row's name: the bar and, after its first, its segment (Bar13 · S2 — an NG piece; two rows were both 'Bar13'). */
const labelOf = (uid: string) => { const p = uid.split('|'); return p[3] ? (p[4] && p[4] !== 'S1' ? `${p[3]} · ${p[4]}` : p[3]) : uid; };
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

const fmt = (v: number, d = 3) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(d));
/** The colour of a distance from the usual: below (chart-neg) · above (chart-pos), stronger as it goes — 4 MADs full. */
const wash = (z: number | null) => (z == null ? undefined : `color-mix(in srgb, var(--${z < 0 ? 'chart-neg' : 'chart-pos'}) ${Math.round(Math.min(1, Math.abs(z) / 4) * 55)}%, transparent)`);

export function BarIndexBody({ resolved, win }: BodyProps) {
  const ref = resolved.units[0]?.ref;
  const uid = ref?.kind === 'bar' ? ref.id : null, dataset = ref?.root ?? null;
  const target = ref?.kind === 'bar' ? `ok|whole|${keyOf(ref)}[]` : '';
  const q = useMemo<Question | null>(() => (uid && dataset ? { what: 'barnorm', root: dataset, target } : null), [uid, dataset, target]);
  const r = useResult(win, q, 'sum');
  const pages = (resolved.pages ?? []).filter((x) => x.kind === 'bar');
  const many = pages.length > 1;
  const qAll = useMemo<Question | null>(() => (many && dataset ? { what: 'barsnorm', root: dataset, target: `pages|${pages.length}|${keyOf(pages[0])}`, opt: { uids: pages.map((x) => x.id) } } : null), [many, dataset, pages.map((x) => x.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps
  const rAll = useResult(`${win}:all`, qAll, 'sum');
  const all = (rAll.cell?.state === 'ready' ? rAll.cell.data : null) as Norms | null;
  const d = (r.cell?.state === 'ready' ? r.cell.data : null) as Norm | null;
  const groupWords = (x: NormIndex) => (x.level === 'model' ? t('baro.bi.levelModel', { n: x.n }) : x.level === 'equip' ? t('baro.bi.levelEquip', { n: x.n, min: d?.min_group ?? 20 }) : x.level === 'all' ? t('baro.bi.levelAll', { n: x.n, min: d?.min_group ?? 20 }) : t('baro.bi.levelNone'));
  return (
    <div className="baro-index-body" data-testid="barindex-body" data-uid={uid ?? undefined} data-ds={dataset ?? undefined} data-n={d?.indices.length ?? undefined} style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 8 }}>
      {many && all && (() => { // (several bars: one table — a row per bar)
        const keys = all.bars[0]?.indices.map((x) => x.key) ?? [];
        const head = all.bars[0]?.indices ?? [];
        const zOf = (b: Norm, k: string) => b.indices.find((x) => x.key === k) ?? null;
        return (
          <table className="core-table t-body baro-index-table baro-index-many" data-testid="barindex-many" data-bars={all.bars.length} style={{ borderCollapse: 'collapse', marginBottom: 12 }}>
            <thead><tr className="t-label"><th style={{ textAlign: 'left' }}>{t('baro.bi.bar')}</th>{head.map((x) => <th key={x.key} style={{ textAlign: 'right', whiteSpace: 'nowrap' }} title={x.words}>{x.words}</th>)}</tr></thead>
            <tbody>
              {all.bars.map((b) => (
                <tr key={b.uid} data-uid={b.uid} className={b.uid === uid ? 'baro-index-cur' : undefined} aria-current={b.uid === uid || undefined}>
                  <td className={b.uid === uid ? 't-value' : undefined}>{labelOf(b.uid)}</td>
                  {keys.map((k) => { const x = zOf(b, k); return (
                    <td key={k} data-key={k} data-z={x?.z_mad ?? ''} style={{ textAlign: 'right', background: wash(x?.z_mad ?? null) }}
                      title={x ? t('baro.bi.cellTip', { v: fmt(x.value * x.scale), p: x.pct == null ? '—' : x.pct.toFixed(0) }) : undefined}>{x?.z_mad == null ? '—' : `${x.z_mad > 0 ? '+' : ''}${x.z_mad.toFixed(1)}`}</td>); })}
                </tr>))}
              <tr className="t-label baro-index-sum" data-testid="barindex-sum">
                <td>{t('baro.bi.sum', { n: all.bars.length })}</td>
                {keys.map((k) => { const zs = all.bars.map((b) => zOf(b, k)?.z_mad).filter((z): z is number => z != null); const m = median(zs); return (
                  <td key={k} data-key={k} data-median={m ?? ''} style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{m == null ? '—' : `${m > 0 ? '+' : ''}${m.toFixed(1)} (${zs.reduce((a, b) => Math.min(a, b), Infinity).toFixed(1)} ~ ${zs.reduce((a, b) => Math.max(a, b), -Infinity).toFixed(1)})`}</td>); })}
              </tr>
            </tbody>
          </table>);
      })()}
      {d && !d.clean && <div className="t-label" data-testid="barindex-unclean" data-why={d.why ?? ''} style={{ color: 'var(--status-warn)', marginBottom: 6 }}>{t(`baro.bi.unclean.${d.why}`)}</div>}
      {d && (
        <table className="core-table t-body baro-index-table" data-testid="barindex-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead><tr className="t-label">
            <th style={{ textAlign: 'left' }}>{t('baro.bi.index')}</th><th style={{ textAlign: 'right' }}>{t('baro.bi.value')}</th>
            <th style={{ textAlign: 'right' }} title={t('baro.bi.zTip')}>{t('baro.bi.z')}</th><th style={{ textAlign: 'right' }} title={t('baro.bi.pctTip')}>{t('baro.bi.pct')}</th>
            <th style={{ textAlign: 'left' }}>{t('baro.bi.group')}</th>
          </tr></thead>
          <tbody>{d.indices.map((x) => (
            <tr key={x.key} data-key={x.key} data-z={x.z_mad ?? ''} data-pct={x.pct ?? ''} data-level={x.level ?? ''}>
              <td>{x.words}</td>
              <td style={{ textAlign: 'right' }} className="t-value">{fmt(x.value * x.scale)}</td>
              <td style={{ textAlign: 'right', background: wash(x.z_mad) }} title={x.median != null && x.mad != null ? t('baro.bi.usual', { m: fmt(x.median * x.scale), mad: fmt(x.mad * x.scale) }) : undefined}>
                {x.z_mad == null ? '—' : `${x.z_mad > 0 ? '+' : ''}${x.z_mad.toFixed(1)}`}</td>
              <td style={{ textAlign: 'right' }}>{x.pct == null ? '—' : `${x.pct.toFixed(0)} %`}</td>
              <td className="t-label">{groupWords(x)}</td>
            </tr>))}</tbody>
        </table>
      )}
      {d && <div className="t-label" style={{ marginTop: 6 }} data-testid="barindex-note">{t('baro.bi.note')}</div>}
      <CellSay cell={r.cell} start={r.start} leave={r.leave} />
      {many && <CellSay cell={rAll.cell} start={rAll.start} leave={rAll.leave} />}
    </div>
  );
}
