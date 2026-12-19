// rc10 N5 (U-187 · 현상 지도 · 현상 지도 B '선택 항목'): each picked row's (or column's) highest cells — the same words as before
// ('이름 v % ↗') each led by a small bar on the map's colour scale (length · colour = v ÷ the legend's end — #19's bar). The
// pick and the order are the words' own (nothing reckoned).
import { t } from '../core/terms';
import { floor, seq } from './eqgrid/ramp';
import { pickBar } from './eqResultPics';

export type PickItem = { k: string; word: string; v: number; trend?: boolean };
export const PICK_W = 40;
const pctW = (v: number) => `${Math.round(v * 1000) / 10} %`;

export function PickedBars({ lines, hi, testid, none }: { lines: { id: string; items: PickItem[] }[]; hi: number; testid: string; none: string }) {
  const fl = floor();
  return (
    <div data-testid={testid} data-hi={hi} data-w={PICK_W} className="t-body" style={{ padding: '2px 12px' }}>
      {lines.map((l) => <div key={l.id} data-testid={`${testid}-line`} data-id={l.id} style={{ marginBottom: 4 }}>
        <div className="t-label">{l.id}</div>
        {!l.items.length ? <div className="muted">{none}</div> : <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 10, rowGap: 2 }}>
          {l.items.map((x) => { const b = pickBar(x.v, hi, PICK_W);
            return <span key={x.k} data-testid={`${testid}-item`} data-k={x.k} data-v={x.v} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
              <svg width={PICK_W} height={10} aria-hidden="true"><rect x={0} y={1} width={PICK_W} height={8} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={0.5} />
                <rect data-testid={`${testid}-bar`} x={0} y={1} width={b.len} height={8} fill={seq(fl + (1 - fl) * b.f, 0, 1)} /></svg>
              {`${x.word} ${pctW(x.v)}${x.trend ? ' ↗' : ''}`}</span>; })}</div>}
      </div>)}
      <div className="muted" data-testid={`${testid}-read`}>{t('baro.eqmap.p.read')}</div>
    </div>);
}
