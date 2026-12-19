// rc9 §5 → rc10 #4 · #21 (U-187): the detail pane's band states in one place — the frame's band (AppDef.resultBand) and the
// result heads' stacked state bars draw with the same ids · words · colours (영향 보기's marks), so a bar's part and the
// band's button of the same state look alike. Nothing reckoned: the counts are the answer's.
import { t } from '../core/terms';
import { bandSegs } from './headPics';

/** rc9 §5: the detail pane's band — the result rows' states (ids as the rows' `data-band` — 'band-' first: never a word core
 *  holds, L-2) · words · colours (영향 보기's marks). */
export const RESULT_BAND = [{ id: 'band-big', term: 'baro.band.big', color: '#E07B00' }, { id: 'band-small', term: 'baro.band.small', color: '#F2B266' },
  { id: 'band-none', term: 'baro.band.none', color: '#9AA3AF' }, { id: 'band-cannot', term: 'baro.band.cannot', color: '#D5DAE1' }];
export const bandColor = (id: string) => RESULT_BAND.find((b) => b.id === id)?.color ?? '#9AA3AF';

export type BandPart = { id: string; state: string; n: number; word: string };
export const STATE_BAR_W = 200; // (one width wherever it stands — the detail pane at 1366 holds it · the same answer = the same lengths)

/** One stacked bar — a part per state, its length the count's share (the answer's counts) · under it each state's word and count. */
export function StateBar({ parts, testid }: { parts: BandPart[]; testid: string }) {
  const segs = bandSegs(parts.map((p) => p.n), STATE_BAR_W), total = parts.reduce((a, p) => a + p.n, 0);
  return (
    <div data-testid={testid} data-total={total} style={{ margin: '4px 0' }}>
      <svg width={STATE_BAR_W} height={12} data-testid={`${testid}-svg`} data-w={STATE_BAR_W} style={{ display: 'block' }} role="img" aria-label={parts.map((p) => `${p.word} ${p.n}`).join(' · ')}>
        {total === 0 && <rect x={0} y={1} width={STATE_BAR_W} height={10} rx={2} fill="currentColor" fillOpacity={0.1} />}
        {parts.map((p, i) => (segs[i].w > 0 ? <rect key={p.id} data-testid={`${testid}-seg`} data-state={p.state} data-v={p.n} data-c={bandColor(p.id)} x={segs[i].x} y={1} width={segs[i].w} height={10} fill={bandColor(p.id)} stroke="var(--surface-1)" strokeWidth={1} /> : null))}
      </svg>
      <div className="t-label" style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10, marginTop: 2 }}>
        {parts.filter((p) => p.n > 0).map((p) => <span key={p.id} data-testid={`${testid}-key`} data-state={p.state} style={{ whiteSpace: 'nowrap' }}>
          <i aria-hidden style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 5, background: bandColor(p.id), marginRight: 4 }} />{p.word} {p.n}</span>)}
      </div>
    </div>);
}

/** The band's words for a state id (the frame's own words — 'band-big' → 큼 …). */
export const bandWord = (id: string) => t(RESULT_BAND.find((b) => b.id === id)?.term ?? id);
