// rc6 '성분 바탕' 걸음 2 뒤 절반 (걸음 0 §4-3): the line under a Bar window's head when its one bar is a representative —
// '대표 bar — EQ · 모델 · 롤 · Bar (상관 0.93 · 412개 가운데)' · [가장 다른 bar ▸] (the window goes there: a press in it — its pick) · the
// tooltip: why it was chosen. Read from the answer already kept (rep.ts) — nothing reckoned or waited for here.
import { t } from '../core/terms';
import type { TargetRef } from '../core/targets/types';
import { askRep, repAnswer, repWhose } from './rep';

const fix = (x: number | null | undefined, d = 2) => (x == null || !Number.isFinite(x) ? '—' : x.toFixed(d));

export function RepLine({ bar, pick, tight }: { bar: TargetRef; pick?: (ref: TargetRef) => void; tight?: boolean }) {
  const a = repAnswer(bar.root);
  if (!a) { askRep(bar.root); return null; }
  const w = repWhose(a, bar.id);
  if (!w) return null;
  const g = w.group.replace('|', ' · ');
  const head = t(w.of === 'roll' ? 'baro.rep.headRoll' : 'baro.rep.head', { g, label: w.info.label, r: fix(w.info.r), n: w.info.n_cand }) + (w.info.weak ? t('baro.rep.weak') : '');
  const tip = t('baro.rep.tip', { r: fix(w.info.r), size: fix(w.info.size), n: w.info.n_cand, rolls: w.g.n_rolls });
  const far = w.of === 'model' ? w.g.far : w.roll ? w.g.rolls[w.roll]?.far : undefined;
  return (
    <span className="core-chip t-body baro-slice-chip" data-testid="rep-line" data-group={w.group} data-of={w.of} data-on={1}>
      <span title={tip}>{tight ? t('baro.rep.short', { label: w.info.label }) : head}</span>{/* (the head parts' look — PinLine's: one line high) */}
      {far && pick && <button type="button" className="core-link t-body" style={{ marginLeft: 6 }} data-testid="rep-far" title={t('baro.rep.farTip', { label: far.label, s: fix(far.s, 1) })}
        onClick={() => pick({ root: bar.root, kind: 'bar', id: far.uid })}>{t('baro.rep.far')}</button>}
    </span>
  );
}
