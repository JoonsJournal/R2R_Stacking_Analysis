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
