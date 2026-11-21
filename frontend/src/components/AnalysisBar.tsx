// The analysis-setting controls and badges shared by ② ③ ④ (lib/analysisSettings): one parity selector,
// one colour-range selector, one badge row — the same component, labels and meaning on every screen.
import { badges, PARITY_LABELS, PARITY_MEANING, type RangeMode, type Screen } from '../lib/analysisSettings';
import { useUI } from '../store';

/** [전체 | 홀수층 | 짝수층] — that parity's indices, the other parity dimmed in the layer pictures. */
export function ParitySelect() {
  const parity = useUI((s) => s.parity);
  const set = useUI((s) => s.set);
  return (
    <span className="seg" role="group" aria-label="층 선택" title={PARITY_MEANING} data-testid="parity-select">
      {PARITY_LABELS.map(([m, l]) => <button key={m} type="button" className={parity === m ? 'on' : ''} onClick={() => set({ parity: m })}>{l}</button>)}
    </span>
  );
}

const RANGE_LABEL: Record<RangeMode, string> = { auto: '자동', fixed: '고정', all: '설비·제품 모델 전체' };

/** 색 범위 [자동 | 고정 (| 설비·제품 모델 전체)]: fixed = the display table (GET /settings); `all` only where the
 *  screen has the whole equipment · model (③ matrix) — elsewhere it reads as auto. */
export function RangeSelect({ id, withAll, autoNote, fixedNote, disabled, short }: {
  id: string; withAll?: boolean; autoNote: string; fixedNote: string; disabled?: boolean; short?: boolean; // short: the note as a tooltip
}) {
  const mode = useUI((s) => s.rangeMode);
  const set = useUI((s) => s.set);
  const shown: RangeMode = !withAll && mode === 'all' ? 'auto' : mode;
  const opts: RangeMode[] = withAll ? ['auto', 'fixed', 'all'] : ['auto', 'fixed'];
  const note: Record<RangeMode, string> = { auto: autoNote, fixed: fixedNote, all: '설비·제품 모델 전체 bar 기준' };
  return (
    <>
      <label htmlFor={id} className="small muted">색 범위</label>
      <select id={id} className="select sm" value={shown} disabled={disabled} title={note[shown]} onChange={(e) => set({ rangeMode: e.target.value as RangeMode })}>
        {opts.map((m) => <option key={m} value={m} title={note[m]}>{short ? RANGE_LABEL[m] : `${RANGE_LABEL[m]} (${note[m]})`}</option>)}
      </select>
    </>
  );
}

/** The badges of a screen from the current settings (D5). */
export function AnalysisBadges({ screen, off, className = 'badge' }: { screen: Screen; off?: boolean; className?: string }) {
  const parity = useUI((s) => s.parity);
  const coord = useUI((s) => s.coord);
  const offMode = useUI((s) => s.offMode);
  const rangeMode = useUI((s) => s.rangeMode);
  const st = { parity, coord, offMode, rangeMode };
  return (
    <>
      {badges(screen, st, { off }).map((b) => (
        <span key={b.key} className={`${className}${b.accent ? ' accent' : ''}`} title={b.title} data-testid={`ab-${b.key}`}>{b.text}</span>
      ))}
    </>
  );
}
