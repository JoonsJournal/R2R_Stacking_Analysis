// rc10 N6 (U-187 · 원인 분석 카메라 탭 '롤마다'): the per-roll turned axes (RC7 — the camera's nature only when every roll agrees)
// as a roll × camera grid of marks — two per camera (X · Y): filled = that roll read the axis turned · ring = not. The answer's
// per_roll_flip ('FP3 X' …) only — nothing reckoned.
import { PLATE_OR } from '../../lib/cardPlate';
import { useWinWords } from '../../lib/winStore';

export type RollFlip = { roll: string; flipped: string[] };
/** Per roll per channel the two axes' state (X · Y) — a flipped name the channels do not hold is counted aside (never lost). */
export function flipCells(rows: RollFlip[], channels: string[]): { roll: string; cells: [boolean, boolean][]; other: string[] }[] {
  return rows.map((r) => {
    const set = new Set(r.flipped);
    return { roll: r.roll, cells: channels.map((ch) => [set.has(`${ch} X`), set.has(`${ch} Y`)] as [boolean, boolean]),
      other: r.flipped.filter((f) => !channels.some((ch) => f === `${ch} X` || f === `${ch} Y`)) };
  });
}

const D = 14; // a mark's box
export function FlipGrid({ rows, channels }: { rows: RollFlip[]; channels: string[] }) {
  const g = flipCells(rows, channels), wd = useWinWords();
  return (
    <div className="small" data-testid="cause-cam-per-roll" data-rolls={rows.length} style={{ margin: '4px 0' }}>
      <div className="panel-title">{wd('baro.cause.flipHead', {}, '롤마다 돌아간 축 (RC7 — 모든 롤에서 같아야 카메라의 성질)')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `minmax(0, max-content) repeat(${channels.length}, ${2 * D + 8}px)`, columnGap: 6, rowGap: 2, alignItems: 'center' }}>
        <span />
        {channels.map((ch) => <span key={ch} style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>{ch}</span>)}
        <span />
        {channels.map((ch) => <span key={`${ch}xy`} className="muted" style={{ display: 'flex', justifyContent: 'space-around' }}><span>X</span><span>Y</span></span>)}
        {g.map((r) => [
          <span key={`n${r.roll}`} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 220 }} title={r.roll}>{r.roll}</span>,
          ...r.cells.map(([x, y], c) => <span key={`${r.roll}|${channels[c]}`} data-testid="cause-cam-flip" data-roll={r.roll} data-ch={channels[c]} data-x={x ? 1 : 0} data-y={y ? 1 : 0}
            style={{ display: 'flex', justifyContent: 'space-around' }}>
            {[x, y].map((on, j) => <svg key={j} width={D} height={D} aria-label={`${r.roll} ${channels[c]} ${j ? 'Y' : 'X'} ${on ? '●' : '○'}`}>
              <circle cx={D / 2} cy={D / 2} r={5} fill={on ? PLATE_OR : 'none'} stroke={on ? PLATE_OR : 'currentColor'} strokeOpacity={on ? 1 : 0.5} strokeWidth={1.4} /></svg>)}</span>)]).flat()}
      </div>
      {g.some((r) => r.other.length) && <div className="muted" data-testid="cause-cam-flip-other">{g.filter((r) => r.other.length).map((r) => `${r.roll} ${r.other.join(' · ')}`).join(' / ')}</div>}
      <div className="muted" data-testid="cause-cam-per-roll-read">{wd('baro.cause.flipRead', {}, '읽는 법: 줄 = 롤 · 칸 = 카메라의 X · Y — 찬 동그라미 = 그 롤에서 돌아가 읽힘 · 빈 = 바름')}</div>
    </div>);
}
