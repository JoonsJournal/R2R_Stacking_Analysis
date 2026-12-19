// rc10 #8 (설비 요약 '결과') · #14 · 차례 36 (실험 후보 · 설비 순위 '선택 항목'): the equipment's effect as one interval bar —
// one component for the three panes (the answers' own effect · ci · class). Nothing reckoned.
import { useEffect, useRef, useState } from 'react';
import { t } from '../core/terms';
import { fmt } from '../lib/format';
import { CLS_COLOR } from '../views/timeline/CompareView';
import { ciHalf, ciX } from './headPics';

export type EffectLike = { effect: number | null; ci_lo: number | null; ci_hi: number | null; cls: string };

const EX = 8, EH = 22; // (rc10 #8: the bar's side room · its height — its width follows the pane)

/** rc10 #8 (U-187): the conclusion's effect as one interval bar under it — the axis centred on 0 (a tick = 0 · 전체와 같음) · the
 *  line = the 95 % range (ci_lo ~ ci_hi) · ● = the effect · coloured by the class (rc8 ② 의 CLS_COLOR). One line of numbers. */
export function EffectBar({ e, id = 'eqsummary-effect', extra = '' }: { e: EffectLike; id?: string; extra?: string }) {
  const box = useRef<HTMLDivElement | null>(null), [cw, setCw] = useState(260);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setCw(el.clientWidth)); ro.observe(el); setCw(el.clientWidth); return () => ro.disconnect(); }, []);
  const EW = Math.max(120, Math.min(420, cw - 2 * EX));
  const f = (v: number | null | undefined) => (v == null ? '–' : fmt(v, 2));
  const m = ciHalf([e.effect, e.ci_lo, e.ci_hi]), X = (v: number) => ciX(v, m, EX, EW), c = CLS_COLOR[e.cls] ?? '#9AA3AF';
  return (
    <div ref={box} data-testid={id} style={{ margin: '2px 12px 6px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', columnGap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <span className="t-label" style={{ color: 'var(--text-2)', whiteSpace: 'nowrap' }}>{t('baro.eqcand.p.effect')}</span>
        <span className="t-body" style={{ whiteSpace: 'nowrap' }}>{e.effect == null ? '–' : `${e.effect >= 0 ? '+' : ''}${f(e.effect)} %p`} <span style={{ color: 'var(--text-2)' }}>({f(e.ci_lo)} ~ {f(e.ci_hi)})</span> · <b style={{ color: c }}>{e.cls}</b>{extra ? <span style={{ color: 'var(--text-2)' }}> · {extra}</span> : null}</span>
      </div>
      <svg width={EW + 2 * EX} height={EH} data-testid={`${id}-bar`} data-m={m} data-x0={EX} data-w={EW} data-effect={e.effect ?? ''} data-lo={e.ci_lo ?? ''} data-hi={e.ci_hi ?? ''} data-cls={e.cls} style={{ display: 'block' }}>
        <line x1={EX} x2={EX + EW} y1={EH / 2} y2={EH / 2} stroke="currentColor" strokeOpacity={0.15} />
        <line data-testid={`${id}-zero`} x1={X(0)} x2={X(0)} y1={2} y2={EH - 2} stroke="currentColor" strokeOpacity={0.5} />
        {e.ci_lo != null && e.ci_hi != null && <line data-testid={`${id}-ci`} x1={X(e.ci_lo)} x2={X(e.ci_hi)} y1={EH / 2} y2={EH / 2} stroke={c} strokeWidth={3} strokeLinecap="round" />}
        {e.effect != null && <circle data-testid={`${id}-dot`} cx={X(e.effect)} cy={EH / 2} r={5} fill={c} stroke="var(--surface-1)" strokeWidth={1} />}
      </svg>
      <div className="t-label" data-testid={`${id}-read`} style={{ color: 'var(--text-2)' }}>{t('baro.eqsummary.r.read')}</div>
    </div>);
}
