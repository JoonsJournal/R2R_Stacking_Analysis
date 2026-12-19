// rc10 #7 · 차례 18 (U-187): 설비 순위's head — rc8's one summary sentence ('MARGIN 변동: … — 마진 소모 상위: … — 문제 설비 …')
// drawn from the numbers it was built from (rc8 /compare `variance` · `factors` · the effects' classes): the variance shares as
// one stacked bar (one colour family · outer to inner) and the margin-use top three as bars on one scale. The sentence itself
// stays behind '자세히'. Nothing reckoned here.
import { t } from '../core/terms';
import { fmt } from '../lib/format';
import type { CompareResult } from '../api';
import { bandSegs, topBars, varParts } from './headPics';

type Ok = Extract<CompareResult, { available: true }>; // (the type only — no old part drawn here)
const VAR_W = 240, USE_W = 140;
const VAR_WORD: Record<string, string> = { equipment: 'baro.k.eq', model: 'baro.k.product', roll: 'baro.k.roll', bar: 'baro.k.bar' };
const VAR_COL: Record<string, string> = { equipment: '#bfdbfe', model: '#7cb4fb', roll: '#3b82f6', bar: '#1d4ed8' }; // (one hue — light → deep, outer → inner)
const USE_HUE = '#fb923c';
export const varWord = (k: string) => (VAR_WORD[k] ? t(VAR_WORD[k]) : k);

export function EqrankHead({ r }: { r: Ok }) {
  const parts = varParts(r.variance), segs = bandSegs(parts.map((p) => p.v), VAR_W), sum = parts.reduce((a, p) => a + p.v, 0);
  const use = topBars(r.factors, 3, USE_W), bad = r.effects.filter((e) => e.cls === '문제');
  return (
    <div data-testid="cmp-summary" data-say={r.summary}>
      <div className="row" style={{ gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {parts.length > 0 && <div data-testid="eqrank-var" data-sum={sum}>
          <div className="t-label" style={{ color: 'var(--text-2)' }}>{t('baro.eqrank.varHead')}</div>
          <svg width={VAR_W} height={14} data-testid="eqrank-var-svg" data-w={VAR_W} style={{ display: 'block', margin: '2px 0' }} role="img" aria-label={parts.map((p) => `${varWord(p.key)} ${fmt(p.v * 100, 0)} %`).join(' · ')}>
            {parts.map((p, i) => (segs[i].w > 0 ? <rect key={p.key} data-testid="eqrank-var-seg" data-key={p.key} data-v={p.v} x={segs[i].x} y={1} width={segs[i].w} height={12}
              fill={VAR_COL[p.key] ?? '#9AA3AF'} stroke="var(--surface-1)" strokeWidth={1}><title>{`${varWord(p.key)} ${fmt(p.v * 100, 0)} %`}</title></rect> : null))}
          </svg>
          <div className="t-label" style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10 }}>
            {parts.map((p) => <span key={p.key} data-testid="eqrank-var-key" data-key={p.key} style={{ whiteSpace: 'nowrap' }}>
              <i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: VAR_COL[p.key] ?? '#9AA3AF', marginRight: 4 }} />{varWord(p.key)} {fmt(p.v * 100, 0)} %</span>)}
          </div>
        </div>}
        {use.length > 0 && <div data-testid="eqrank-use">
          <div className="t-label" style={{ color: 'var(--text-2)' }}>{t('baro.eqrank.useHead')}</div>
          <div style={{ display: 'grid', gridTemplateColumns: `minmax(0, max-content) ${USE_W}px auto`, columnGap: 8, rowGap: 2, alignItems: 'center', marginTop: 2 }}>
            {use.map((f) => [
              <span key={`n${f.factor}`} className="t-label" title={f.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>,
              <svg key={`b${f.factor}`} width={USE_W} height={12} data-testid="eqrank-use-bar" data-key={f.factor} data-v={f.mean_pp} style={{ display: 'block' }}>
                <rect x={0} y={1} width={Math.max(1, f.w)} height={10} rx={2} fill={USE_HUE} fillOpacity={0.8} /></svg>,
              <span key={`v${f.factor}`} className="t-label">{`${fmt(f.mean_pp, 1)} %p`}</span>])}
          </div>
        </div>}
      </div>
      <div className="small" data-testid="eqrank-head-line" style={{ marginTop: 4 }}>
        {t('baro.eqrank.bad', { n: bad.length })}{bad.length ? ` (${bad.slice(0, 5).map((e) => e.equip).join(', ')}${bad.length > 5 ? ' …' : ''})` : ''}
        <span className="muted"> · {t('baro.eqrank.r.datav', { b: r.n_bars, e: r.n_equipments, ng: r.n_ng })}</span></div>
      {r.summary && <details data-testid="eqrank-head-more"><summary className="t-label" style={{ cursor: 'pointer' }}>{t('baro.eqrank.more')}</summary>
        <div className="small">{r.summary}</div></details>}
    </div>
  );
}

/** rc10 #9 · 차례 19: '결과' — the classes as one stacked bar (GradeDistBar's form · 200 px · a part = that class's count ÷ the
 *  equipment drawn), rc8's class order and colours (handed in — CompareView's CLS_COLOR) · the counts in each part's balloon ·
 *  under it the words only. */
export const CLS_ORDER = ['문제', '보통', '우수', '표본 적음', '자료 부족'] as const;
export const CLS_BAR_W = 200;
export function ClsBar({ effects, colors, id = 'eqrank-cls', extra = [] }: { effects: { cls: string }[]; colors: Record<string, string>; id?: string; extra?: string[] }) {
  const by: Record<string, number> = {}, order = (CLS_ORDER as readonly string[]).concat(extra); // (rc10 #13: 실험 후보 adds its rows without a class)
  for (const e of effects) by[e.cls] = (by[e.cls] ?? 0) + 1;
  const ns = order.map((k) => by[k] ?? 0), segs = bandSegs(ns, CLS_BAR_W), n = effects.length;
  return (
    <div data-testid={id} data-n={n} style={{ margin: '4px 12px' }}>
      <svg width={CLS_BAR_W} height={12} data-testid={`${id}-svg`} data-w={CLS_BAR_W} style={{ display: 'block' }} role="img" aria-label={order.map((k, i) => `${k} ${ns[i]}`).join(' · ')}>
        {order.map((k, i) => (segs[i].w > 0 ? <rect key={k} data-testid={`${id}-seg`} data-cls={k} data-v={ns[i]} x={segs[i].x} y={1} width={segs[i].w} height={10}
          fill={colors[k] ?? '#9AA3AF'} stroke="var(--surface-1)" strokeWidth={1}><title>{`${k} ${ns[i]} / ${n}`}</title></rect> : null))}
      </svg>
      <div className="t-label" style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10, marginTop: 2 }}>
        {order.filter((_, i) => ns[i] > 0).map((k) => <span key={k} data-testid={`${id}-key`} data-cls={k} title={`${k} ${by[k]} / ${n}`} style={{ whiteSpace: 'nowrap' }}>
          <i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: colors[k] ?? '#9AA3AF', marginRight: 4 }} />{k}</span>)}
      </div>
    </div>);
}
