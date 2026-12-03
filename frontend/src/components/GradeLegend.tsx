// One grade legend and distribution bar for ② ③ ④ (PLAN H12): the GRADE_COLORS of lib/grade (= tokens
// --grade-a … --grade-none), E = the DB's 경사 불량, grey = no value.
import { E_LEGEND, type Grade, GRADE_COLORS, GRADES } from '../lib/grade';
import { fmt } from '../lib/format';
import type { GradeDist } from '../api';
import { type Cut, pLe } from '../lib/qualityCut';
import { useWinWords } from '../lib/winStore';
import { usePaint } from '../lib/chartPaint';

/** A grade's colour: the theme's rank token in the new frame (lighter on dark paper — 7단계 차례 3 · S7-33 §2 ①), lib/grade's
 *  in the old frame (no paint provider — its picture unchanged; the light tokens are the same values). */
function useGradeColor() {
  const { pc } = usePaint();
  return (g: Grade | 'none') => pc(g === 'none' ? 'rank-none' : `rank-${GRADES.indexOf(g) + 1}`, GRADE_COLORS[g]);
}

export function GradeLegend({ compact = false }: { compact?: boolean }) {
  const gc = useGradeColor();
  const w = useWinWords(); // (밤 12/3 가름 · matrix_words: in a 2판 window the terms' words — the old frame's as they were)
  return (
    <span className="grade-legend row small" data-testid="grade-legend" aria-label={w('baro.mxleg.grades', {}, '등급 범례')}>
      {GRADES.map((g) => (
        <span key={g} className="row" style={{ gap: 3 }} title={g === 'E' ? w('baro.mxleg.e', {}, E_LEGEND) : w('baro.mxleg.grade', { g }, `${g} 등급`)}>
          <i className="sw" style={{ background: gc(g) }} />{g}
        </span>
      ))}
      <span className="row" style={{ gap: 3 }} title={w('baro.mxleg.noneTip', {}, '등급 값 없음(1~20층 없음 등)')}><i className="sw" style={{ background: gc('none') }} />{compact ? w('baro.mxleg.noneShort', {}, '없음') : w('baro.mxleg.none', {}, '값 없음')}</span>
    </span>
  );
}

/** Stacked A…E shares of the bars' final grades (or of a bar's layers), with "C≤ n %" (or "B≤", H14). */
export function GradeDistBar({ dist, width = 60, height = 8, label = true, cut = 'C' }: { dist: GradeDist | null | undefined; width?: number; height?: number; label?: boolean; cut?: Cut }) {
  const w = useWinWords(); // (5단계 차례 2 걸음 13 — rc8's words in the old frame)
  const gc = useGradeColor();
  if (!dist || !dist.n) return <span className="small muted" data-testid="grade-dist-none">{w('baro.cards.noGrade', {}, '등급 없음')}</span>;
  let x = 0;
  return (
    <span className="row grade-dist" style={{ gap: 4 }} data-testid="grade-dist" data-le-c={dist.p_le_c ?? ''}
      title={`${w('baro.cards.bars', { n: dist.n }, `bar ${dist.n}개`)} · ${GRADES.map((g) => `${g} ${dist.counts[g]}`).join(' · ')}${dist.n_ng ? ` · ${w('baro.cards.ngOff', { n: dist.n_ng }, `미완 ${dist.n_ng} 제외`)}` : ''}${dist.n_none ? ` · ${w('baro.cards.noneN', { n: dist.n_none }, `등급 없음 ${dist.n_none}`)}` : ''}${dist.score != null ? ` · ${w('baro.cards.meanScore', { v: fmt(dist.score, 0) }, `평균 점수 ${fmt(dist.score, 0)}`)}` : ''}`}>
      <svg width={width} height={height} aria-hidden>
        {GRADES.map((g: Grade) => {
          const w = (dist.counts[g] / dist.n) * width;
          const r = <rect key={g} x={x} y={0} width={w} height={height} fill={gc(g)} />;
          x += w;
          return r;
        })}
      </svg>
      {label && <span className="small" data-testid="grade-le-c" data-cut={cut}>{cut}≤ {fmt(100 * (pLe(dist, cut) ?? 0), 0)}%</span>}
    </span>
  );
}
